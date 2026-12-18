import { useCallback, useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import { ACESFilmicToneMapping } from 'three'
import { RealismRoom } from './RealismRoom'
import { RealismBoardMesh } from './RealismBoardMesh'
import { RealismWalkController } from './RealismWalkController'
import { RealismInteraction } from './RealismInteraction'
import { parseFenBoard } from './boardGeometry'
import { BOARD_GROUP_POSITION, WALK_SPAWN_POSITION, WALK_SPAWN_PITCH } from './sceneConstants'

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
  onLockChange,
  lockRequestRef,
}) {
  const shadowsOn = quality !== 'low'
  const highQuality = quality === 'high'
  const dpr = quality === 'low' ? 1 : quality === 'high' ? Math.min(2, window.devicePixelRatio) : 1.3

  const board = useMemo(() => parseFenBoard(fen), [fen])
  const { handleSquareClick } = selection
  const handleBoardSquareClick = useCallback(
    (square) => handleSquareClick(square, board[square] ?? null, canMove),
    [board, canMove, handleSquareClick],
  )

  return (
    <Canvas
      className="realism-canvas-wrapper"
      shadows={shadowsOn}
      dpr={dpr}
      gl={{ antialias: quality === 'high', toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
      camera={{
        fov: 62,
        near: 0.05,
        far: 20,
        position: WALK_SPAWN_POSITION,
        rotation: [WALK_SPAWN_PITCH, 0, 0],
      }}
    >
      <color attach="background" args={['#050505']} />
      <fog attach="fog" args={['#030303', 2, 6.5]} />
      <ambientLight intensity={0.07} />
      <RealismWalkController onLockChange={onLockChange} lockRequestRef={lockRequestRef} />
      <RealismInteraction boardOrientation={boardOrientation} canMove={canMove} onSquareClick={handleBoardSquareClick} />
      <RealismRoom quality={quality} flicker={flicker} onFlickerSound={onFlickerSound} />
      <group position={BOARD_GROUP_POSITION}>
        <RealismBoardMesh
          fen={fen}
          checkedKingSquare={checkedKingSquare}
          boardOrientation={boardOrientation}
          quality={quality}
          theme={theme}
          selection={selection}
        />
      </group>
      {quality !== 'low' && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={highQuality ? 0.55 : 0.3} luminanceThreshold={0.4} luminanceSmoothing={0.3} mipmapBlur />
          <Vignette eskil={false} offset={0.2} darkness={0.9} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
