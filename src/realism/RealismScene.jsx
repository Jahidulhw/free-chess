import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { SceneCanvas } from './SceneCanvas'
import { EffectComposer, Bloom, Vignette, N8AO, Noise, HueSaturation, BrightnessContrast } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import { ACESFilmicToneMapping, Euler } from 'three'
import { RealismRoom } from './RealismRoom'
import { FirstPersonItem } from '../online/HeldItems'
import { DizzyView } from '../online/DizzyView'
import { RealismBoardMesh } from './RealismBoardMesh'
import { RealismWalkController } from './RealismWalkController'
import { RealismSeatController } from './RealismSeatController'
import { RealismInteraction } from './RealismInteraction'
import { useFlickerMultiplier } from './useFlickerMultiplier'
import { parseFenBoard } from './boardGeometry'
import { BOARD_GROUP_POSITION, WALK_SPAWN_POSITION, WALK_SPAWN_PITCH, RADIO_POSITION } from './sceneConstants'

const BASE_EXPOSURE = 0.82
const LIT_EXPOSURE = 1.8

// Online mode: writes this player's camera pose (floor position, look yaw
// and pitch, seated or not) into a ref every frame, for sending to the
// other player.
const poseEuler = new Euler(0, 0, 0, 'YXZ')
function PoseReporter({ poseOutRef, seated }) {
  const camera = useThree((state) => state.camera)
  useEffect(() => () => { poseOutRef.current = null }, [poseOutRef])
  useFrame(() => {
    poseEuler.setFromQuaternion(camera.quaternion, 'YXZ')
    poseOutRef.current = {
      x: camera.position.x,
      z: camera.position.z,
      yaw: poseEuler.y,
      pitch: poseEuler.x,
      seated,
    }
  })
  return null
}

// Music volume by distance from the radio: full volume anywhere around the
// table (both chairs included), easing down to 60% at the far corners.
const RADIO_FULL_DISTANCE = 3.6
const RADIO_FAR_DISTANCE = 6
const RADIO_FAR_GAIN = 0.6
function RadioGainReporter({ onRadioGain }) {
  const camera = useThree((state) => state.camera)
  const last = useRef({ t: 0, gain: -1 })
  useFrame((state) => {
    const now = state.clock.elapsedTime
    if (now - last.current.t < 0.25) return
    last.current.t = now
    const d = Math.hypot(camera.position.x - RADIO_POSITION[0], camera.position.z - RADIO_POSITION[2])
    const k = Math.min(1, Math.max(0, (d - RADIO_FULL_DISTANCE) / (RADIO_FAR_DISTANCE - RADIO_FULL_DISTANCE)))
    const gain = 1 - k * (1 - RADIO_FAR_GAIN)
    if (Math.abs(gain - last.current.gain) > 0.02) {
      last.current.gain = gain
      onRadioGain(gain)
    }
  })
  return null
}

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

// Re-fits the renderer and camera to the container whenever full screen is
// entered or left. R3F's own resize observer can lock onto a stale size on
// the way out, because the canvas still carries the full-screen inline px
// size at that moment. This clears those inline sizes, waits for the layout
// to settle, then measures the container and resizes from that.
function RealismFullscreenResizer() {
  const gl = useThree((state) => state.gl)
  const setSize = useThree((state) => state.setSize)
  useEffect(() => {
    const canvas = gl.domElement
    let frame = 0
    function fit() {
      const container = canvas.parentElement
      if (!container) return
      const rect = container.getBoundingClientRect()
      const width = Math.round(rect.width)
      const height = Math.round(rect.height)
      if (width > 0 && height > 0) setSize(width, height, rect.top, rect.left)
    }
    function handleChange() {
      canvas.style.removeProperty('width')
      canvas.style.removeProperty('height')
      cancelAnimationFrame(frame)
      // Two frames: the first lets the full-screen class change apply, the
      // second measures the settled layout.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(fit)
      })
    }
    document.addEventListener('fullscreenchange', handleChange)
    document.addEventListener('webkitfullscreenchange', handleChange)
    window.addEventListener('resize', handleChange)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('fullscreenchange', handleChange)
      document.removeEventListener('webkitfullscreenchange', handleChange)
      window.removeEventListener('resize', handleChange)
    }
  }, [gl, setSize])
  return null
}

// Runs the shared flicker schedule (must be inside <Canvas> for useFrame)
// and writes into a ref created by RealismScene, so RealismRoom and
// BotAvatar — both plain children, not nested in here — can read it too.
function RealismFlickerDriver({ flicker, onFlickerSound, multiplierRef }) {
  useFlickerMultiplier(flicker, onFlickerSound, multiplierRef)
  return null
}

export function RealismScene({
  canvasRef,
  stage,
  mobile,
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
  sitRequestRef,
  zoomSnapRequestRef,
  onNearSeatChange,
  onSeatModeChange,
  initialZoomT,
  onZoomCommit,
  scaresEnabled,
  lastBotMove,
  isBlunder,
  remotePlayer,
  poseOutRef,
  inventory,
  radioPlaying,
  onRadioClick,
  onRadioGain,
  movement,
  touch,
}) {
  const shadowsOn = !mobile && quality !== 'low'
  const highQuality = !mobile && quality === 'high'
  const dpr = quality === 'low' ? 1 : quality === 'high' ? Math.min(2, window.devicePixelRatio) : 1.3
  const dragStateRef = useRef({ dragging: false, didDrag: false })
  const [hoveredSquare, setHoveredSquare] = useState(null)
  const [seated, setSeated] = useState(false)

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
  const handleSeatModeChange = useCallback(
    (mode) => {
      setSeated(mode !== 'walk')
      onSeatModeChange?.(mode)
    },
    [onSeatModeChange],
  )
  const flickerMultiplierRef = useRef(1)

  const room = stage >= 1 && (
    <>
      <fog attach="fog" args={['#01100f', 1.6, 6]} />
      <ambientLight intensity={0.04} color="#9fc2c6" />
      <RealismExposureController roomLightOn={roomLightOn} />
      <RealismFullscreenResizer />
      <RealismFlickerDriver flicker={flicker} onFlickerSound={onFlickerSound} multiplierRef={flickerMultiplierRef} />
      <RealismWalkController
        onLockChange={onLockChange}
        lockRequestRef={lockRequestRef}
        mouseLook={mouseLook}
        dragStateRef={dragStateRef}
        onLockStateChange={onLockStateChange}
        onLockKeepsFailing={onLockKeepsFailing}
        seated={seated}
        down={inventory?.down}
        speedMultiplier={inventory?.sneakersOn ? 1.3 : 1}
        movement={movement}
      />
      <RealismSeatController
        touch={touch}
        sitRequestRef={inventory?.down ? null : sitRequestRef}
        zoomSnapRequestRef={zoomSnapRequestRef}
        onNearSeatChange={onNearSeatChange}
        onModeChange={handleSeatModeChange}
        initialZoomT={initialZoomT}
        onZoomCommit={onZoomCommit}
      />
      <RealismInteraction
        boardOrientation={boardOrientation}
        canMove={canMove}
        onSquareClick={handleBoardSquareClick}
        onToggleLight={onToggleLight}
        onRadioClick={onRadioClick}
        mouseLook={mouseLook}
        dragStateRef={dragStateRef}
        board={board}
        turn={turn}
        selectedSquare={selectedSquare}
        legalMoves={legalMoves}
        onHoverChange={handleHoverChange}
        onPieceGrab={selection.selectSquare}
        onPieceDrop={selection.attemptMove}
      />
      <RealismRoom
        showCharacters={stage >= 3}
        quality={quality}
        flicker={flicker}
        flickerMultiplierRef={flickerMultiplierRef}
        roomLightOn={roomLightOn}
        onLightSwitchSound={onLightSwitchSound}
        scaresEnabled={scaresEnabled}
        lastBotMove={lastBotMove}
        isBlunder={isBlunder}
        remotePlayer={remotePlayer}
        radioPlaying={radioPlaying}
      />
      {onRadioGain && <RadioGainReporter onRadioGain={onRadioGain} />}
      {poseOutRef && <PoseReporter poseOutRef={poseOutRef} seated={seated} />}
      {poseOutRef && inventory?.items.includes('geekbar') && (
        <DizzyView dizzy={inventory.dizzy} poseOutRef={poseOutRef} />
      )}
      {stage >= 3 && inventory && <FirstPersonItem inventory={inventory} />}
      {stage >= 2 && (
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
      )}
      {!mobile && quality !== 'low' && (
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
    </>
  )

  return (
    <SceneCanvas
      canvasRef={canvasRef}
      mobile={mobile}
      className="realism-canvas-wrapper"
      shadows={shadowsOn}
      dpr={mobile ? Math.min(dpr, 1.5) : dpr}
      gl={{ antialias: highQuality, toneMapping: ACESFilmicToneMapping, toneMappingExposure: BASE_EXPOSURE }}
      camera={{
        fov: 62,
        near: 0.05,
        far: 20,
        position: WALK_SPAWN_POSITION,
        rotation: [WALK_SPAWN_PITCH, 0, 0],
      }}
    >
      <color attach="background" args={['#020403']} />
      {room}
    </SceneCanvas>
  )
}
