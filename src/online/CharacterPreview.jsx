import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { SceneCanvas } from '../realism/SceneCanvas'
import { CharacterAvatar } from './CharacterAvatar'

function Turntable({ children }) {
  const ref = useRef(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.6
  })
  return <group ref={ref}>{children}</group>
}

// Slowly turning 3D view of the picked character for the online lobby.
export function CharacterPreview({ characterId, canvasRef }) {
  return (
    <SceneCanvas canvasRef={canvasRef} className="online-preview" camera={{ fov: 32, position: [0, 1.25, 3.6] }} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)}>
      <color attach="background" args={['#0b0d0c']} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[2, 3, 2]} intensity={2.2} />
      <pointLight position={[-2, 1.5, -1]} intensity={4} color="#7fb8c4" />
      <Turntable>
        <CharacterAvatar characterId={characterId} />
      </Turntable>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.7, 32]} />
        <meshStandardMaterial color="#1c1f1d" />
      </mesh>
    </SceneCanvas>
  )
}
