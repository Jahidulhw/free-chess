import { Canvas } from '@react-three/fiber'
import { RealismRoom } from './RealismRoom'
import { RealismBoardMesh } from './RealismBoardMesh'
import { RealismCameraRig } from './RealismCameraRig'

export function RealismScene({
  fen,
  checkedKingSquare,
  canMove,
  boardOrientation,
  quality,
  flicker,
  theme,
  selection,
  onFlickerSound,
}) {
  const shadowsOn = quality !== 'low'
  const dpr = quality === 'low' ? 1 : quality === 'high' ? Math.min(2, window.devicePixelRatio) : 1.3

  return (
    <Canvas
      shadows={shadowsOn}
      dpr={dpr}
      gl={{ antialias: quality === 'high' }}
      camera={{ fov: 55, position: [0, 1.15, 1.25], near: 0.05, far: 20 }}
    >
      <color attach="background" args={['#050505']} />
      <fog attach="fog" args={['#030303', 1.8, 5.5]} />
      <ambientLight intensity={0.06} />
      <RealismCameraRig />
      <RealismRoom quality={quality} flicker={flicker} onFlickerSound={onFlickerSound} />
      <group position={[0, 0.785, -0.4]}>
        <RealismBoardMesh
          fen={fen}
          checkedKingSquare={checkedKingSquare}
          canMove={canMove}
          boardOrientation={boardOrientation}
          quality={quality}
          theme={theme}
          selection={selection}
        />
      </group>
    </Canvas>
  )
}
