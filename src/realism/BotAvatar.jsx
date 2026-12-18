import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { BOT_POSITION } from './sceneConstants'
import { loadPbrSet } from './pbrTextures'

// Posed, merged GLB produced by scripts/process-monster.mjs from the raw
// source model (public/realism/models/monster.glb — 284 meshes / 8
// materials / no skeleton). That script bends the figure into a seated,
// hunched pose and merges its geometry by material into exactly two
// movable groups — "monster_body_wrapper" and "monster_head_wrapper" —
// so the live scene only pays for a handful of draw calls per quality
// tier instead of 284.
const MODEL_HIGH = '/realism/models/monster-optimized.glb'
const MODEL_LOW = '/realism/models/monster-optimized-low.glb'

const SKIN_MATERIALS = new Set([
  'base_skin',
  'base_skin_1',
  'Mottled_dirty_umber_skin',
  'Raised_skin_folds',
  'Deep_creases',
  'Deep_creases_1',
])
const WET_MATERIALS = new Set(['Cloudy_ivory_eyeballs', 'Amber_brown_irises', 'Black_pupils', 'Old_stained_teeth'])

// Colors from the original source materials (see scripts/inspect-monster.mjs)
// — the exporter couldn't carry the base skin tone through cleanly, so it's
// filled in here with something in the same pale, sickly family.
const MATERIAL_COLORS = {
  base_skin: 0xcdbfae,
  base_skin_1: 0xcdbfae,
  Mottled_dirty_umber_skin: 0x907c69,
  Raised_skin_folds: 0xaa937c,
  Deep_creases: 0x4d3b35,
  Deep_creases_1: 0x4d3b35,
  Cloudy_ivory_eyeballs: 0xeae5d1,
  Amber_brown_irises: 0x94784f,
  Black_pupils: 0x120a0a,
  Mouth_cavity: 0x241414,
  Old_stained_teeth: 0xe4d7ba,
}

const EYE_BASE_GLOW = 0.55
const EYE_SCARE_GLOW = 1.8

const HEAD_YAW_RANGE = 0.55
const HEAD_LERP = 2.0
const STARE_DOT_THRESHOLD = 0.45
const STARE_CHANCE = 0.35
const STARE_SECONDS = 1.2
const STARE_COOLDOWN_SECONDS = 4

// Occasional idle head twitch, independent of the camera/stare logic.
const TWITCH_CHANCE_PER_SECOND = 0.05
const TWITCH_SECONDS = 0.35
const TWITCH_AMOUNT = 0.18

const BLUNDER_TILT = 0.3
const BLUNDER_SECONDS = 1.1

// Quick whole-body lean-forward on a bot move, replacing an arm reach —
// the body group's own pivot sits at the pelvis/seat, so rotating it
// pitches the whole seated figure forward over the table.
const LEAN_SECONDS = 0.6
const LEAN_AMOUNT = 0.16

const scratchHeadWorld = new THREE.Vector3()
const scratchToCamera = new THREE.Vector3()
const scratchCamForward = new THREE.Vector3()
const scratchCamToBot = new THREE.Vector3()

export function BotAvatar({ quality, flickerMultiplierRef, scaresEnabled, lastBotMove, isBlunder }) {
  const low = quality === 'low'
  const { scene: rawScene } = useGLTF(low ? MODEL_LOW : MODEL_HIGH)
  const { camera } = useThree()

  const scene = useMemo(() => rawScene.clone(true), [rawScene])
  const bodyGroup = useMemo(() => scene.getObjectByName('monster_body_wrapper'), [scene])
  const headGroup = useMemo(() => scene.getObjectByName('monster_head_wrapper'), [scene])
  const pupilMaterialRef = useRef(null)
  // Reusing the room's own CC0 concrete normal map (see
  // public/realism/textures/LICENSES.md), tiled small, as a subtle
  // grime/pore texture for the skin — "rough/scratchy... dark grime
  // texture" without needing a dedicated creature texture.
  const grime = useMemo(() => loadPbrSet('floor', quality, [6, 6]).normalMap, [quality])

  useEffect(() => {
    const castShadow = quality !== 'low'
    scene.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = castShadow
      o.receiveShadow = castShadow
      const isWet = WET_MATERIALS.has(o.name)
      const isSkin = SKIN_MATERIALS.has(o.name)
      const mat = new THREE.MeshStandardMaterial({
        name: o.name,
        color: MATERIAL_COLORS[o.name] ?? 0x8a7a68,
        roughness: isWet ? 0.15 : isSkin ? 0.92 : 0.85,
        metalness: 0,
        normalMap: isSkin ? grime : null,
        normalScale: isSkin ? new THREE.Vector2(0.35, 0.35) : undefined,
      })
      if (o.name === 'Black_pupils') {
        mat.emissive = new THREE.Color('#7fe8c8')
        mat.emissiveIntensity = EYE_BASE_GLOW
        mat.toneMapped = false
        pupilMaterialRef.current = mat
      }
      o.material = mat
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilding materials only when the scene/quality actually change
  }, [scene, quality, grime])

  // Head yaw tracking + the occasional "it's already staring at you" scare.
  const headYawRef = useRef(0)
  const wasLookingAtBotRef = useRef(false)
  const stareUntilRef = useRef(0)
  const stareCooldownRef = useRef(0)
  const twitchPhaseRef = useRef(0)
  const twitchSignRef = useRef(1)

  // Blunder head-tilt pulse — counts down from BLUNDER_SECONDS, 0 = none.
  const tiltPhaseRef = useRef(0)
  // Lean-forward pulse on a bot move — counts down from LEAN_SECONDS.
  const leanPhaseRef = useRef(0)

  useEffect(() => {
    if (!isBlunder || !scaresEnabled) return
    tiltPhaseRef.current = BLUNDER_SECONDS
  }, [isBlunder, scaresEnabled])

  useEffect(() => {
    if (!lastBotMove) return
    leanPhaseRef.current = LEAN_SECONDS
  }, [lastBotMove])

  useFrame((state, delta) => {
    if (!bodyGroup || !headGroup) return
    const t = state.clock.elapsedTime

    // --- Idle breathing + bob, always on ---
    const breathe = 1 + Math.sin(t * 0.9) * 0.012
    bodyGroup.scale.set(breathe, 1, breathe)
    bodyGroup.position.y = BOT_POSITION[1] + Math.sin(t * 0.9) * 0.006

    // --- Lean-forward pulse on a bot move ---
    if (leanPhaseRef.current > 0) {
      leanPhaseRef.current = Math.max(0, leanPhaseRef.current - delta)
      const p = leanPhaseRef.current / LEAN_SECONDS
      bodyGroup.rotation.x = Math.sin(p * Math.PI) * LEAN_AMOUNT
    } else {
      bodyGroup.rotation.x = 0
    }

    // --- Head tracking + stare-back scare + occasional idle twitch ---
    headGroup.getWorldPosition(scratchHeadWorld)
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

    if (scaresEnabled && twitchPhaseRef.current <= 0 && Math.random() < TWITCH_CHANCE_PER_SECOND * delta) {
      twitchPhaseRef.current = TWITCH_SECONDS
      twitchSignRef.current = Math.random() < 0.5 ? -1 : 1
    }

    if (t < stareUntilRef.current) {
      headGroup.rotation.y = targetYaw
      headYawRef.current = targetYaw
    } else {
      headYawRef.current += (targetYaw - headYawRef.current) * Math.min(1, delta * HEAD_LERP)
      headGroup.rotation.y = headYawRef.current
    }

    let tiltZ = 0
    if (tiltPhaseRef.current > 0) {
      tiltPhaseRef.current = Math.max(0, tiltPhaseRef.current - delta)
      const p = tiltPhaseRef.current / BLUNDER_SECONDS
      tiltZ += Math.sin(p * Math.PI) * BLUNDER_TILT
    }
    if (twitchPhaseRef.current > 0) {
      twitchPhaseRef.current = Math.max(0, twitchPhaseRef.current - delta)
      const p = twitchPhaseRef.current / TWITCH_SECONDS
      tiltZ += Math.sin(p * Math.PI) * TWITCH_AMOUNT * twitchSignRef.current
    }
    headGroup.rotation.z = tiltZ

    // --- Eyes: steady glow, plus flicker + stare boost when scares are on ---
    if (pupilMaterialRef.current) {
      const flickerM = flickerMultiplierRef?.current ?? 1
      pupilMaterialRef.current.emissiveIntensity = scaresEnabled
        ? EYE_BASE_GLOW * flickerM + (t < stareUntilRef.current ? EYE_SCARE_GLOW - EYE_BASE_GLOW : 0)
        : EYE_BASE_GLOW
    }
  })

  return <primitive object={scene} position={BOT_POSITION} />
}

useGLTF.preload(MODEL_HIGH)
useGLTF.preload(MODEL_LOW)
