import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Quaternion, Vector3 } from 'three'
import { botGeometries } from './botGeometry'
import { squareLocalPosition } from './boardGeometry'
import { BOT_POSITION, BOARD_GROUP_POSITION } from './sceneConstants'

const HEAD_POSITION = [0, 1.32, 0.03]
const SHOULDER_POSITION = [0.17, 1.0, 0.08]
// A second, resting hand near the near edge of the table — the figure's
// "off hand," always there, fingers tapping while it thinks.
const REST_HAND_POSITION = [-0.26, 0.79, 1.2]
const EYE_BASE_GLOW = 0.9
const EYE_SCARE_GLOW = 2.4

const ARM_REST_DIR = new Vector3(0.2, -0.95, 0.3).normalize()
const ARM_REST_LENGTH = 0.5
const ARM_MAX_LENGTH = 2.3
const ARM_REACH_SECONDS = 0.5
const ARM_HOLD_SECONDS = 0.3
const ARM_RETURN_SECONDS = 0.45

const HEAD_YAW_RANGE = 0.6
const HEAD_LERP = 2.2
const STARE_DOT_THRESHOLD = 0.45
const STARE_CHANCE = 0.35
const STARE_SECONDS = 1.2
const STARE_COOLDOWN_SECONDS = 4

const BLUNDER_TILT = 0.35
const BLUNDER_SECONDS = 1.1

const GRIN_PULSE_SECONDS = 0.7
const GRIN_WIDEN = 0.3

const FINGER_COUNT = 4
const FINGER_TAP_SPEED = 3.4

const DOWN = new Vector3(0, -1, 0)
const scratchVec = new Vector3()
const scratchShoulderWorld = new Vector3()
const scratchHeadWorld = new Vector3()
const scratchToCamera = new Vector3()
const scratchCamForward = new Vector3()
const scratchCamToBot = new Vector3()
const scratchQuat = new Quaternion()

// The creepy seated opponent: built entirely from primitives (no sourced
// model, no skinning), so "no heavy skinning" holds at every quality level
// by construction. Idle breathing/head-tracking/finger-tapping run always
// (finger-tapping only while it's actually "thinking"); the rest of the
// "scares" are gated on `scaresEnabled`.
export function BotAvatar({
  quality,
  flickerMultiplierRef,
  scaresEnabled,
  lastBotMove,
  boardOrientation,
  isBlunder,
  isBotThinking,
  grinTrigger,
}) {
  const geo = useMemo(() => botGeometries(quality), [quality])
  const castShadow = quality !== 'low'
  const showHair = quality !== 'low'
  const { camera } = useThree()

  const robeScaleGroupRef = useRef(null)
  const headRef = useRef(null)
  const eyeMatRefs = useRef([null, null])
  const shoulderRef = useRef(null)
  const limbRef = useRef(null)
  const mouthRef = useRef(null)
  const fingerRefs = useRef([])

  // Arm reach state, driven by refs so it doesn't re-render every frame.
  const armPhaseRef = useRef('idle') // 'idle' | 'reaching' | 'holding' | 'returning'
  const armTimerRef = useRef(0)
  const armTargetDirRef = useRef(ARM_REST_DIR.clone())
  const armTargetLenRef = useRef(ARM_REST_LENGTH)
  const armFromDirRef = useRef(ARM_REST_DIR.clone())
  const armFromLenRef = useRef(ARM_REST_LENGTH)
  const armCurDirRef = useRef(ARM_REST_DIR.clone())
  const armCurLenRef = useRef(ARM_REST_LENGTH)

  // Head yaw tracking + the occasional "it's already staring at you" scare.
  const headYawRef = useRef(0)
  const wasLookingAtBotRef = useRef(false)
  const stareUntilRef = useRef(0)
  const stareCooldownRef = useRef(0)

  // Blunder head-tilt pulse — counts down from BLUNDER_SECONDS, 0 = none.
  const tiltPhaseRef = useRef(0)
  // Grin-widen pulse on capture/blunder — counts down from GRIN_PULSE_SECONDS.
  const grinPhaseRef = useRef(0)

  useEffect(() => {
    if (!lastBotMove?.to) return
    const [tx, , tz] = squareLocalPosition(lastBotMove.to, boardOrientation)
    const targetWorld = scratchVec.set(
      BOARD_GROUP_POSITION[0] + tx,
      BOARD_GROUP_POSITION[1] + 0.05,
      BOARD_GROUP_POSITION[2] + tz,
    )
    const shoulderWorld = scratchShoulderWorld.set(
      BOT_POSITION[0] + SHOULDER_POSITION[0],
      BOT_POSITION[1] + SHOULDER_POSITION[1],
      BOT_POSITION[2] + SHOULDER_POSITION[2],
    )
    const toTarget = targetWorld.clone().sub(shoulderWorld)
    const length = Math.min(ARM_MAX_LENGTH, toTarget.length())
    const dir = toTarget.normalize()

    armFromDirRef.current.copy(armCurDirRef.current)
    armFromLenRef.current = armCurLenRef.current
    armTargetDirRef.current.copy(dir)
    armTargetLenRef.current = length
    armPhaseRef.current = 'reaching'
    armTimerRef.current = 0
  }, [lastBotMove, boardOrientation])

  useEffect(() => {
    if (!isBlunder || !scaresEnabled) return
    tiltPhaseRef.current = BLUNDER_SECONDS
  }, [isBlunder, scaresEnabled])

  useEffect(() => {
    if (!grinTrigger) return
    grinPhaseRef.current = GRIN_PULSE_SECONDS
  }, [grinTrigger])

  useFrame((state, delta) => {
    // --- Idle breathing + sway, always on ---
    const t = state.clock.elapsedTime
    const breathe = 1 + Math.sin(t * 0.9) * 0.012
    if (robeScaleGroupRef.current) {
      robeScaleGroupRef.current.scale.set(breathe, 1, breathe)
      robeScaleGroupRef.current.rotation.z = Math.sin(t * 0.6) * 0.012
    }

    // --- Arm reach state machine ---
    const phase = armPhaseRef.current
    if (phase === 'reaching') {
      armTimerRef.current += delta
      const p = Math.min(1, armTimerRef.current / ARM_REACH_SECONDS)
      const eased = 1 - (1 - p) * (1 - p)
      armCurDirRef.current.copy(armFromDirRef.current).lerp(armTargetDirRef.current, eased).normalize()
      armCurLenRef.current = armFromLenRef.current + (armTargetLenRef.current - armFromLenRef.current) * eased
      if (p >= 1) {
        armPhaseRef.current = 'holding'
        armTimerRef.current = 0
      }
    } else if (phase === 'holding') {
      armTimerRef.current += delta
      if (armTimerRef.current >= ARM_HOLD_SECONDS) {
        armFromDirRef.current.copy(armCurDirRef.current)
        armFromLenRef.current = armCurLenRef.current
        armPhaseRef.current = 'returning'
        armTimerRef.current = 0
      }
    } else if (phase === 'returning') {
      armTimerRef.current += delta
      const p = Math.min(1, armTimerRef.current / ARM_RETURN_SECONDS)
      const eased = p * p
      armCurDirRef.current.copy(armFromDirRef.current).lerp(ARM_REST_DIR, eased).normalize()
      armCurLenRef.current = armFromLenRef.current + (ARM_REST_LENGTH - armFromLenRef.current) * eased
      if (p >= 1) {
        armPhaseRef.current = 'idle'
        armTimerRef.current = 0
      }
    }

    if (shoulderRef.current) {
      scratchQuat.setFromUnitVectors(DOWN, armCurDirRef.current)
      shoulderRef.current.quaternion.copy(scratchQuat)
    }
    if (limbRef.current) {
      limbRef.current.scale.y = armCurLenRef.current
      limbRef.current.position.y = -armCurLenRef.current / 2
    }

    // --- Resting-hand fingers: slow tap while it "thinks" (and the other
    // hand isn't busy reaching) ---
    const tapping = isBotThinking && armPhaseRef.current === 'idle'
    for (let i = 0; i < fingerRefs.current.length; i++) {
      const f = fingerRefs.current[i]
      if (!f) continue
      if (tapping) {
        f.rotation.x = Math.sin(t * FINGER_TAP_SPEED + i * 1.3) * 0.22 - 0.1
      } else {
        f.rotation.x += (-0.1 - f.rotation.x) * Math.min(1, delta * 4)
      }
    }

    // --- Head tracking + stare-back scare ---
    scratchHeadWorld.set(
      BOT_POSITION[0] + HEAD_POSITION[0],
      BOT_POSITION[1] + HEAD_POSITION[1],
      BOT_POSITION[2] + HEAD_POSITION[2],
    )
    scratchToCamera.copy(camera.position).sub(scratchHeadWorld)
    const targetYaw = Math.max(
      -HEAD_YAW_RANGE,
      Math.min(HEAD_YAW_RANGE, Math.atan2(scratchToCamera.x, scratchToCamera.z)),
    )

    scratchCamForward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    scratchCamToBot.copy(scratchHeadWorld).sub(camera.position).normalize()
    const isLookingAtBot = scratchCamForward.dot(scratchCamToBot) > STARE_DOT_THRESHOLD

    if (
      scaresEnabled &&
      isLookingAtBot &&
      !wasLookingAtBotRef.current &&
      t > stareCooldownRef.current &&
      Math.random() < STARE_CHANCE
    ) {
      stareUntilRef.current = t + STARE_SECONDS
      stareCooldownRef.current = t + STARE_COOLDOWN_SECONDS
    }
    wasLookingAtBotRef.current = isLookingAtBot

    if (headRef.current) {
      if (t < stareUntilRef.current) {
        headRef.current.rotation.y = targetYaw
        headYawRef.current = targetYaw
      } else {
        headYawRef.current += (targetYaw - headYawRef.current) * Math.min(1, delta * HEAD_LERP)
        headRef.current.rotation.y = headYawRef.current
      }

      if (tiltPhaseRef.current > 0) {
        tiltPhaseRef.current = Math.max(0, tiltPhaseRef.current - delta)
        const p = tiltPhaseRef.current / BLUNDER_SECONDS
        headRef.current.rotation.z = Math.sin(p * Math.PI) * BLUNDER_TILT
      } else {
        headRef.current.rotation.z = 0
      }
    }

    // --- Grin widens briefly on a capture or a player blunder ---
    if (mouthRef.current) {
      if (grinPhaseRef.current > 0) {
        grinPhaseRef.current = Math.max(0, grinPhaseRef.current - delta)
        const p = grinPhaseRef.current / GRIN_PULSE_SECONDS
        const widen = 1 + Math.sin(p * Math.PI) * GRIN_WIDEN
        mouthRef.current.scale.set(widen, 1 + Math.sin(p * Math.PI) * 0.15, 1)
      } else {
        mouthRef.current.scale.set(1, 1, 1)
      }
    }

    // --- Eyes: steady glow, plus flicker + stare boost when scares are on ---
    const flickerM = flickerMultiplierRef?.current ?? 1
    const glow = scaresEnabled
      ? EYE_BASE_GLOW * flickerM + (t < stareUntilRef.current ? EYE_SCARE_GLOW - EYE_BASE_GLOW : 0)
      : EYE_BASE_GLOW
    for (const mat of eyeMatRefs.current) {
      if (mat) mat.emissiveIntensity = glow
    }
  })

  return (
    <group position={BOT_POSITION}>
      <group ref={robeScaleGroupRef}>
        <mesh geometry={geo.robe} castShadow={castShadow} receiveShadow={castShadow}>
          <meshStandardMaterial color="#07070a" roughness={0.96} metalness={0} />
        </mesh>
        {/* Ragged hem fragments — a battered, tattered coat edge. */}
        {geo.tatters.map((shard, i) => (
          <mesh
            key={i}
            position={[Math.sin(shard.angle) * shard.radius, 0.01, Math.cos(shard.angle) * shard.radius]}
            rotation={[Math.PI + shard.tilt, -shard.angle, shard.tilt]}
          >
            <coneGeometry args={[0.035, shard.length, 3]} />
            <meshStandardMaterial color="#060608" roughness={1} />
          </mesh>
        ))}
      </group>

      {/* Head: gaunt skull + a darker inset "face void" where a face would
          be, two wide staring eyes with tiny pupils, a too-wide jagged
          grin, a battered crooked top hat, and (above Low quality) wild
          hair sticking out from under it. */}
      <group ref={headRef} position={HEAD_POSITION}>
        <mesh castShadow={castShadow} scale={[0.92, 1.2, 0.96]}>
          <sphereGeometry args={[0.1, 16, 14]} />
          <meshStandardMaterial color="#0c0c0f" roughness={0.95} />
        </mesh>
        <mesh position={[0, -0.01, 0.045]} scale={[1, 1.08, 0.9]}>
          <sphereGeometry args={[0.078, 14, 12]} />
          <meshStandardMaterial color="#000000" roughness={1} />
        </mesh>

        {/* Eyes: pale, wide sclera with a tiny glowing pupil. */}
        {[-1, 1].map((side, i) => (
          <group key={side} position={[side * 0.048, 0.015, 0.075]}>
            <mesh scale={[1, 0.85, 0.6]}>
              <sphereGeometry args={[0.026, 12, 10]} />
              <meshStandardMaterial color="#c9c7c2" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0, 0.012]}>
              <sphereGeometry args={[0.008, 8, 8]} />
              <meshStandardMaterial
                ref={(m) => {
                  eyeMatRefs.current[i] = m
                }}
                color="#000000"
                emissive="#7fe8c8"
                emissiveIntensity={EYE_BASE_GLOW}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}

        {/* Grin: a wide dark mouth cavity packed with long thin jagged
            teeth, widening briefly on a capture or a player blunder. */}
        <group ref={mouthRef} position={[0, -0.05, 0.082]}>
          <mesh>
            <boxGeometry args={[0.15, 0.028, 0.018]} />
            <meshStandardMaterial color="#14100e" roughness={1} />
          </mesh>
          {geo.teeth.map((tooth, i) => (
            <mesh
              key={i}
              position={[tooth.x, tooth.upper ? 0.012 + tooth.jitter : -0.012 + tooth.jitter, 0.006]}
              rotation={[tooth.upper ? Math.PI : 0, 0, tooth.jitter * 4]}
            >
              <coneGeometry args={[0.006, tooth.length, 4]} />
              <meshStandardMaterial color="#cfc8ad" roughness={0.75} />
            </mesh>
          ))}
        </group>

        {/* Battered, crooked tall top hat. */}
        <group position={[0, 0.11, -0.005]} rotation={[-0.08, 0, 0.17]}>
          <mesh castShadow={castShadow} position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.058, 0.07, 0.2, 10]} />
            <meshStandardMaterial color="#0a0a0c" roughness={0.9} />
          </mesh>
          <mesh castShadow={castShadow} position={[0, 0.002, 0]} scale={[1.6, 1, 1.3]}>
            <cylinderGeometry args={[0.1, 0.1, 0.014, 14]} />
            <meshStandardMaterial color="#0a0a0c" roughness={0.9} />
          </mesh>
        </group>

        {showHair &&
          geo.hair.map((strand, i) => (
            <mesh
              key={i}
              position={[
                Math.sin(strand.angle) * 0.09 * strand.outward,
                0.04 + strand.tilt * 0.05,
                Math.cos(strand.angle) * 0.09 * strand.outward,
              ]}
              rotation={[Math.PI / 2 + strand.tilt, -strand.angle, 0]}
            >
              <coneGeometry args={[0.006, strand.length, 3]} />
              <meshStandardMaterial color="#050505" roughness={1} />
            </mesh>
          ))}
      </group>

      {/* Reaching arm: a shoulder pivot that aims a stretchy limb at the
          target square, instead of a multi-bone IK chain — simpler, and
          the unnatural stretch reads as unsettling rather than broken. */}
      <group ref={shoulderRef} position={SHOULDER_POSITION}>
        <mesh castShadow={castShadow}>
          <sphereGeometry args={[0.04, 10, 8]} />
          <meshStandardMaterial color="#07070a" roughness={0.92} />
        </mesh>
        <mesh ref={limbRef} position={[0, -ARM_REST_LENGTH / 2, 0]} scale={[1, ARM_REST_LENGTH, 1]} castShadow={castShadow}>
          <cylinderGeometry args={[0.018, 0.03, 1, 8]} />
          <meshStandardMaterial color="#050507" roughness={0.92} />
        </mesh>
      </group>

      {/* Resting hand: long, bony fingers with claw-like nails, resting on
          the near edge of the table, tapping slowly while it "thinks". */}
      <group position={REST_HAND_POSITION}>
        <mesh castShadow={castShadow}>
          <sphereGeometry args={[0.038, 8, 8]} />
          <meshStandardMaterial color="#07070a" roughness={0.92} />
        </mesh>
        {Array.from({ length: FINGER_COUNT }).map((_, i) => {
          const spread = (i - (FINGER_COUNT - 1) / 2) * 0.034
          return (
            <group
              key={i}
              position={[spread, 0, 0]}
              rotation={[-0.1, 0, 0]}
              ref={(g) => {
                fingerRefs.current[i] = g
              }}
            >
              <mesh castShadow={castShadow} position={[0, 0, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.006, 0.01, 0.14, 6]} />
                <meshStandardMaterial color="#050507" roughness={0.9} />
              </mesh>
              <mesh position={[0, 0, 0.145]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.009, 0.03, 5]} />
                <meshStandardMaterial color="#d8d3c4" roughness={0.55} />
              </mesh>
            </group>
          )
        })}
      </group>
    </group>
  )
}
