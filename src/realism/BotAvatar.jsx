import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Quaternion, Vector3 } from 'three'
import { botGeometries } from './botGeometry'
import { squareLocalPosition } from './boardGeometry'
import { BOT_POSITION, BOARD_GROUP_POSITION } from './sceneConstants'

const HEAD_POSITION = [0, 1.27, 0.03]
const SHOULDER_POSITION = [0.17, 1.0, 0.08]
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
// by construction. Idle breathing/head-tracking run always; the rest of the
// "scares" are gated on `scaresEnabled`.
export function BotAvatar({ quality, flickerMultiplierRef, scaresEnabled, lastBotMove, boardOrientation, isBlunder }) {
  const geo = useMemo(() => botGeometries(), [])
  const castShadow = quality !== 'low'
  const { camera } = useThree()

  const robeScaleGroupRef = useRef(null)
  const headRef = useRef(null)
  const eyeMatRefs = useRef([null, null])
  const shoulderRef = useRef(null)
  const limbRef = useRef(null)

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
          <meshStandardMaterial color="#07070a" roughness={0.95} metalness={0} />
        </mesh>
      </group>

      {/* Head: hood shell + a darker inset sphere that reads as a shadowed
          void where a face would be, with two faint glowing eyes inside it. */}
      <group ref={headRef} position={HEAD_POSITION}>
        <mesh castShadow={castShadow}>
          <sphereGeometry args={[0.13, 16, 14]} />
          <meshStandardMaterial color="#0a0a0d" roughness={0.95} />
        </mesh>
        <mesh position={[0, -0.015, 0.055]}>
          <sphereGeometry args={[0.095, 14, 12]} />
          <meshStandardMaterial color="#000000" roughness={1} />
        </mesh>
        <mesh position={[-0.035, -0.01, 0.1]}>
          <sphereGeometry args={[0.011, 8, 8]} />
          <meshStandardMaterial
            ref={(m) => {
              eyeMatRefs.current[0] = m
            }}
            color="#7fe8c8"
            emissive="#7fe8c8"
            emissiveIntensity={EYE_BASE_GLOW}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0.035, -0.01, 0.1]}>
          <sphereGeometry args={[0.011, 8, 8]} />
          <meshStandardMaterial
            ref={(m) => {
              eyeMatRefs.current[1] = m
            }}
            color="#7fe8c8"
            emissive="#7fe8c8"
            emissiveIntensity={EYE_BASE_GLOW}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Arm: a shoulder pivot that aims a stretchy limb at the target
          square, instead of a multi-bone IK chain — simpler, and the
          unnatural stretch reads as unsettling rather than broken. */}
      <group ref={shoulderRef} position={SHOULDER_POSITION}>
        <mesh castShadow={castShadow}>
          <sphereGeometry args={[0.045, 10, 8]} />
          <meshStandardMaterial color="#07070a" roughness={0.9} />
        </mesh>
        <mesh ref={limbRef} position={[0, -ARM_REST_LENGTH / 2, 0]} scale={[1, ARM_REST_LENGTH, 1]} castShadow={castShadow}>
          <cylinderGeometry args={[0.022, 0.035, 1, 8]} />
          <meshStandardMaterial color="#050507" roughness={0.9} />
        </mesh>
      </group>
    </group>
  )
}
