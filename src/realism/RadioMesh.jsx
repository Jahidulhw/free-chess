import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { rusticWoodTextures } from './textures'
import { RADIO_POSITION, RADIO_CRATE_HEIGHT } from './sceneConstants'

// An old tabletop valve radio on a wooden crate. Built facing +Z, then
// turned to face into the room from the left wall. The dial glows amber
// and the needle drifts while music is playing.

const CABINET_W = 0.44
const CABINET_H = 0.28
const CABINET_D = 0.2
const DIAL_ON = '#ffb347'

export function RadioMesh({ isPlaying, castShadows }) {
  const crateTex = useMemo(() => rusticWoodTextures({ width: 512, height: 128, seed: 401 }), [])
  const cabinetTex = useMemo(() => rusticWoodTextures({ width: 512, height: 256, seed: 433 }), [])
  useEffect(
    () => () => {
      for (const t of [crateTex, cabinetTex]) {
        t.map.dispose()
        t.bumpMap.dispose()
      }
    },
    [crateTex, cabinetTex],
  )
  const dialMat = useRef(null)
  const needle = useRef(null)
  const glow = useRef(null)
  const level = useRef(isPlaying ? 1 : 0)

  useFrame((state, dt) => {
    level.current += ((isPlaying ? 1 : 0) - level.current) * Math.min(1, dt * 3)
    const l = level.current
    const t = state.clock.elapsedTime
    if (dialMat.current) dialMat.current.emissiveIntensity = 0.15 + l * (1.6 + Math.sin(t * 9) * 0.08)
    if (glow.current) glow.current.intensity = l * 0.6
    if (needle.current) needle.current.position.x = -0.1 + l * (0.1 + Math.sin(t * 0.3) * 0.05)
  })

  const crate = (
    <meshStandardMaterial map={crateTex.map} bumpMap={crateTex.bumpMap} bumpScale={0.004} roughness={0.9} color="#a89080" />
  )
  const cabinet = (
    <meshStandardMaterial map={cabinetTex.map} bumpMap={cabinetTex.bumpMap} bumpScale={0.003} roughness={0.55} color="#c49a78" />
  )
  const top = RADIO_CRATE_HEIGHT

  return (
    <group position={RADIO_POSITION} rotation={[0, Math.PI / 2, 0]}>
      {/* Crate: slatted sides over a dark core */}
      <mesh position={[0, top / 2, 0]} castShadow={castShadows} receiveShadow={castShadows}>
        <boxGeometry args={[0.5, top - 0.02, 0.4]} />
        <meshStandardMaterial color="#120c08" roughness={1} />
      </mesh>
      {[0.07, 0.2, 0.33, 0.45].map((y) => (
        <mesh key={y} position={[0, y, 0]} castShadow={castShadows}>
          <boxGeometry args={[0.52, 0.09, 0.42]} />
          {crate}
        </mesh>
      ))}
      <mesh position={[0, top - 0.01, 0]} receiveShadow={castShadows}>
        <boxGeometry args={[0.52, 0.02, 0.42]} />
        {crate}
      </mesh>

      {/* Radio cabinet */}
      <group position={[0, top + CABINET_H / 2, 0.02]}>
        <mesh castShadow={castShadows} receiveShadow={castShadows}>
          <boxGeometry args={[CABINET_W, CABINET_H, CABINET_D]} />
          {cabinet}
        </mesh>
        {/* Rounded top */}
        <mesh position={[0, CABINET_H / 2, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.35, 1, 1]} castShadow={castShadows}>
          <cylinderGeometry args={[CABINET_D / 2, CABINET_D / 2, CABINET_W, 20, 1, false, 0, Math.PI]} />
          {cabinet}
        </mesh>
        {/* Speaker cloth with wooden slats */}
        <mesh position={[-0.08, -0.01, CABINET_D / 2 + 0.001]}>
          <planeGeometry args={[0.22, 0.2]} />
          <meshStandardMaterial color="#3b2a1c" roughness={1} />
        </mesh>
        {[-0.15, -0.11, -0.07, -0.03, -0.0].map((x) => (
          <mesh key={x} position={[x + 0.01, -0.01, CABINET_D / 2 + 0.006]}>
            <boxGeometry args={[0.012, 0.2, 0.01]} />
            {cabinet}
          </mesh>
        ))}
        {/* Dial window */}
        <mesh position={[0.11, 0.05, CABINET_D / 2 + 0.002]}>
          <planeGeometry args={[0.16, 0.08]} />
          <meshStandardMaterial ref={dialMat} color="#d9c49a" emissive={DIAL_ON} emissiveIntensity={0.15} toneMapped={false} />
        </mesh>
        {/* Dial frame */}
        <mesh position={[0.11, 0.05, CABINET_D / 2 + 0.001]}>
          <planeGeometry args={[0.175, 0.095]} />
          <meshStandardMaterial color="#8a7550" metalness={0.6} roughness={0.4} />
        </mesh>
        <group position={[0.11, 0.05, CABINET_D / 2 + 0.004]}>
          <mesh ref={needle}>
            <boxGeometry args={[0.004, 0.07, 0.002]} />
            <meshStandardMaterial color="#6b1010" />
          </mesh>
        </group>
        {/* Knobs */}
        {[0.06, 0.16].map((x) => (
          <mesh key={x} position={[x, -0.07, CABINET_D / 2 + 0.012]} rotation={[Math.PI / 2, 0, 0]} castShadow={castShadows}>
            <cylinderGeometry args={[0.022, 0.025, 0.025, 16]} />
            <meshStandardMaterial color="#2a1a10" roughness={0.4} />
          </mesh>
        ))}
        {/* Antenna */}
        <mesh position={[0.17, CABINET_H / 2 + 0.16, -0.05]} rotation={[0, 0, -0.35]}>
          <cylinderGeometry args={[0.003, 0.004, 0.34, 6]} />
          <meshStandardMaterial color="#9a9a9a" metalness={0.9} roughness={0.3} />
        </mesh>
        <pointLight ref={glow} position={[0.11, 0.05, CABINET_D / 2 + 0.08]} color={DIAL_ON} intensity={0} distance={1.2} decay={2} />
      </group>
    </group>
  )
}
