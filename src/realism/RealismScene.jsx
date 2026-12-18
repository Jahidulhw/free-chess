import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, N8AO, Noise, HueSaturation, BrightnessContrast } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import { ACESFilmicToneMapping } from 'three'
import { RealismRoom } from './RealismRoom'
import { RealismBoardMesh } from './RealismBoardMesh'
import { RealismWalkController } from './RealismWalkController'
import { RealismInteraction } from './RealismInteraction'
import { parseFenBoard } from './boardGeometry'
import { BOARD_GROUP_POSITION, WALK_SPAWN_POSITION, WALK_SPAWN_PITCH } from './sceneConstants'

const BASE_EXPOSURE = 0.82
const LIT_EXPOSURE = 1.25

// Reactively lerps the renderer's exposure toward the room-light target —
// the Canvas `gl` prop is only applied once at mount, so this is the only
// way to change it smoothly after the fact.
function RealismExposureController({ roomLightOn }) {
  const gl = useThree((state) => state.gl)
  useEffect(() => {
    gl.toneMappingExposure = BASE_EXPOSURE
  }, [gl])
  useFrame((_, delta) => {
    const target = roomLightOn ? LIT_EXPOSURE : BASE_EXPOSURE
    gl.toneMappingExposure += (target - gl.toneMappingExposure) * Math.min(1, delta * 3)
  })
  return null
}

export function RealismScene({
  fen,
  turn,
  checkedKingSquare,
  canMove,
  boardOrientation,
  quality,
  flicker,
  theme,
  selection,
  roomLightOn,
  onToggleLight,
  onFlickerSound,
  onLightSwitchSound,
  onLockChange,
  lockRequestRef,
  mouseLook,
  onLockStateChange,
  onLockKeepsFailing,
  onHoverChange,
}) {
  const shadowsOn = quality !== 'low'
  const highQuality = quality === 'high'
  const dpr = quality === 'low' ? 1 : quality === 'high' ? Math.min(2, window.devicePixelRatio) : 1.3
  const dragStateRef = useRef({ dragging: false, didDrag: false })
  const [hoveredSquare, setHoveredSquare] = useState(null)

  const board = useMemo(() => parseFenBoard(fen), [fen])
  const { handleSquareClick, selectedSquare, legalMoves } = selection
  const handleBoardSquareClick = useCallback(
    (square) => handleSquareClick(square, board[square] ?? null, canMove),
    [board, canMove, handleSquareClick],
  )
  const handleHoverChange = useCallback(
    (status, square) => {
      setHoveredSquare(square)
      onHoverChange?.(status)
    },
    [onHoverChange],
  )

  return (
    <Canvas
      className="realism-canvas-wrapper"
      shadows={shadowsOn}
      dpr={dpr}
      gl={{ antialias: quality === 'high', toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.82 }}
      camera={{
        fov: 62,
        near: 0.05,
        far: 20,
        position: WALK_SPAWN_POSITION,
        rotation: [WALK_SPAWN_PITCH, 0, 0],
      }}
    >
      <color attach="background" args={['#020403']} />
      <fog attach="fog" args={['#01100f', 1.6, 6]} />
      <ambientLight intensity={0.04} color="#9fc2c6" />
      <RealismExposureController roomLightOn={roomLightOn} />
      <RealismWalkController
        onLockChange={onLockChange}
        lockRequestRef={lockRequestRef}
        mouseLook={mouseLook}
        dragStateRef={dragStateRef}
        onLockStateChange={onLockStateChange}
        onLockKeepsFailing={onLockKeepsFailing}
      />
      <RealismInteraction
        boardOrientation={boardOrientation}
        canMove={canMove}
        onSquareClick={handleBoardSquareClick}
        onToggleLight={onToggleLight}
        mouseLook={mouseLook}
        dragStateRef={dragStateRef}
        board={board}
        turn={turn}
        selectedSquare={selectedSquare}
        legalMoves={legalMoves}
        onHoverChange={handleHoverChange}
      />
      <RealismRoom
        quality={quality}
        flicker={flicker}
        onFlickerSound={onFlickerSound}
        roomLightOn={roomLightOn}
        onLightSwitchSound={onLightSwitchSound}
      />
      <group position={BOARD_GROUP_POSITION}>
        <RealismBoardMesh
          fen={fen}
          checkedKingSquare={checkedKingSquare}
          boardOrientation={boardOrientation}
          quality={quality}
          theme={theme}
          selection={selection}
          hoveredSquare={hoveredSquare}
        />
      </group>
      {quality !== 'low' && (
        <EffectComposer multisampling={0}>
          <N8AO
            aoRadius={highQuality ? 0.6 : 0.4}
            intensity={highQuality ? 3.5 : 2.2}
            distanceFalloff={1}
            halfRes={!highQuality}
            color="#000804"
          />
          <Bloom intensity={highQuality ? 0.6 : 0.35} luminanceThreshold={0.65} luminanceSmoothing={0.25} mipmapBlur />
          <HueSaturation hue={0} saturation={-0.3} />
          <BrightnessContrast brightness={-0.06} contrast={0.12} />
          <Noise opacity={highQuality ? 0.045 : 0.03} blendFunction={BlendFunction.OVERLAY} premultiply />
          <Vignette eskil={false} offset={0.15} darkness={0.95} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
