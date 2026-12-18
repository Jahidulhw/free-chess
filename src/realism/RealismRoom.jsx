import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, DoubleSide } from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { woodTexture, noiseBumpTexture } from './textures'
import { loadPbrSet, loadWetRoughnessMap, loadLeakDecal } from './pbrTextures'
import { BotAvatar } from './BotAvatar'
import { BotAvatarBoundary } from './BotAvatarBoundary'
import {
  ROOM_WIDTH,
  ROOM_DEPTH,
  ROOM_HEIGHT,
  TABLE_CENTER_X,
  TABLE_CENTER_Z,
  TABLE_SIZE,
  TABLE_TOP_Y,
  TABLE_RIM_HEIGHT,
  LIGHT_SWITCH_X,
  LIGHT_SWITCH_Y,
  LIGHT_SWITCH_Z,
  CHAIR_NEAR_POSITION,
  CHAIR_NEAR_FACING,
  CHAIR_FAR_POSITION,
  CHAIR_FAR_FACING,
} from './sceneConstants'

RectAreaLightUniformsLib.init()

const AREA_BASE_INTENSITY = 14
const FILL_BASE_INTENSITY = 1.8
const TUBE_BASE_EMISSIVE = 2.2
const CEILING_BASE_INTENSITY = 9
const HEMI_BASE_INTENSITY = 1.1

const FIXTURE_X = 0
const FIXTURE_Y = ROOM_HEIGHT - 0.4
const FIXTURE_Z = -ROOM_DEPTH / 2 + 0.08

export function RealismRoom({
  quality,
  flicker,
  flickerMultiplierRef,
  roomLightOn,
  onLightSwitchSound,
  scaresEnabled,
  lastBotMove,
  isBlunder,
}) {
  const wallTex = useMemo(() => loadPbrSet('wall', quality, [2.6, 1.5]), [quality])
  const sideWallTex = useMemo(() => loadPbrSet('wall', quality, [2.9, 1.5]), [quality])
  const ceilingTex = useMemo(() => loadPbrSet('wall', quality, [2.3, 2.6]), [quality])
  const floorTex = useMemo(() => loadPbrSet('floor', quality, [2.3, 2.6]), [quality])
  const floorWetRough = useMemo(() => loadWetRoughnessMap('floor', quality, [2.3, 2.6]), [quality])
  const metalPipeTex = useMemo(() => loadPbrSet('metal', quality, [1, 8]), [quality])
  const metalSmallTex = useMemo(() => loadPbrSet('metal', quality, [1, 1]), [quality])
  const leakDecal = useMemo(() => loadLeakDecal(), [])
  const woodLight = useMemo(() => woodTexture(quality === 'low' ? 256 : 512, false), [quality])
  const woodBump = useMemo(() => noiseBumpTexture(256, 8, 1), [])
  const aoDecal = useMemo(() => makeAoDecal(), [])

  const areaLightRef = useRef(null)
  const fillLightRef = useRef(null)
  const tubeMatRef = useRef(null)
  const castShadows = quality !== 'low'
  const highQuality = quality === 'high'
  const shadowMapSize = quality === 'high' ? 1024 : 512

  // Ceiling panels, switched by the wall switch — independent of the
  // moody tube above, which always stays exactly as it was.
  const ceilingARef = useRef(null)
  const ceilingBRef = useRef(null)
  const ceilingPanelMatA = useRef(null)
  const ceilingPanelMatB = useRef(null)
  const hemiRef = useRef(null)
  const ceilingMultiplier = useRef(roomLightOn ? 1 : 0)
  const prevRoomLightOn = useRef(roomLightOn)

  useEffect(() => {
    const turningOn = roomLightOn && !prevRoomLightOn.current
    const turningOff = !roomLightOn && prevRoomLightOn.current
    prevRoomLightOn.current = roomLightOn
    if (turningOn) {
      if (flicker) {
        onLightSwitchSound?.('startup')
        runCeilingStartupSequence()
      } else {
        onLightSwitchSound?.('smooth')
        ceilingMultiplier.current = 1
      }
    } else if (turningOff) {
      onLightSwitchSound?.('off')
      ceilingMultiplier.current = 0
    }
  }, [roomLightOn, flicker, onLightSwitchSound])

  function runCeilingStartupSequence() {
    const steps = [0, 0.6, 0.05, 1, 0.15, 1]
    let i = 0
    const tick = () => {
      if (i >= steps.length) return
      ceilingMultiplier.current = steps[i]
      i += 1
      setTimeout(tick, 90 + Math.random() * 70)
    }
    tick()
  }

  useFrame(() => {
    const m = flickerMultiplierRef?.current ?? 1
    if (areaLightRef.current) areaLightRef.current.intensity = AREA_BASE_INTENSITY * m
    if (fillLightRef.current) fillLightRef.current.intensity = FILL_BASE_INTENSITY * m
    if (tubeMatRef.current) tubeMatRef.current.emissiveIntensity = TUBE_BASE_EMISSIVE * Math.max(m, 0.03)

    const cm = ceilingMultiplier.current
    if (ceilingARef.current) ceilingARef.current.intensity = CEILING_BASE_INTENSITY * cm
    if (ceilingBRef.current) ceilingBRef.current.intensity = CEILING_BASE_INTENSITY * cm
    if (ceilingPanelMatA.current) ceilingPanelMatA.current.emissiveIntensity = 2.5 * cm
    if (ceilingPanelMatB.current) ceilingPanelMatB.current.emissiveIntensity = 2.5 * cm
    if (hemiRef.current) hemiRef.current.intensity = HEMI_BASE_INTENSITY * cm
  })

  const halfW = ROOM_WIDTH / 2
  const halfD = ROOM_DEPTH / 2

  return (
    <group>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={castShadows} position={[0, 0, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
        <meshPhysicalMaterial
          map={floorTex.map}
          normalMap={floorTex.normalMap}
          roughnessMap={floorWetRough}
          aoMap={floorTex.aoMap}
          roughness={1}
          metalness={0.02}
          clearcoat={0.06}
          clearcoatRoughness={0.3}
        />
      </mesh>

      {/* Fake ambient-occlusion pool under the table */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[TABLE_CENTER_X, 0.001, TABLE_CENTER_Z]}>
        <circleGeometry args={[1.25, 32]} />
        <meshBasicMaterial
          map={aoDecal}
          transparent
          depthWrite={false}
          toneMapped={false}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>

      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, ROOM_HEIGHT, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
        <meshStandardMaterial
          map={ceilingTex.map}
          normalMap={ceilingTex.normalMap}
          roughnessMap={ceilingTex.roughnessMap}
          aoMap={ceilingTex.aoMap}
          roughness={1}
        />
      </mesh>

      {/* Overhead fluorescent panels — off by default, switched on with the
          wall switch. Same textures/grime stay visible either way. */}
      {[-1.3, 1.3].map((x, i) => (
        <group key={`ceiling-panel-${i}`} position={[x, ROOM_HEIGHT - 0.01, -0.6]}>
          <mesh>
            <boxGeometry args={[1.1, 0.02, 0.3]} />
            <meshStandardMaterial
              ref={i === 0 ? ceilingPanelMatA : ceilingPanelMatB}
              color="#dff0ff"
              emissive="#bfe4ff"
              emissiveIntensity={0}
              toneMapped={false}
            />
          </mesh>
          <rectAreaLight
            ref={i === 0 ? ceilingARef : ceilingBRef}
            rotation={[-Math.PI / 2, 0, 0]}
            width={1}
            height={0.25}
            intensity={0}
            color="#eaf6ff"
          />
        </group>
      ))}
      <hemisphereLight ref={hemiRef} args={['#bcd6da', '#1a1510', 0]} />

      {/* Back wall */}
      <mesh position={[0, ROOM_HEIGHT / 2, -halfD]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_HEIGHT]} />
        <meshStandardMaterial
          map={wallTex.map}
          normalMap={wallTex.normalMap}
          roughnessMap={wallTex.roughnessMap}
          aoMap={wallTex.aoMap}
          roughness={1}
        />
      </mesh>

      {/* Leak/grime streaks under the fixture, draped down the back wall */}
      <mesh position={[FIXTURE_X + 0.55, ROOM_HEIGHT * 0.42, -halfD + 0.01]}>
        <planeGeometry args={[1.1, 1.9]} />
        <meshStandardMaterial
          map={leakDecal.map}
          alphaMap={leakDecal.alphaMap}
          transparent
          depthWrite={false}
          roughness={1}
          color="#9fae9c"
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
      <mesh position={[FIXTURE_X - 0.9, ROOM_HEIGHT * 0.3, -halfD + 0.01]} rotation={[0, 0, 0.08]}>
        <planeGeometry args={[0.7, 1.3]} />
        <meshStandardMaterial
          map={leakDecal.map}
          alphaMap={leakDecal.alphaMap}
          transparent
          depthWrite={false}
          roughness={1}
          color="#8a9a90"
          opacity={0.75}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>

      {/* Front wall (behind the entry point, keeps the room enclosed) */}
      <mesh position={[0, ROOM_HEIGHT / 2, halfD]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_HEIGHT]} />
        <meshStandardMaterial
          map={wallTex.map}
          normalMap={wallTex.normalMap}
          roughnessMap={wallTex.roughnessMap}
          aoMap={wallTex.aoMap}
          roughness={1}
          side={DoubleSide}
        />
      </mesh>

      {/* Side walls */}
      <mesh position={[-halfW, ROOM_HEIGHT / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_DEPTH, ROOM_HEIGHT]} />
        <meshStandardMaterial
          map={sideWallTex.map}
          normalMap={sideWallTex.normalMap}
          roughnessMap={sideWallTex.roughnessMap}
          aoMap={sideWallTex.aoMap}
          roughness={1}
        />
      </mesh>
      <mesh position={[halfW, ROOM_HEIGHT / 2, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_DEPTH, ROOM_HEIGHT]} />
        <meshStandardMaterial
          map={sideWallTex.map}
          normalMap={sideWallTex.normalMap}
          roughnessMap={sideWallTex.roughnessMap}
          aoMap={sideWallTex.aoMap}
          roughness={1}
        />
      </mesh>

      {/* Ceiling pipe running along one wall */}
      <mesh position={[-halfW + 0.3, ROOM_HEIGHT - 0.15, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow={castShadows}>
        <cylinderGeometry args={[0.05, 0.05, ROOM_DEPTH - 0.4, 16]} />
        <meshStandardMaterial
          map={metalPipeTex.map}
          normalMap={metalPipeTex.normalMap}
          roughnessMap={metalPipeTex.roughnessMap}
          aoMap={metalPipeTex.aoMap}
          metalness={0.8}
        />
      </mesh>
      {/* Pipe brackets */}
      {[-2, 0, 2].map((z) => (
        <mesh key={`bracket-${z}`} position={[-halfW + 0.3, ROOM_HEIGHT - 0.22, z]}>
          <boxGeometry args={[0.1, 0.03, 0.08]} />
          <meshStandardMaterial
            map={metalSmallTex.map}
            normalMap={metalSmallTex.normalMap}
            roughnessMap={metalSmallTex.roughnessMap}
            metalness={0.7}
          />
        </mesh>
      ))}

      {/* Hanging cord to the fixture */}
      <mesh position={[FIXTURE_X - 0.5, ROOM_HEIGHT - 0.2, FIXTURE_Z + 0.02]}>
        <cylinderGeometry args={[0.008, 0.008, 0.65, 8]} />
        <meshStandardMaterial color="#141412" roughness={0.85} />
      </mesh>
      {/* Pull-switch on the cord */}
      <mesh position={[FIXTURE_X - 0.5, ROOM_HEIGHT - 0.55, FIXTURE_Z + 0.02]}>
        <capsuleGeometry args={[0.012, 0.03, 4, 8]} />
        <meshStandardMaterial color="#201f1d" roughness={0.6} metalness={0.2} />
      </mesh>

      {/* Fluorescent tube fixture, mounted close to the wall */}
      <group position={[FIXTURE_X, FIXTURE_Y, FIXTURE_Z]}>
        <mesh castShadow={castShadows}>
          <boxGeometry args={[1.3, 0.08, 0.16]} />
          <meshStandardMaterial
            map={metalSmallTex.map}
            normalMap={metalSmallTex.normalMap}
            roughnessMap={metalSmallTex.roughnessMap}
            metalness={0.7}
          />
        </mesh>
        <mesh position={[0, -0.045, 0.01]}>
          <boxGeometry args={[1.1, 0.035, 0.08]} />
          <meshStandardMaterial
            ref={tubeMatRef}
            color="#eaf6ff"
            emissive="#bfe9ff"
            emissiveIntensity={TUBE_BASE_EMISSIVE}
            toneMapped={false}
          />
        </mesh>
        {/* Broad wall-wash light: the tube's real visible contribution */}
        <rectAreaLight
          ref={areaLightRef}
          position={[0, -0.05, 0.05]}
          rotation={[-1.78, 0, 0]}
          width={1.1}
          height={0.5}
          intensity={AREA_BASE_INTENSITY}
          color="#cfeaff"
        />
        {/* Weak point light so the table/pieces still get real shadows */}
        <pointLight
          ref={fillLightRef}
          position={[0, -0.55, 1.9]}
          intensity={FILL_BASE_INTENSITY}
          distance={6}
          decay={2}
          color="#dff2ff"
          castShadow={castShadows}
          shadow-mapSize-width={shadowMapSize}
          shadow-mapSize-height={shadowMapSize}
          shadow-camera-near={0.1}
          shadow-camera-far={6}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
        />
      </group>

      {/* Table */}
      <group position={[TABLE_CENTER_X, 0, TABLE_CENTER_Z]}>
        <mesh position={[0, 0.75, 0]} castShadow={castShadows} receiveShadow={castShadows}>
          <boxGeometry args={[TABLE_SIZE, 0.06, TABLE_SIZE]} />
          <meshPhysicalMaterial
            map={woodLight}
            bumpMap={woodBump}
            bumpScale={0.006}
            roughness={0.38}
            metalness={0.02}
            clearcoat={highQuality ? 0.6 : 0.3}
            clearcoatRoughness={0.25}
          />
        </mesh>
        {/* Darker trim lip around the top edge — its own layer sitting flush
            on top of the table slab, not sharing a face with it */}
        <mesh position={[0, TABLE_TOP_Y + TABLE_RIM_HEIGHT / 2, 0]} castShadow={castShadows}>
          <boxGeometry args={[TABLE_SIZE + 0.03, TABLE_RIM_HEIGHT, TABLE_SIZE + 0.03]} />
          <meshStandardMaterial map={woodLight} color="#2a1710" roughness={0.5} />
        </mesh>
        {[
          [-0.65, -0.65],
          [0.65, -0.65],
          [-0.65, 0.65],
          [0.65, 0.65],
        ].map(([x, z]) => (
          <mesh key={`${x}-${z}`} position={[x, 0.37, z]} castShadow={castShadows}>
            <cylinderGeometry args={[0.035, 0.045, 0.74, 12]} />
            <meshStandardMaterial
              map={metalSmallTex.map}
              normalMap={metalSmallTex.normalMap}
              roughnessMap={metalSmallTex.roughnessMap}
              metalness={0.6}
            />
          </mesh>
        ))}
        {/* Cross braces between legs for a sturdier look */}
        <mesh position={[0, 0.08, -0.65]} rotation={[0, 0, Math.PI / 2]} castShadow={castShadows}>
          <cylinderGeometry args={[0.018, 0.018, 1.3, 8]} />
          <meshStandardMaterial map={metalSmallTex.map} normalMap={metalSmallTex.normalMap} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.08, 0.65]} rotation={[0, 0, Math.PI / 2]} castShadow={castShadows}>
          <cylinderGeometry args={[0.018, 0.018, 1.3, 8]} />
          <meshStandardMaterial map={metalSmallTex.map} normalMap={metalSmallTex.normalMap} metalness={0.6} />
        </mesh>
      </group>

      {/* The player's chair (near, spawn side) and the bot's chair (far side) */}
      <Chair position={CHAIR_FAR_POSITION} facing={CHAIR_FAR_FACING} metalTex={metalSmallTex} castShadows={castShadows} />
      <Chair position={CHAIR_NEAR_POSITION} facing={CHAIR_NEAR_FACING} metalTex={metalSmallTex} castShadows={castShadows} />
      {/* A local error boundary + Suspense so a bad model/material or a
          mid-game GLB swap (e.g. on a quality change) only hides the bot
          itself, never the whole scene — the outer Suspense in
          RealismGameShell is for the initial chunk load, not this. */}
      <BotAvatarBoundary>
        <Suspense fallback={null}>
          <BotAvatar
            quality={quality}
            flickerMultiplierRef={flickerMultiplierRef}
            scaresEnabled={scaresEnabled}
            roomLightOn={roomLightOn}
            lastBotMove={lastBotMove}
            isBlunder={isBlunder}
          />
        </Suspense>
      </BotAvatarBoundary>

      {/* Light switch, mounted on the right-hand wall near spawn */}
      <LightSwitch on={roomLightOn} />
    </group>
  )
}

// A small plate + toggle, glowing faintly so it's findable in the dark.
// Click detection lives in RealismInteraction (raycast against the wall
// plane + these same bounds) — this component is purely visual.
function LightSwitch({ on }) {
  return (
    <group position={[LIGHT_SWITCH_X, LIGHT_SWITCH_Y, LIGHT_SWITCH_Z]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh position={[-0.008, 0, 0]}>
        <boxGeometry args={[0.016, 0.1, 0.07]} />
        <meshStandardMaterial color="#e8e4da" roughness={0.6} />
      </mesh>
      <mesh position={[-0.017, on ? 0.022 : -0.022, 0]}>
        <boxGeometry args={[0.012, 0.035, 0.018]} />
        <meshStandardMaterial
          color={on ? '#dff6ff' : '#2a2a28'}
          emissive={on ? '#9fd8ff' : '#2fae6b'}
          emissiveIntensity={on ? 0.6 : 0.5}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

// `facing` is the direction a seated person would look (0 = toward +z); the
// backrest is always placed on the opposite side automatically.
function Chair({ position, facing, metalTex, castShadows }) {
  return (
    <group position={position} rotation={[0, facing, 0]}>
      <mesh position={[0, 0.45, 0]} castShadow={castShadows}>
        <boxGeometry args={[0.45, 0.05, 0.45]} />
        <meshStandardMaterial map={metalTex.map} normalMap={metalTex.normalMap} roughnessMap={metalTex.roughnessMap} />
      </mesh>
      <mesh position={[0, 0.78, -0.2]} castShadow={castShadows}>
        <boxGeometry args={[0.45, 0.6, 0.05]} />
        <meshStandardMaterial map={metalTex.map} normalMap={metalTex.normalMap} roughnessMap={metalTex.roughnessMap} />
      </mesh>
      {[
        [-0.18, -0.18],
        [0.18, -0.18],
        [-0.18, 0.18],
        [0.18, 0.18],
      ].map(([x, z]) => (
        <mesh key={`chair-${x}-${z}`} position={[x, 0.22, z]}>
          <cylinderGeometry args={[0.02, 0.02, 0.44, 8]} />
          <meshStandardMaterial map={metalTex.map} normalMap={metalTex.normalMap} metalness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function makeAoDecal() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const grd = ctx.createRadialGradient(128, 128, 20, 128, 128, 128)
  grd.addColorStop(0, 'rgba(0,0,0,0.55)')
  grd.addColorStop(0.6, 'rgba(0,0,0,0.25)')
  grd.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = grd
  ctx.fillRect(0, 0, 256, 256)
  return new CanvasTexture(canvas)
}
