import { Suspense, use, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, DoubleSide } from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { rusticWoodTextures } from './textures'
import { loadPbrSet, loadWetRoughnessMap, loadLeakDecal, clearPbrTextures } from './pbrTextures'
import { BotAvatar } from './BotAvatar'
import { BotAvatarBoundary } from './BotAvatarBoundary'
import { CharacterAvatar } from '../online/CharacterAvatar'
import { RadioMesh } from './RadioMesh'
import { AssetContext } from './sceneAssets'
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
const CEILING_BASE_INTENSITY = 30
const HEMI_BASE_INTENSITY = 4

const FIXTURE_X = 0
const FIXTURE_Y = ROOM_HEIGHT - 0.4
const FIXTURE_Z = -ROOM_DEPTH / 2 + 0.08

export function RealismRoom({
  showCharacters,
  quality,
  flicker,
  flickerMultiplierRef,
  roomLightOn,
  onLightSwitchSound,
  scaresEnabled,
  lastBotMove,
  isBlunder,
  remotePlayer,
  radioPlaying,
}) {
  const { diagnostics } = use(AssetContext)
  const wallTex = useMemo(() => loadPbrSet(diagnostics, 'wall', quality, [2.6, 1.5]), [diagnostics, quality])
  const sideWallTex = useMemo(() => loadPbrSet(diagnostics, 'wall', quality, [2.9, 1.5]), [diagnostics, quality])
  const ceilingTex = useMemo(() => loadPbrSet(diagnostics, 'wall', quality, [2.3, 2.6]), [diagnostics, quality])
  const floorTex = useMemo(() => loadPbrSet(diagnostics, 'floor', quality, [2.3, 2.6]), [diagnostics, quality])
  const floorWetRough = useMemo(() => quality === 'low' ? null : loadWetRoughnessMap(diagnostics, 'floor', quality, [2.3, 2.6]), [diagnostics, quality])
  const metalPipeTex = useMemo(() => loadPbrSet(diagnostics, 'metal', quality, [1, 8]), [diagnostics, quality])
  const metalSmallTex = useMemo(() => loadPbrSet(diagnostics, 'metal', quality, [1, 1]), [diagnostics, quality])
  const leakDecal = useMemo(() => loadLeakDecal(diagnostics), [diagnostics])
  const aoDecal = useMemo(() => makeAoDecal(), [])
  useEffect(() => () => {
    for (const set of [wallTex, sideWallTex, ceilingTex, floorTex, metalPipeTex, metalSmallTex]) {
      for (const texture of Object.values(set)) texture.dispose()
    }
    floorWetRough?.dispose()
  }, [wallTex, sideWallTex, ceilingTex, floorTex, metalPipeTex, metalSmallTex, floorWetRough])
  useEffect(() => () => {
    aoDecal.dispose()
    clearPbrTextures()
  }, [aoDecal])

  const areaLightRef = useRef(null)
  const fillLightRef = useRef(null)
  const tubeMatRef = useRef(null)
  const castShadows = quality !== 'low'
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

      {/* Table: old scorched plank top on a square wooden frame */}
      <RusticTable quality={quality} castShadows={castShadows} />

      {/* The player's chair (near, spawn side) and the bot's chair (far side) */}
      <Chair position={CHAIR_FAR_POSITION} facing={CHAIR_FAR_FACING} seed={71} quality={quality} castShadows={castShadows} />
      <Chair position={CHAIR_NEAR_POSITION} facing={CHAIR_NEAR_FACING} seed={53} quality={quality} castShadows={castShadows} />
      {/* A local error boundary + Suspense so a bad model/material or a
          mid-game GLB swap (e.g. on a quality change) only hides the bot
          itself, never the whole scene — the outer Suspense in
          RealismGameShell is for the initial chunk load, not this. */}
      {showCharacters && (remotePlayer ? (
        <CharacterAvatar
          poseRef={remotePlayer.poseRef}
          characterId={remotePlayer.characterId}
          name={remotePlayer.name}
          castShadows={castShadows}
        />
      ) : (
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
      ))}

      <Suspense fallback={null}>
        <RadioMesh isPlaying={radioPlaying} castShadows={castShadows} />
      </Suspense>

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

// Plank layout for the table top: 5 planks running away from the player,
// with thin dark gaps and a tiny height/tilt wobble so it reads as old wood.
const PLANK_COUNT = 5
const PLANK_GAP = 0.007
const TOP_SPAN = TABLE_SIZE + 0.03
const TOP_THICKNESS = 0.06
const TOP_SURFACE_Y = TABLE_TOP_Y + TABLE_RIM_HEIGHT // the board sits here
const LEG_INSET = 0.64
const LEG_SIZE = 0.095
const APRON_HEIGHT = 0.1

function RusticTable({ quality, castShadows }) {
  const texWidth = quality === 'low' ? 512 : 1024
  const planks = useMemo(() => {
    const w = (TOP_SPAN - PLANK_GAP * (PLANK_COUNT - 1)) / PLANK_COUNT
    return Array.from({ length: PLANK_COUNT }, (_, i) => {
      const tex = rusticWoodTextures({ width: texWidth, height: texWidth / 4, seed: 101 + i * 17 })
      // Planks dip a hair below the play surface, never above it
      const dip = [0, 0.0015, 0.0005, 0.002, 0.001][i]
      return {
        tex,
        x: -TOP_SPAN / 2 + w / 2 + i * (w + PLANK_GAP),
        w,
        dip,
        tilt: [0.004, -0.003, 0.002, -0.004, 0.003][i],
      }
    })
  }, [texWidth])
  const frameTex = useMemo(() => rusticWoodTextures({ width: 512, height: 128, seed: 211 }), [])

  useEffect(
    () => () => {
      frameTex.map.dispose()
      frameTex.bumpMap.dispose()
      planks.forEach((p) => {
        p.tex.map.dispose()
        p.tex.bumpMap.dispose()
      })
    },
    [planks, frameTex]
  )

  const frameMat = (
    <meshStandardMaterial map={frameTex.map} bumpMap={frameTex.bumpMap} bumpScale={0.004} roughness={0.85} color="#b8a090" />
  )
  const legTop = TOP_SURFACE_Y - TOP_THICKNESS
  const apronY = legTop - APRON_HEIGHT / 2

  return (
    <group position={[TABLE_CENTER_X, 0, TABLE_CENTER_Z]}>
      {/* Dark backing just under the planks so the gaps read as shadow, not see-through */}
      <mesh position={[0, legTop + 0.01, 0]}>
        <boxGeometry args={[TOP_SPAN - 0.04, 0.02, TOP_SPAN - 0.04]} />
        <meshStandardMaterial color="#0b0705" roughness={1} />
      </mesh>
      {/* Planks: built along x, then the group turns them to run along z */}
      <group rotation={[0, Math.PI / 2, 0]}>
        {planks.map((p, i) => (
          <mesh
            key={i}
            position={[0, TOP_SURFACE_Y - TOP_THICKNESS / 2 - p.dip - Math.abs(p.tilt) * p.w * 0.5, p.x]}
            rotation={[p.tilt, 0, 0]}
            castShadow={castShadows}
            receiveShadow={castShadows}
          >
            <boxGeometry args={[TOP_SPAN, TOP_THICKNESS, p.w]} />
            <meshStandardMaterial map={p.tex.map} bumpMap={p.tex.bumpMap} bumpScale={0.006} roughness={0.72} />
          </mesh>
        ))}
      </group>
      {/* Apron boards under the top */}
      {[
        [0, -LEG_INSET, 2 * LEG_INSET, 0.035],
        [0, LEG_INSET, 2 * LEG_INSET, 0.035],
      ].map(([x, z, len, thick]) => (
        <mesh key={`apron-z${z}`} position={[x, apronY, z]} castShadow={castShadows}>
          <boxGeometry args={[len, APRON_HEIGHT, thick]} />
          {frameMat}
        </mesh>
      ))}
      {[-LEG_INSET, LEG_INSET].map((x) => (
        <mesh key={`apron-x${x}`} position={[x, apronY, 0]} rotation={[0, Math.PI / 2, 0]} castShadow={castShadows}>
          <boxGeometry args={[2 * LEG_INSET, APRON_HEIGHT, 0.035]} />
          {frameMat}
        </mesh>
      ))}
      {/* Thick square legs */}
      {[
        [-LEG_INSET, -LEG_INSET],
        [LEG_INSET, -LEG_INSET],
        [-LEG_INSET, LEG_INSET],
        [LEG_INSET, LEG_INSET],
      ].map(([x, z]) => (
        <mesh key={`leg-${x}-${z}`} position={[x, legTop / 2, z]} castShadow={castShadows} receiveShadow={castShadows}>
          <boxGeometry args={[LEG_SIZE, legTop, LEG_SIZE]} />
          {frameMat}
        </mesh>
      ))}
      {/* Low side stretchers */}
      {[-LEG_INSET, LEG_INSET].map((x) => (
        <mesh key={`str-${x}`} position={[x, 0.14, 0]} rotation={[0, Math.PI / 2, 0]} castShadow={castShadows}>
          <boxGeometry args={[2 * LEG_INSET, 0.055, 0.045]} />
          {frameMat}
        </mesh>
      ))}
    </group>
  )
}

// Old wooden kitchen chair with chipped paint. `facing` is the direction a
// seated person would look (0 = toward +z); the backrest is always placed on
// the opposite side automatically.
const SEAT_W = 0.44
const SEAT_D = 0.42
const SEAT_T = 0.035
const SEAT_TOP = 0.475
const CHAIR_LEG = 0.036

function Chair({ position, facing, seed, quality, castShadows }) {
  const texWidth = quality === 'low' ? 256 : 512
  const tex = useMemo(() => rusticWoodTextures({ width: texWidth, height: texWidth / 2, seed, paint: true }), [texWidth, seed])
  const legTex = useMemo(
    () => rusticWoodTextures({ width: texWidth, height: texWidth / 4, seed: seed + 5, paint: true }),
    [texWidth, seed]
  )
  useEffect(
    () => () => {
      tex.map.dispose()
      tex.bumpMap.dispose()
      legTex.map.dispose()
      legTex.bumpMap.dispose()
    },
    [tex, legTex]
  )

  const mat = <meshStandardMaterial map={tex.map} bumpMap={tex.bumpMap} bumpScale={0.004} roughness={0.8} color="#d6c2ae" />
  const legMat = (
    <meshStandardMaterial map={legTex.map} bumpMap={legTex.bumpMap} bumpScale={0.004} roughness={0.8} color="#d6c2ae" />
  )
  const legX = SEAT_W / 2 - 0.035
  const frontZ = SEAT_D / 2 - 0.035
  const backZ = -SEAT_D / 2 + 0.035
  const seatUnder = SEAT_TOP - SEAT_T
  const backTop = 0.9
  const backLen = backTop
  const railY = seatUnder - 0.03

  return (
    <group position={position} rotation={[0, facing, 0]}>
      {/* Seat, slightly overhanging the frame */}
      <mesh position={[0, SEAT_TOP - SEAT_T / 2, 0.01]} castShadow={castShadows} receiveShadow={castShadows}>
        <boxGeometry args={[SEAT_W, SEAT_T, SEAT_D]} />
        {mat}
      </mesh>
      {/* Seat rails */}
      <mesh position={[0, railY, frontZ]} castShadow={castShadows}>
        <boxGeometry args={[2 * legX, 0.05, 0.022]} />
        {legMat}
      </mesh>
      <mesh position={[0, railY, backZ]} castShadow={castShadows}>
        <boxGeometry args={[2 * legX, 0.05, 0.022]} />
        {legMat}
      </mesh>
      {[-legX, legX].map((x) => (
        <mesh key={`rail-${x}`} position={[x, railY, 0]} rotation={[0, Math.PI / 2, 0]} castShadow={castShadows}>
          <boxGeometry args={[frontZ - backZ, 0.05, 0.022]} />
          {legMat}
        </mesh>
      ))}
      {/* Front legs: square, tapering toward the floor */}
      {[-legX, legX].map((x) => (
        <mesh key={`fl-${x}`} position={[x, seatUnder / 2, frontZ]} rotation={[0, Math.PI / 4, 0]} castShadow={castShadows}>
          <cylinderGeometry args={[CHAIR_LEG * 0.72, CHAIR_LEG * 0.55, seatUnder, 4]} />
          {legMat}
        </mesh>
      ))}
      {/* Back legs run up into the backrest posts, leaning back a little */}
      {[-legX, legX].map((x) => (
        <mesh
          key={`bl-${x}`}
          position={[x, backLen / 2, backZ - 0.015]}
          rotation={[-0.06, Math.PI / 4, 0]}
          castShadow={castShadows}
        >
          <cylinderGeometry args={[CHAIR_LEG * 0.62, CHAIR_LEG * 0.55, backLen, 4]} />
          {legMat}
        </mesh>
      ))}
      {/* Curved top rail of the backrest (three angled boards) */}
      <group position={[0, backTop - 0.06, backZ - 0.045]} rotation={[-0.06, 0, 0]}>
        <mesh castShadow={castShadows}>
          <boxGeometry args={[0.24, 0.11, 0.025]} />
          {mat}
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={`tr-${side}`}
            position={[side * 0.17, 0, 0.012]}
            rotation={[0, -side * 0.22, 0]}
            castShadow={castShadows}
          >
            <boxGeometry args={[0.12, 0.11, 0.025]} />
            {mat}
          </mesh>
        ))}
      </group>
      {/* Low stretchers between the legs */}
      {[-legX, legX].map((x) => (
        <mesh key={`st-${x}`} position={[x, 0.17, 0]} rotation={[0, Math.PI / 2, 0]} castShadow={castShadows}>
          <boxGeometry args={[frontZ - backZ, 0.022, 0.022]} />
          {legMat}
        </mesh>
      ))}
      <mesh position={[0, 0.12, frontZ - 0.01]} castShadow={castShadows}>
        <boxGeometry args={[2 * legX, 0.022, 0.022]} />
        {legMat}
      </mesh>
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
