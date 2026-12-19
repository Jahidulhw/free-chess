import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useSceneModel } from '../realism/sceneAssets'
import { AnimationClip, AnimationMixer, DoubleSide, Quaternion, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { getCharacter } from './characters'
import { HeldItem } from './HeldItems'
import { AvatarSneakers } from './Sneakers'
import { GasCloud } from './GasCloud'
import { createHoldPose } from './holdPose'
import { useStyledHair } from './useStyledHair'
import { itemDurationMs } from './useInventory'
import { isVape } from './vapes'
import { playEquipment } from './nomSound'
import { BotAvatarBoundary as AvatarBoundary } from '../realism/BotAvatarBoundary'
import { CHAIR_FAR_POSITION, CHAIR_FAR_FACING } from '../realism/sceneConstants'

// All avatars face +Z with the origin between the feet. They read a pose from
// `poseRef.current` every frame ({ x, z, facing, pitch, seated }, already in
// this player's room coordinates) and ease toward it. Without a poseRef,
// they idle in the character preview.

const THIGH = 0.45
const SHIN = 0.45
const STAND_HIP_Y = 0.95
const SEAT_HIP_Y = 0.545
const PREVIEW_POSE = { x: 0, z: 0, facing: 0, pitch: 0, seated: false }

function angleDiff(target, current) {
  let d = target - current
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const lerp = (a, b, t) => a + (b - a) * t

function Headwear({ c }) {
  if (c.headwear === 'cap') {
    return (
      <group>
        <mesh position={[0, 0.07, 0]} castShadow>
          <cylinderGeometry args={[0.112, 0.118, 0.07, 18]} />
          <meshStandardMaterial color={c.accent} roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.045, 0.11]} rotation={[0.12, 0, 0]}>
          <boxGeometry args={[0.2, 0.012, 0.12]} />
          <meshStandardMaterial color={c.accent} roughness={0.9} />
        </mesh>
      </group>
    )
  }
  if (c.headwear === 'beanie') {
    return (
      <group>
        <mesh position={[0, 0.015, 0]} scale={[1, 1.1, 1]} castShadow>
          <sphereGeometry args={[0.118, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={c.accent} roughness={1} />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.122, 0.122, 0.04, 18]} />
          <meshStandardMaterial color={c.accent} roughness={1} />
        </mesh>
      </group>
    )
  }
  if (c.headwear === 'hood') {
    // A shell open toward +Z (the face); phi = PI/2 points at +Z
    const opening = 1.5
    return (
      <mesh position={[0, 0.01, -0.01]} scale={[1, 1.12, 1.05]} castShadow>
        <sphereGeometry args={[0.15, 20, 14, Math.PI / 2 + opening / 2, Math.PI * 2 - opening, 0, Math.PI * 0.78]} />
        <meshStandardMaterial color={c.accent} roughness={1} side={DoubleSide} />
      </mesh>
    )
  }
  return null
}

function Eyes({ c }) {
  const positions = [
    [-0.038, 0.02, 0.098],
    [0.038, 0.02, 0.098],
  ]
  if (c.eyes === 'glow') {
    return positions.map((p, i) => (
      <mesh key={i} position={p}>
        <sphereGeometry args={[0.014, 10, 8]} />
        <meshStandardMaterial color={c.eyeColor} emissive={c.eyeColor} emissiveIntensity={3} toneMapped={false} />
      </mesh>
    ))
  }
  if (c.eyes === 'hollow') {
    return (
      <>
        {positions.map((p, i) => (
          <mesh key={i} position={[p[0], p[1], p[2] - 0.004]} scale={[1, 1.3, 0.5]}>
            <sphereGeometry args={[0.022, 12, 8]} />
            <meshStandardMaterial color="#050505" roughness={1} />
          </mesh>
        ))}
        {/* Crack across the mask */}
        <mesh position={[0.03, 0.055, 0.1]} rotation={[0, 0, 0.9]}>
          <boxGeometry args={[0.07, 0.004, 0.004]} />
          <meshStandardMaterial color="#2a2522" />
        </mesh>
      </>
    )
  }
  return positions.map((p, i) => (
    <mesh key={i} position={p}>
      <sphereGeometry args={[0.012, 8, 6]} />
      <meshStandardMaterial color="#15100c" roughness={0.4} />
    </mesh>
  ))
}

function Limb({ radius, length, color }) {
  return (
    <mesh position={[0, -length / 2 - radius * 0.3, 0]} castShadow>
      <capsuleGeometry args={[radius, length, 4, 10]} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  )
}

export function CharacterAvatar({ poseRef, characterId, name }) {
  const c = getCharacter(characterId)
  const root = useRef(null)
  const motion = useRef({ init: false, x: 0, z: 0, rot: 0, lean: 0, sitT: 0, walk: 0, speed: 0, headYaw: 0, headPitch: 0 })

  // Update before either kind of avatar animates, including after a GLB loads.
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const pose = poseRef ? poseRef.current : PREVIEW_POSE
    if (!root.current) return
    if (!pose) {
      root.current.visible = false
      return
    }
    root.current.visible = true
    const st = motion.current
    const seated = Boolean(pose.seated)
    const tx = seated ? CHAIR_FAR_POSITION[0] : pose.x
    const tz = seated ? CHAIR_FAR_POSITION[2] : pose.z
    const trot = seated ? CHAIR_FAR_FACING : pose.facing
    if (!st.init) {
      st.x = tx
      st.z = tz
      st.rot = trot
      st.sitT = seated ? 1 : 0
      st.init = true
    }
    const k = 1 - Math.exp(-dt * 10)
    const px = st.x
    const pz = st.z
    st.x += (tx - st.x) * k
    st.z += (tz - st.z) * k
    const moved = Math.hypot(st.x - px, st.z - pz) / Math.max(dt, 1e-4)
    st.speed += (moved - st.speed) * Math.min(1, dt * 8)
    st.rot += angleDiff(trot, st.rot) * k
    st.lean += ((pose.lean ?? 0) - st.lean) * k
    // Bend the knees on the way down, then straighten out beside the chair.
    const fall = clamp((Math.abs(st.lean) - .18) / (Math.PI / 2 - .18), 0, 1)
    const bend = seated ? 1 - fall : .55 * Math.sin(Math.PI * fall)
    st.sitT += (bend - st.sitT) * Math.min(1, dt * (fall ? 9 : 4))

    st.walk = Math.min(1, st.speed / 1.2) * (1 - st.sitT)

    const headYawTarget = seated ? clamp(angleDiff(pose.facing ?? 0, CHAIR_FAR_FACING), -1.1, 1.1) : 0
    const headPitchTarget = clamp(-(pose.pitch ?? 0), -0.6, 0.7)
    st.headYaw += (headYawTarget - st.headYaw) * k
    st.headPitch += (headPitchTarget - st.headPitch) * k

    const slide = seated ? -.55 * Math.sign(st.lean) * fall : 0
    root.current.position.set(st.x + slide, .19 * fall, st.z)
    root.current.rotation.set(0, st.rot, st.lean, 'YXZ')
  }, -1)

  const simple = <SimpleAvatar c={c} motion={motion} name={name} />
  return (
    <group ref={root} visible={!poseRef}>
      {c.model ? (
        <AvatarBoundary key={c.model} fallback={simple}>
          <Suspense fallback={null}>
            <RiggedAvatar character={c} motion={motion} name={name} itemPose={c.items ? poseRef : null} />
          </Suspense>
        </AvatarBoundary>
      ) : simple}
    </group>
  )
}

// Measure only when the UI changes. Test the projected label before Html
// moves it so a fast camera turn can't flash the name across the buttons.
function createNameTagLayout() {
  const point = new Vector3()
  let layout

  function watchNameTag(label) {
    const viewport = label.closest('.realism-canvas-wrapper')
    const shell = viewport?.closest('.realism-shell')
    const ui = shell?.querySelector('.realism-ui')
    if (!ui) return

    let obstacles
    function measure() {
      const { left, top } = viewport.getBoundingClientRect()
      const { width, height } = label.getBoundingClientRect()
      const boxes = obstacles.map(el => el.getBoundingClientRect()).filter(r => r.width && r.height)
      layout = { label, left, top, width, height, boxes }
    }
    const resize = new ResizeObserver(measure)
    function watchControls() {
      // The toolbar can wrap. Include buttons outside their panels, such
      // as the touch mini board's expand button.
      obstacles = Array.from(ui.querySelectorAll(
        ':scope > :not(.mad-feeling, .realism-enter-hint, .realism-controls), ' +
        '.realism-controls > *, .realism-enter-hint p, .realism-settings__panel, .touch-board-size, .touch-actions'
      ))
      resize.disconnect()
      for (const el of [viewport, label, ...obstacles]) resize.observe(el)
      measure()
    }
    const changes = new MutationObserver(watchControls)
    changes.observe(ui, { childList: true, subtree: true })
    changes.observe(shell, { attributes: true, attributeFilter: ['class'] })
    watchControls()
    return () => {
      changes.disconnect()
      resize.disconnect()
      layout = null
    }
  }

  function calculatePosition(anchor, camera, size) {
    if (!layout) return [0, 0]
    point.setFromMatrixPosition(anchor.matrixWorld).project(camera)
    const { label, left, top, width, height, boxes } = layout
    const x = (point.x + 1) * size.width / 2
    const bottom = (1 - point.y) * size.height / 2 - 4
    const fits = x >= width / 2 && x <= size.width - width / 2 && bottom >= height && bottom <= size.height
    const blocked = boxes.some(r =>
      left + x + width / 2 > r.left - 3 && left + x - width / 2 < r.right + 3 &&
      top + bottom > r.top - 3 && top + bottom - height < r.bottom + 3
    )
    label.style.visibility = fits && !blocked ? 'visible' : 'hidden'
    return [x, bottom - height / 2]
  }

  return { watchNameTag, calculatePosition }
}

function NameTag({ name, position }) {
  const { watchNameTag, calculatePosition } = useMemo(createNameTagLayout, [])
  return (
    <Html position={position} center calculatePosition={calculatePosition} zIndexRange={[0, 0]} wrapperClass="online-nametag-anchor">
      <div ref={watchNameTag} className="online-nametag">{name}</div>
    </Html>
  )
}

function RiggedAvatar({ character, motion, name, itemPose }) {
  const { model, items } = character
  const { scene, animations } = useSceneModel(model)
  const tag = useRef(null)
  const prop = useRef(null)
  const sounding = useRef(null)
  const [{ item, worn }, setEquipment] = useState({ item: null, worn: false })
  const rig = useMemo(() => {
    // Animate an instance without changing the source skeleton.
    const avatar = clone(scene)
    const head = avatar.getObjectByName('Head')
    if (!head?.isBone) throw new Error(`Missing Head bone in ${model}`)
    avatar.traverse((node) => {
      if (node.isMesh) node.castShadow = true
    })
    const mixer = new AnimationMixer(avatar)
    const play = (clip) => mixer.clipAction(AnimationClip.findByName(animations, clip)).play()
    return {
      avatar, mixer, head,
      idle: play('Idle'), walk: play('Walk'), sit: play('Sit'),
      parentRotation: new Quaternion(), rootRotation: new Quaternion(),
    }
  }, [scene, animations, model])
  const grip = useMemo(() => itemPose && createHoldPose(rig.avatar), [itemPose, rig])
  useStyledHair(rig.avatar, () => itemPose?.current?.styled)
  const exhale = useMemo(() => itemPose && items.some(isVape) && {
    hitting: () => isVape(itemPose.current?.item) && itemPose.current.using === true,
    // Lips in the Head bone's space, breathing out along the face
    source: (pos, dir) => {
      rig.head.localToWorld(pos.set(0, -.01, .11))
      rig.head.getWorldDirection(dir)
      dir.y += .15
      dir.normalize()
      return true
    },
  }, [itemPose, items, rig])

  useEffect(() => () => {
    rig.avatar.traverse((node) => {
      if (node.isSkinnedMesh) node.skeleton.dispose()
    })
  }, [rig])

  useFrame(({ camera }, dt) => {
    const { sitT, walk, speed, headYaw, headPitch } = motion.current
    const { avatar, head, parentRotation, rootRotation } = rig
    const held = itemPose?.current?.item ?? null
    const wearing = !!itemPose?.current?.sneakersOn && !(held === 'sneakers' && itemPose.current.using)
    if (held !== item || worn !== wearing) setEquipment({ item: held, worn: wearing })
    // The same use arrives in several pose packets. Play the sound once.
    const sound = itemPose?.current?.using && held !== 'sandwich' && !isVape(held) && itemDurationMs(held) ? held : null
    if (sound && sound !== sounding.current) {
      const distance = Math.hypot(camera.position.x - motion.current.x, camera.position.z - motion.current.z)
      playEquipment(sound, itemDurationMs(sound), .7 / Math.max(1, distance))
    }
    sounding.current = sound
    const lift = grip?.beforeMix(itemPose.current, dt) ?? 0
    rig.idle.setEffectiveWeight(1 - sitT - walk)
    // Each one-second cycle plants two 0.58 m steps.
    rig.walk.setEffectiveWeight(walk).setEffectiveTimeScale(clamp(speed / 1.16, 0.6, 1.8))
    rig.sit.setEffectiveWeight(sitT)
    rig.mixer.update(Math.min(dt, 0.1))
    // The thighs rotate in an arc while glTF blends hip height linearly.
    // Lift the root during the transition to keep the soles above the floor.
    avatar.position.setY((0.30 - 0.15 * sitT) * sitT * (1 - sitT))

    // Cancel the animated spine's lean so look angles stay relative to the player.
    head.parent.getWorldQuaternion(parentRotation)
    avatar.getWorldQuaternion(rootRotation)
    head.rotation.set(lerp(headPitch, held === 'sneakers' ? .55 : .15, lift), headYaw * (1 - lift), 0, 'YXZ')
    head.quaternion.premultiply(rootRotation).premultiply(parentRotation.invert())
    grip?.apply(prop.current, head, rootRotation)
    if (tag.current) {
      const pos = tag.current.position
      avatar.worldToLocal(head.getWorldPosition(pos))
      pos.y += itemPose?.current?.styled ? .33 : .29
    }
  })

  return (
    <primitive object={rig.avatar}>
      {exhale && <GasCloud hitting={exhale.hitting} source={exhale.source} />}
      {item && (
        <group ref={prop} name="RemoteHeldItem">
          {item !== 'sneakers' && <HeldItem item={item} motion={grip.motion} />}
        </group>
      )}
      {(item === 'sneakers' || worn) && (
        <AvatarBoundary>
          <Suspense fallback={null}>
            <AvatarSneakers avatar={rig.avatar} prop={prop} motion={grip.motion} pose={itemPose} worn={worn} />
          </Suspense>
        </AvatarBoundary>
      )}
      {name && (
        <group ref={tag}>
          <NameTag name={name} />
        </group>
      )}
    </primitive>
  )
}

function SimpleAvatar({ c, motion, name }) {
  const hips = useRef(null)
  const torso = useRef(null)
  const head = useRef(null)
  const legL = useRef(null)
  const legR = useRef(null)
  const kneeL = useRef(null)
  const kneeR = useRef(null)
  const armL = useRef(null)
  const armR = useRef(null)
  const elbowL = useRef(null)
  const elbowR = useRef(null)
  const phase = useRef(0)

  useFrame((state, rawDt) => {
    const st = motion.current
    const { walk, sitT: t } = st
    if (walk > 0.05) phase.current += Math.min(rawDt, 0.1) * (5 + st.speed * 3)
    const swing = Math.sin(phase.current) * 0.6 * walk
    const breathe = Math.sin(state.clock.elapsedTime * 1.7) * 0.012
    hips.current.position.set(0, lerp(STAND_HIP_Y + Math.abs(swing) * 0.03, SEAT_HIP_Y, t), lerp(0, -0.06, t))
    torso.current.rotation.x = lerp(0.03 + walk * 0.06, 0.14, t) + breathe
    head.current.rotation.set(st.headPitch - torso.current.rotation.x, st.headYaw, 0)

    legL.current.rotation.x = lerp(-swing * 0.75, -Math.PI / 2 + 0.06, t)
    legR.current.rotation.x = lerp(swing * 0.75, -Math.PI / 2 + 0.06, t)
    kneeL.current.rotation.x = lerp(Math.max(0, swing) * 1.1, Math.PI / 2 - 0.1, t)
    kneeR.current.rotation.x = lerp(Math.max(0, -swing) * 1.1, Math.PI / 2 - 0.1, t)
    armL.current.rotation.x = lerp(swing * 0.8, -0.8, t)
    armR.current.rotation.x = lerp(-swing * 0.8, -0.8, t)
    elbowL.current.rotation.x = lerp(-0.15 - Math.max(0, swing) * 0.5, -0.85, t)
    elbowR.current.rotation.x = lerp(-0.15 - Math.max(0, -swing) * 0.5, -0.85, t)
  })

  const legs = [
    [legL, kneeL, -0.09],
    [legR, kneeR, 0.09],
  ]
  const arms = [
    [armL, elbowL, -0.21, -0.1],
    [armR, elbowR, 0.21, 0.1],
  ]

  return (
    <>
      <group ref={hips}>
        <mesh castShadow>
          <boxGeometry args={[0.3, 0.14, 0.19]} />
          <meshStandardMaterial color={c.pants} roughness={0.9} />
        </mesh>
        {legs.map(([legRef, kneeRef, x]) => (
          <group key={x} ref={legRef} position={[x, -0.03, 0]}>
            <Limb radius={0.065} length={THIGH - 0.1} color={c.pants} />
            <group ref={kneeRef} position={[0, -THIGH, 0]}>
              <Limb radius={0.052} length={SHIN - 0.1} color={c.pants} />
              <mesh position={[0, -SHIN + 0.02, 0.05]} castShadow>
                <boxGeometry args={[0.095, 0.06, 0.22]} />
                <meshStandardMaterial color={c.shoes} roughness={0.7} />
              </mesh>
            </group>
          </group>
        ))}
        <group ref={torso} position={[0, 0.06, 0]}>
          <mesh position={[0, 0.27, 0]} scale={[1, 1, 0.62]} castShadow>
            <capsuleGeometry args={[0.165, 0.28, 4, 14]} />
            <meshStandardMaterial color={c.shirt} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.56, 0]}>
            <cylinderGeometry args={[0.045, 0.05, 0.09, 10]} />
            <meshStandardMaterial color={c.skin} roughness={0.8} />
          </mesh>
          <group ref={head} position={[0, 0.69, 0]}>
            <mesh scale={[0.92, 1.08, 1]} castShadow>
              <sphereGeometry args={[0.11, 20, 16]} />
              <meshStandardMaterial color={c.skin} roughness={c.eyes === 'hollow' ? 0.35 : 0.8} />
            </mesh>
            <Eyes c={c} />
            <Headwear c={c} />
            {name && <NameTag position={[0, 0.17, 0]} name={name} />}
          </group>
          {arms.map(([armRef, elbowRef, x, z]) => (
            <group key={x} ref={armRef} position={[x, 0.47, 0]} rotation-z={z}>
              <Limb radius={0.045} length={0.22} color={c.shirt} />
              <group ref={elbowRef} position={[0, -0.3, 0]}>
                <Limb radius={0.04} length={0.2} color={c.shortSleeves ? c.skin : c.shirt} />
                <mesh position={[0, -0.3, 0]} castShadow>
                  <sphereGeometry args={[0.045, 10, 8]} />
                  <meshStandardMaterial color={c.skin} roughness={0.8} />
                </mesh>
              </group>
            </group>
          ))}
        </group>
      </group>
    </>
  )
}
