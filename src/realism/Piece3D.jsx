import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import { woodTexture } from './textures'

const textureCache = {}
function pieceTexture(dark) {
  const key = dark ? 'dark' : 'light'
  if (!textureCache[key]) textureCache[key] = woodTexture(256, dark)
  return textureCache[key]
}

function PieceShape({ type, color, quality }) {
  const map = useMemo(() => pieceTexture(color === 'b'), [color])
  const castShadow = quality !== 'low'
  const material = (
    <meshPhysicalMaterial
      map={map}
      roughness={0.32}
      metalness={0.04}
      clearcoat={quality === 'high' ? 0.7 : 0.4}
      clearcoatRoughness={0.3}
    />
  )
  const baseHeight = 0.018

  const bodies = {
    p: (
      <>
        <mesh position={[0, baseHeight + 0.015, 0]} castShadow={castShadow}>
          <cylinderGeometry args={[0.028, 0.034, 0.03, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.045, 0]} castShadow={castShadow}>
          <sphereGeometry args={[0.022, 14, 12]} />
          {material}
        </mesh>
      </>
    ),
    r: (
      <>
        <mesh position={[0, baseHeight + 0.02, 0]} castShadow={castShadow}>
          <cylinderGeometry args={[0.032, 0.038, 0.04, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.05, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.052, 0.02, 0.052]} />
          {material}
        </mesh>
      </>
    ),
    n: (
      <>
        <mesh position={[0, baseHeight + 0.02, 0]} castShadow={castShadow}>
          <cylinderGeometry args={[0.03, 0.036, 0.04, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.055, 0.005]} rotation={[0.3, 0, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.03, 0.05, 0.022]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.075, -0.012]} rotation={[-0.4, 0, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.026, 0.028, 0.02]} />
          {material}
        </mesh>
      </>
    ),
    b: (
      <>
        <mesh position={[0, baseHeight + 0.02, 0]} castShadow={castShadow}>
          <cylinderGeometry args={[0.028, 0.034, 0.04, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.07, 0]} castShadow={castShadow}>
          <coneGeometry args={[0.026, 0.07, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.11, 0]} castShadow={castShadow}>
          <sphereGeometry args={[0.012, 10, 8]} />
          {material}
        </mesh>
      </>
    ),
    q: (
      <>
        <mesh position={[0, baseHeight + 0.025, 0]} castShadow={castShadow}>
          <cylinderGeometry args={[0.03, 0.038, 0.05, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.09, 0]} castShadow={castShadow}>
          <coneGeometry args={[0.03, 0.09, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.14, 0]} castShadow={castShadow}>
          <sphereGeometry args={[0.016, 10, 8]} />
          {material}
        </mesh>
      </>
    ),
    k: (
      <>
        <mesh position={[0, baseHeight + 0.025, 0]} castShadow={castShadow}>
          <cylinderGeometry args={[0.03, 0.038, 0.05, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.1, 0]} castShadow={castShadow}>
          <coneGeometry args={[0.03, 0.1, 16]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.16, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.03, 0.012, 0.012]} />
          {material}
        </mesh>
        <mesh position={[0, baseHeight + 0.164, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.012, 0.03, 0.012]} />
          {material}
        </mesh>
      </>
    ),
  }

  return (
    <>
      <mesh position={[0, baseHeight / 2, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.04, 0.044, baseHeight, 16]} />
        {material}
      </mesh>
      {bodies[type]}
    </>
  )
}

export function Piece3D({ id, type, color, position, animate, quality, selected }) {
  const groupRef = useRef(null)
  const targetRef = useRef(new Vector3(...position))
  const startRef = useRef(new Vector3(...position))
  const totalDistRef = useRef(0)
  const initializedRef = useRef(false)

  useEffect(() => {
    const newTarget = new Vector3(...position)
    if (initializedRef.current && animate && groupRef.current) {
      startRef.current.copy(groupRef.current.position)
      totalDistRef.current = startRef.current.distanceTo(newTarget)
    } else {
      totalDistRef.current = 0
    }
    targetRef.current.copy(newTarget)
    if (!initializedRef.current && groupRef.current) {
      groupRef.current.position.copy(newTarget)
      initializedRef.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- position array identity changes every render; compare by value via join
  }, [position.join(','), animate])

  useFrame((_, delta) => {
    const g = groupRef.current
    if (!g) return
    const dist = g.position.distanceTo(targetRef.current)
    if (dist < 0.0008) {
      g.position.copy(targetRef.current)
      return
    }
    g.position.lerp(targetRef.current, Math.min(1, delta * 9))
    if (totalDistRef.current > 0.01) {
      const remaining = g.position.distanceTo(targetRef.current)
      const progress = Math.min(1, Math.max(0, 1 - remaining / totalDistRef.current))
      g.position.y = targetRef.current.y + Math.sin(progress * Math.PI) * 0.035
    }
  })

  return (
    <group ref={groupRef} userData={{ pieceId: id }}>
      {selected && (
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.04, 0.05, 20]} />
          <meshBasicMaterial color="#ffd700" transparent opacity={0.8} toneMapped={false} />
        </mesh>
      )}
      <PieceShape type={type} color={color} quality={quality} />
    </group>
  )
}
