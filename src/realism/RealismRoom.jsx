import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, DoubleSide } from 'three'
import { concreteTexture, concreteFloorTexture, metalTexture, woodTexture, noiseBumpTexture } from './textures'
import { ROOM_WIDTH, ROOM_DEPTH, ROOM_HEIGHT, TABLE_CENTER_X, TABLE_CENTER_Z, TABLE_SIZE } from './sceneConstants'

const LIGHT_BASE_INTENSITY = 7

function textureSizeFor(quality) {
  if (quality === 'low') return 256
  if (quality === 'high') return 1024
  return 512
}

export function RealismRoom({ quality, flicker, onFlickerSound }) {
  const texSize = textureSizeFor(quality)
  const wallTex = useMemo(() => concreteTexture(texSize, 1), [texSize])
  const floorTex = useMemo(() => concreteFloorTexture(texSize, 2), [texSize])
  const metalTex = useMemo(() => metalTexture(Math.min(texSize, 512), 3), [texSize])
  const woodLight = useMemo(() => woodTexture(Math.min(texSize, 512), false), [texSize])
  const bumpTex = useMemo(() => noiseBumpTexture(256, 7, 3), [])
  const woodBump = useMemo(() => noiseBumpTexture(256, 8, 1), [])
  const aoDecal = useMemo(() => makeAoDecal(), [])

  const lightRef = useRef(null)
  const flickeringRef = useRef(false)
  const nextFlickerAt = useRef(2 + Math.random() * 4)
  const castShadows = quality !== 'low'
  const highQuality = quality === 'high'
  const shadowMapSize = quality === 'high' ? 1024 : 512

  useFrame((state) => {
    if (!lightRef.current) return
    if (!flicker) {
      lightRef.current.intensity = LIGHT_BASE_INTENSITY
      return
    }
    const t = state.clock.elapsedTime
    if (!flickeringRef.current && t > nextFlickerAt.current) {
      flickeringRef.current = true
      nextFlickerAt.current = t + 4 + Math.random() * 7
      onFlickerSound?.()
      runFlickerSequence()
    }
  })

  function runFlickerSequence() {
    const steps = [0.15, LIGHT_BASE_INTENSITY, 0.4, LIGHT_BASE_INTENSITY, 0.1, LIGHT_BASE_INTENSITY]
    let i = 0
    const tick = () => {
      if (!lightRef.current) return
      if (i >= steps.length) {
        flickeringRef.current = false
        return
      }
      lightRef.current.intensity = steps[i]
      i += 1
      setTimeout(tick, 55 + Math.random() * 70)
    }
    tick()
  }

  const halfW = ROOM_WIDTH / 2
  const halfD = ROOM_DEPTH / 2

  return (
    <group>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={castShadows} position={[0, 0, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
        <meshPhysicalMaterial
          map={floorTex}
          bumpMap={bumpTex}
          bumpScale={0.012}
          roughness={0.92}
          metalness={0.04}
          clearcoat={0.05}
        />
      </mesh>

      {/* Fake ambient-occlusion pool under the table */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[TABLE_CENTER_X, 0.001, TABLE_CENTER_Z]}>
        <circleGeometry args={[1.25, 32]} />
        <meshBasicMaterial map={aoDecal} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, ROOM_HEIGHT, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
        <meshStandardMaterial map={wallTex} roughness={1} />
      </mesh>

      {/* Back wall */}
      <mesh position={[0, ROOM_HEIGHT / 2, -halfD]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_HEIGHT]} />
        <meshStandardMaterial map={wallTex} bumpMap={bumpTex} bumpScale={0.01} roughness={0.98} />
      </mesh>

      {/* Front wall (behind the entry point, keeps the room enclosed) */}
      <mesh position={[0, ROOM_HEIGHT / 2, halfD]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_HEIGHT]} />
        <meshStandardMaterial map={wallTex} roughness={0.98} side={DoubleSide} />
      </mesh>

      {/* Side walls */}
      <mesh position={[-halfW, ROOM_HEIGHT / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_DEPTH, ROOM_HEIGHT]} />
        <meshStandardMaterial map={wallTex} bumpMap={bumpTex} bumpScale={0.01} roughness={0.98} />
      </mesh>
      <mesh position={[halfW, ROOM_HEIGHT / 2, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_DEPTH, ROOM_HEIGHT]} />
        <meshStandardMaterial map={wallTex} bumpMap={bumpTex} bumpScale={0.01} roughness={0.98} />
      </mesh>

      {/* Ceiling pipe running along one wall */}
      <mesh position={[-halfW + 0.3, ROOM_HEIGHT - 0.15, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow={castShadows}>
        <cylinderGeometry args={[0.05, 0.05, ROOM_DEPTH - 0.4, 16]} />
        <meshStandardMaterial map={metalTex} roughness={0.5} metalness={0.75} />
      </mesh>
      {/* Pipe brackets */}
      {[-2, 0, 2].map((z) => (
        <mesh key={`bracket-${z}`} position={[-halfW + 0.3, ROOM_HEIGHT - 0.22, z]}>
          <boxGeometry args={[0.1, 0.03, 0.08]} />
          <meshStandardMaterial map={metalTex} roughness={0.6} metalness={0.6} />
        </mesh>
      ))}

      {/* Hanging cord to the fixture */}
      <mesh position={[0, ROOM_HEIGHT - 0.3, -halfD + 0.6]}>
        <cylinderGeometry args={[0.01, 0.01, 0.5, 8]} />
        <meshStandardMaterial color="#1a1a1a" roughness={0.8} />
      </mesh>

      {/* Fluorescent tube fixture */}
      <group position={[0, ROOM_HEIGHT - 0.55, -halfD + 0.6]}>
        <mesh castShadow={castShadows}>
          <boxGeometry args={[1.4, 0.08, 0.18]} />
          <meshStandardMaterial map={metalTex} roughness={0.45} metalness={0.65} />
        </mesh>
        <mesh position={[0, -0.05, 0]}>
          <boxGeometry args={[1.2, 0.04, 0.1]} />
          <meshStandardMaterial color="#eaf6ff" emissive="#bfe9ff" emissiveIntensity={1.4} toneMapped={false} />
        </mesh>
        <pointLight
          ref={lightRef}
          position={[0, -0.2, 0.3]}
          intensity={LIGHT_BASE_INTENSITY}
          distance={7}
          decay={2}
          color="#dff2ff"
          castShadow={castShadows}
          shadow-mapSize-width={shadowMapSize}
          shadow-mapSize-height={shadowMapSize}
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
        {/* Darker trim lip around the top edge */}
        <mesh position={[0, 0.775, 0]} castShadow={castShadows}>
          <boxGeometry args={[TABLE_SIZE + 0.03, 0.01, TABLE_SIZE + 0.03]} />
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
            <meshStandardMaterial map={metalTex} roughness={0.55} metalness={0.55} />
          </mesh>
        ))}
        {/* Cross braces between legs for a sturdier look */}
        <mesh position={[0, 0.08, -0.65]} rotation={[0, 0, Math.PI / 2]} castShadow={castShadows}>
          <cylinderGeometry args={[0.018, 0.018, 1.3, 8]} />
          <meshStandardMaterial map={metalTex} roughness={0.55} metalness={0.55} />
        </mesh>
        <mesh position={[0, 0.08, 0.65]} rotation={[0, 0, Math.PI / 2]} castShadow={castShadows}>
          <cylinderGeometry args={[0.018, 0.018, 1.3, 8]} />
          <meshStandardMaterial map={metalTex} roughness={0.55} metalness={0.55} />
        </mesh>
      </group>

      {/* Two empty chairs, one on each side of the table */}
      <Chair position={[0, 0, -2.4]} facing={0} metalTex={metalTex} castShadows={castShadows} />
      <Chair position={[0, 0, 1.55]} facing={Math.PI} metalTex={metalTex} castShadows={castShadows} />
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
        <meshStandardMaterial map={metalTex} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.78, -0.2]} castShadow={castShadows}>
        <boxGeometry args={[0.45, 0.6, 0.05]} />
        <meshStandardMaterial map={metalTex} roughness={0.7} />
      </mesh>
      {[
        [-0.18, -0.18],
        [0.18, -0.18],
        [-0.18, 0.18],
        [0.18, 0.18],
      ].map(([x, z]) => (
        <mesh key={`chair-${x}-${z}`} position={[x, 0.22, z]}>
          <cylinderGeometry args={[0.02, 0.02, 0.44, 8]} />
          <meshStandardMaterial map={metalTex} roughness={0.6} metalness={0.5} />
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
