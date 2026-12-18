import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide } from 'three'
import { concreteTexture, concreteFloorTexture, metalTexture, woodTexture } from './textures'

export const ROOM_WIDTH = 5.5
export const ROOM_DEPTH = 6.5
export const ROOM_HEIGHT = 3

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

  const lightRef = useRef(null)
  const flickeringRef = useRef(false)
  const nextFlickerAt = useRef(2 + Math.random() * 4)
  const castShadows = quality !== 'low'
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
        <meshStandardMaterial map={floorTex} roughness={0.95} metalness={0.05} />
      </mesh>

      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, ROOM_HEIGHT, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_DEPTH]} />
        <meshStandardMaterial map={wallTex} roughness={1} />
      </mesh>

      {/* Back wall */}
      <mesh position={[0, ROOM_HEIGHT / 2, -halfD]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_HEIGHT]} />
        <meshStandardMaterial map={wallTex} roughness={0.98} />
      </mesh>

      {/* Front wall (behind camera, keeps the room enclosed) */}
      <mesh position={[0, ROOM_HEIGHT / 2, halfD]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_HEIGHT]} />
        <meshStandardMaterial map={wallTex} roughness={0.98} side={DoubleSide} />
      </mesh>

      {/* Side walls */}
      <mesh position={[-halfW, ROOM_HEIGHT / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_DEPTH, ROOM_HEIGHT]} />
        <meshStandardMaterial map={wallTex} roughness={0.98} />
      </mesh>
      <mesh position={[halfW, ROOM_HEIGHT / 2, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow={castShadows}>
        <planeGeometry args={[ROOM_DEPTH, ROOM_HEIGHT]} />
        <meshStandardMaterial map={wallTex} roughness={0.98} />
      </mesh>

      {/* Ceiling pipe running along one wall */}
      <mesh position={[-halfW + 0.3, ROOM_HEIGHT - 0.15, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow={castShadows}>
        <cylinderGeometry args={[0.05, 0.05, ROOM_DEPTH - 0.4, 12]} />
        <meshStandardMaterial map={metalTex} roughness={0.6} metalness={0.7} />
      </mesh>

      {/* Hanging cord to the fixture */}
      <mesh position={[0, ROOM_HEIGHT - 0.3, -halfD + 0.6]}>
        <cylinderGeometry args={[0.01, 0.01, 0.5, 6]} />
        <meshStandardMaterial color="#1a1a1a" roughness={0.8} />
      </mesh>

      {/* Fluorescent tube fixture */}
      <group position={[0, ROOM_HEIGHT - 0.55, -halfD + 0.6]}>
        <mesh castShadow={castShadows}>
          <boxGeometry args={[1.4, 0.08, 0.18]} />
          <meshStandardMaterial map={metalTex} roughness={0.5} metalness={0.6} />
        </mesh>
        <mesh position={[0, -0.05, 0]}>
          <boxGeometry args={[1.2, 0.04, 0.1]} />
          <meshStandardMaterial color="#eaf6ff" emissive="#bfe9ff" emissiveIntensity={1.4} toneMapped={false} />
        </mesh>
        <pointLight
          ref={lightRef}
          position={[0, -0.2, 0.3]}
          intensity={LIGHT_BASE_INTENSITY}
          distance={6}
          decay={2}
          color="#dff2ff"
          castShadow={castShadows}
          shadow-mapSize-width={shadowMapSize}
          shadow-mapSize-height={shadowMapSize}
        />
      </group>

      {/* Table */}
      <group position={[0, 0, -0.4]}>
        <mesh position={[0, 0.75, 0]} castShadow={castShadows} receiveShadow={castShadows}>
          <boxGeometry args={[1.5, 0.06, 1.5]} />
          <meshStandardMaterial map={woodLight} roughness={0.7} metalness={0.05} />
        </mesh>
        {[
          [-0.65, -0.65],
          [0.65, -0.65],
          [-0.65, 0.65],
          [0.65, 0.65],
        ].map(([x, z]) => (
          <mesh key={`${x}-${z}`} position={[x, 0.37, z]} castShadow={castShadows}>
            <cylinderGeometry args={[0.04, 0.04, 0.74, 8]} />
            <meshStandardMaterial map={metalTex} roughness={0.6} metalness={0.5} />
          </mesh>
        ))}
      </group>

      {/* Empty chair across the table */}
      <group position={[0, 0, -2.4]} rotation={[0, Math.PI, 0]}>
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
            <cylinderGeometry args={[0.02, 0.02, 0.44, 6]} />
            <meshStandardMaterial map={metalTex} roughness={0.6} metalness={0.5} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
