import { Suspense, lazy, use, useCallback, useEffect, useRef, useState } from 'react'
import { useTheme } from '../theme/ThemeContext'
import { useRealism } from './RealismContext'
import { usePieceSelection } from './usePieceSelection'
import { PromotionPicker } from '../components/PromotionPicker'
import { Board } from '../components/Board'
import { SceneBoundary } from './SceneBoundary'
import { SceneDiagnostics, stageLabel, stages, test3D } from './sceneDiagnostics'
import { createAmbientAudio } from './ambientAudio'
import { RealismSettingsPanel } from './RealismSettingsPanel'
import { Realism2DBoardOverlay } from './Realism2DBoardOverlay'
import { RadioPanel } from './RadioPanel'
import { TouchJoystick } from './TouchJoystick'
import { InventoryBar } from '../online/Inventory'
import { MadFeelingOverlay } from '../online/MadFeelingOverlay'
import { useMusic } from '../music/MusicContext'
import './realism.css'

const RealismScene = lazy(() =>
  import('./RealismScene').then((m) => ({ default: m.RealismScene })),
)

// Pointer lock can't work without the API, or inside a framed preview such
// as VS Code's Simple Browser, whose sandboxed iframe doesn't allow it.
function detectPointerLockUnavailable() {
  if (typeof document === 'undefined') return false
  if (!('requestPointerLock' in Element.prototype)) return true
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

function ControlButton({ label, hotkey, onClick, pressed, disabled, title }) {
  return (
    <button
      type="button"
      className={`realism-controls__btn${pressed ? ' active' : ''}`}
      // Don't take focus on click, so Space/Enter keep going to the game
      // instead of re-pressing the last button.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-pressed={pressed === undefined ? undefined : pressed}
      disabled={disabled}
      title={title}
    >
      {label}
      {hotkey && <kbd>{hotkey}</kbd>}
    </button>
  )
}

function RealismLoading() {
  return (
    <div className="realism-loading">
      <p>Entering the room…</p>
    </div>
  )
}

export function RealismGameShell(props) {
  const { mobile } = useRealism()
  // SceneBoundary releases WebGL when the app is backgrounded. Keep the
  // player's view with the game so a fresh renderer can restore it.
  const [screenMode, setScreenMode] = useState('normal')
  const [seated, setSeated] = useState(false)
  return (
    <SceneBoundary
      staged={test3D}
      startFlat={mobile && Boolean(props.remotePlayer)}
      fallback={(retry, stopped, use2D) => (
        <>
          <div className="scene-mode">
            <button type="button" onClick={() => {
              if (!stopped) {
                setScreenMode('normal')
                setSeated(false)
              }
              retry()
            }}>
              {stopped ? '3D view stopped — tap to reload 3D' : 'Try 3D'}
            </button>
            {stopped && <button type="button" onClick={use2D}>Stay in 2D</button>}
          </div>
          <div className="board-wrapper">
            <Board {...props} />
          </div>
        </>
      )}
    >
      {(controls) => (
        <Room
          {...props}
          {...controls}
          screenMode={screenMode}
          setScreenMode={setScreenMode}
          seated={seated}
          setSeated={setSeated}
        />
      )}
    </SceneBoundary>
  )
}

// Give each stage several seconds of actual rendering with no downloads
// outstanding. Slow networks and a stalled first frame must not skip a test.
function useTestStage() {
  const diagnostics = use(SceneDiagnostics)
  const [stage, setStage] = useState(diagnostics.stage)
  useEffect(() => {
    if (stage == null || stage === stages.length - 1) return
    let frames = diagnostics.frames
    let stableSince = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      if (diagnostics.frames === frames || diagnostics.pending.size) stableSince = now
      frames = diagnostics.frames
      if (now - stableSince < 4000) return
      clearInterval(timer)
      diagnostics.stage = stage + 1
      setStage(stage + 1)
    }, 250)
    return () => clearInterval(timer)
  }, [stage, diagnostics])
  return stage
}

function Room({
  canvasRef,
  onUse2D,
  screenMode,
  setScreenMode,
  seated,
  setSeated,
  fen,
  turn,
  checkedKingSquare,
  canMove,
  legalMovesFrom,
  onMove,
  boardOrientation,
  isGameOver,
  result,
  onRematch,
  sidebar,
  lastBotMove,
  isBlunder,
  lastMove,
  // Online mode: the other player's avatar instead of the bot, a ref the
  // scene writes this player's camera pose into, and what "Back" does
  remotePlayer,
  poseOutRef,
  inventory,
  onBack,
  radioNote,
  showInvite,
}) {
  const { selectedTheme } = useTheme()
  const stage = useTestStage()
  const { isPlaying: radioPlaying, setSpatialGain } = useMusic()
  const movement = useRef({ x: 0, forward: 0 })
  const moveStick = useCallback((x, forward) => {
    movement.current.x = x
    movement.current.forward = forward
  }, [])
  function togglePanel(name) {
    setPanel((current) => current === name ? null : name)
  }
  // Music goes back to full volume outside the room
  useEffect(() => () => setSpatialGain(1), [setSpatialGain])

  function openRadio() {
    if (document.pointerLockElement) document.exitPointerLock()
    setPanel('radio')
  }
  const {
    touch,
    mobile,
    quality,
    flicker,
    ambientVolume,
    roomLightOn,
    setRoomLightOn,
    setEnabled,
    board2dVisible,
    setBoard2dVisible,
    board2dSize,
    setBoard2dSize,
    scaresEnabled,
    seatZoomT,
    setSeatZoomT,
  } = useRealism()
  const [panel, setPanel] = useState(touch && showInvite && screenMode === 'normal' ? 'game' : null)
  const radioOpen = panel === 'radio'
  const boardOpen = board2dVisible && (!touch || !panel || panel === 'board')
  function toggleBoard() {
    if (touch) setPanel(null)
    setBoard2dVisible(!boardOpen)
  }
  const selection = usePieceSelection({ legalMovesFrom, onMove, turn })
  const { pendingPromotion, resolvePromotion, cancelPromotion } = selection
  // Whether the pointer is locked right now, read from the browser itself.
  // The lock/unlock callbacks of the 3D controls can be missed (the controls
  // unmount when the look mode changes), which left this stuck at true.
  const [locked, setLocked] = useState(() => typeof document !== 'undefined' && Boolean(document.pointerLockElement))
  // Session-only fallback: never written to saved settings, so opening the
  // game in a full browser later still gets pointer lock.
  const [lockUnavailable, setLockUnavailable] = useState(detectPointerLockUnavailable)
  // The cursor is free by default (drag to look, click or drag pieces, reach
  // the mini board). Shift turns on shift lock (pointer lock); Shift, Q or Esc
  // turns it off again.
  const [shiftLock, setShiftLock] = useState(false)
  const lookMode = !touch && !lockUnavailable && shiftLock ? 'locked' : 'drag'
  // 'idle' | 'cooldown' | 'error' — drives the enter-hint's text when not locked
  const [lockHintState, setLockHintState] = useState('idle')
  // 'none' | 'piece' | 'target' — drives the 3D crosshair's ring style
  const [hoverStatus, setHoverStatus] = useState('none')
  const lockRequestRef = useRef(null)
  const sitRequestRef = useRef(null)
  const zoomSnapRequestRef = useRef(null)
  const [nearSeat, setNearSeat] = useState(false)
  // 'walk' | 'sitting-in' | 'seated' | 'standing-up'
  const [seatMode, setSeatMode] = useState('walk')
  const handleSeatModeChange = useCallback((mode) => {
    setSeatMode(mode)
    setSeated(mode === 'seated' || mode === 'sitting-in')
  }, [setSeated])
  // The camera always spawns standing. Wait for the chair and controller
  // before using the normal sit transition, which also saves the return pose.
  useEffect(() => {
    if (seated && nearSeat && seatMode === 'walk') sitRequestRef.current?.()
  }, [seated, nearSeat, seatMode])
  const shellRef = useRef(null)
  const isFullscreen = screenMode !== 'normal'
  const immersive = screenMode === 'immersive'
  const [overlayHidden, setOverlayHidden] = useState(false)
  const effectiveCanMove = canMove && !pendingPromotion && !isGameOver
  const playing = !isGameOver && !pendingPromotion

  const [audio] = useState(createAmbientAudio)

  // Size the existing scene to the viewport even when Safari has no
  // element fullscreen API or the browser declines the request.
  async function enterFullscreen(mode) {
    const el = shellRef.current
    if (!el) return
    setPanel(null)
    setScreenMode(mode)
    if (document.fullscreenElement || document.webkitFullscreenElement) return
    const request = el.requestFullscreen || el.webkitRequestFullscreen
    if (!request) return
    try {
      await request.call(el)
      if (lookMode === 'locked' && !locked) lockRequestRef.current?.()
    } catch {
      // The in-page view is already active.
    }
  }

  function exitFullscreen() {
    setPanel(null)
    setScreenMode('normal')
    if ((document.fullscreenElement || document.webkitFullscreenElement) === shellRef.current) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen
      exit?.call(document)?.catch?.(() => {})
    }
  }

  function toggleFullscreen() {
    if (isFullscreen) exitFullscreen()
    else enterFullscreen('fullscreen')
  }

  // If Pointer Lock keeps failing (not just a one-off Safari hiccup), fall
  // back to drag-to-look instead of leaving the player stuck.
  function handleLockKeepsFailing() {
    setLockUnavailable(true)
  }

  useEffect(() => {
    function handlePointerLockChange() {
      setLocked(Boolean(document.pointerLockElement))
      if (!document.pointerLockElement) setShiftLock(false)
    }
    document.addEventListener('pointerlockchange', handlePointerLockChange)
    return () => document.removeEventListener('pointerlockchange', handlePointerLockChange)
  }, [])

  useEffect(() => {
    function handleFullscreenChange() {
      const active = (document.fullscreenElement || document.webkitFullscreenElement) === shellRef.current
      if (!active) setScreenMode('normal')
      // In full screen, ask (Chromium only) to receive Esc ourselves, so a
      // tap of Esc doesn't throw the player out of full screen. Holding Esc
      // still exits (the browser says so on entering full screen), as does
      // F or the Full screen button.
      if (active) navigator.keyboard?.lock?.(['Escape']).catch(() => {})
      else navigator.keyboard?.unlock?.()
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
      navigator.keyboard?.unlock?.()
    }
  }, [setScreenMode])

  // Q releases the mouse (pointer lock). Esc does too where the browser
  // passes it on, but nothing needs Esc, and it never exits full screen
  // from here.
  useEffect(() => {
    function handleReleaseKey(e) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const isRelease = e.code === 'KeyQ' || e.code === 'Escape' || e.key === 'Escape'
      if (isRelease && document.pointerLockElement) {
        e.preventDefault()
        document.exitPointerLock()
      }
    }
    window.addEventListener('keydown', handleReleaseKey)
    return () => window.removeEventListener('keydown', handleReleaseKey)
  }, [])

  // Shift toggles shift lock. Lock right here, inside the key press, so the
  // browser counts it as a user gesture.
  useEffect(() => {
    function handleShift(e) {
      if (e.repeat || (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight')) return
      if (e.target.isContentEditable || e.target.closest?.('input, textarea, select')) return
      if (document.pointerLockElement) {
        document.exitPointerLock()
        return
      }
      if (touch || lockUnavailable) return
      setShiftLock(true)
      const canvas = shellRef.current?.querySelector('canvas')
      try {
        canvas?.requestPointerLock()?.catch?.(() => {})
      } catch {
        // The browser refused; the Walk in button stays available
      }
    }
    window.addEventListener('keydown', handleShift)
    return () => window.removeEventListener('keydown', handleShift)
  }, [lockUnavailable, touch])

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'Escape' && immersive && !locked) {
        exitFullscreen()
      } else if (e.code === 'KeyF') {
        e.preventDefault()
        if (!e.repeat) toggleFullscreen()
      } else if (e.code === 'KeyL') {
        e.preventDefault()
        setRoomLightOn((v) => !v)
      } else if (e.code === 'KeyB') {
        e.preventDefault()
        toggleBoard()
      } else if (e.code === 'KeyR') {
        e.preventDefault()
        if (document.pointerLockElement) document.exitPointerLock()
        togglePanel('radio')
      } else if (e.code === 'KeyE' || (e.code === 'Space' && seatMode === 'seated')) {
        e.preventDefault()
        sitRequestRef.current?.()
      } else if (e.code === 'KeyV' && seatMode === 'seated') {
        e.preventDefault()
        zoomSnapRequestRef.current?.()
      } else if (e.code === 'Tab' && isFullscreen && !immersive) {
        e.preventDefault()
        setOverlayHidden((v) => !v)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- toggleFullscreen reads shellRef, stable enough
  }, [isFullscreen, immersive, lookMode, locked, setRoomLightOn, setBoard2dVisible, seatMode, touch, boardOpen])

  function handleLightSwitchSound(kind) {
    audio.switchToggle(kind)
  }

  useEffect(() => {
    // On touch screens user activation arrives on release.
    window.addEventListener('pointerup', audio.start, { once: true })
    return () => {
      window.removeEventListener('pointerup', audio.start)
      audio.stop()
    }
  }, [audio])

  useEffect(() => {
    audio.setVolume(ambientVolume)
  }, [audio, ambientVolume])

  useEffect(() => {
    if (scaresEnabled) audio.startDrone()
    else audio.stopDrone()
  }, [audio, scaresEnabled])

  const prevFenRef = useRef(fen)
  useEffect(() => {
    if (fen === prevFenRef.current) return
    prevFenRef.current = fen
    const timer = setTimeout(audio.clack, 180)
    return () => clearTimeout(timer)
  }, [audio, fen])

  // Release the mouse for any DOM overlay that needs a visible, clickable cursor.
  useEffect(() => {
    if ((pendingPromotion || isGameOver) && document.pointerLockElement) {
      document.exitPointerLock()
    }
  }, [pendingPromotion, isGameOver])

  function handleFlickerSound() {
    audio.flicker()
  }

  const shellClasses = [
    'realism-shell',
    isFullscreen && 'realism-shell--fullscreen',
    touch && 'realism-shell--touch',
    immersive && 'realism-shell--immersive',
    touch && seatMode === 'seated' && 'realism-shell--seated',
  ].filter(Boolean).join(' ')

  return (
    <div ref={shellRef} className={shellClasses}>
      {stage != null && <div className="scene-test" role="status">3D test · {stageLabel(stage)}</div>}
      <Suspense fallback={<RealismLoading />}>
        <RealismScene
          stage={stage ?? stages.length - 1}
          canvasRef={canvasRef}
          mobile={mobile}
          movement={movement}
          touch={touch}
          fen={fen}
          turn={turn}
          checkedKingSquare={checkedKingSquare}
          canMove={effectiveCanMove}
          boardOrientation={boardOrientation}
          quality={quality}
          flicker={flicker}
          theme={selectedTheme}
          selection={selection}
          roomLightOn={roomLightOn}
          onToggleLight={() => setRoomLightOn((v) => !v)}
          onFlickerSound={handleFlickerSound}
          onLightSwitchSound={handleLightSwitchSound}
          lockRequestRef={lockRequestRef}
          mouseLook={lookMode}
          onLockStateChange={setLockHintState}
          onLockKeepsFailing={handleLockKeepsFailing}
          onHoverChange={setHoverStatus}
          sitRequestRef={sitRequestRef}
          onNearSeatChange={setNearSeat}
          onSeatModeChange={handleSeatModeChange}
          zoomSnapRequestRef={zoomSnapRequestRef}
          initialZoomT={seatZoomT}
          onZoomCommit={setSeatZoomT}
          scaresEnabled={scaresEnabled}
          lastBotMove={lastBotMove}
          isBlunder={isBlunder}
          remotePlayer={remotePlayer}
          poseOutRef={poseOutRef}
          inventory={inventory}
          radioPlaying={radioPlaying}
          onRadioClick={openRadio}
          onRadioGain={setSpatialGain}
        />
      </Suspense>
      <div className="realism-ui">
        {immersive && (
          <button type="button" className="realism-restore" aria-label="Show controls" title="Show controls" onClick={exitFullscreen}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6" />
            </svg>
          </button>
        )}
        {touch && playing && !panel && !inventory?.down && seatMode === 'walk' && <TouchJoystick onMove={moveStick} />}
        {touch && playing && !panel && !inventory?.down && seatMode === 'seated' && (
          <button type="button" className="touch-view" onClick={() => zoomSnapRequestRef.current?.()}>Zoom</button>
        )}
        {touch && playing && panel && (
          <button type="button" className="touch-backdrop" aria-label="Close panel" onClick={() => setPanel(null)} />
        )}
        {radioOpen && playing && <RadioPanel onClose={() => setPanel(null)} sharedNote={radioNote} />}
        {inventory?.hasVape && <MadFeelingOverlay shellRef={shellRef} />}
        {inventory?.dizzy && (
          <div key={inventory.dizzy.since} className="dizzy-vision" data-level={inventory.dizzy.level} aria-hidden="true" />
        )}
        {inventory && !panel && playing && (
          <InventoryBar inventory={inventory} touch={touch} />
        )}
        {lookMode === 'locked' && locked && !inventory?.down && (
          <div className={`realism-crosshair realism-crosshair--${hoverStatus}`} />
        )}
        {!touch && (lookMode === 'drag' || locked) && playing && !inventory?.down && (
          <>
            {seatMode === 'walk' && nearSeat && <div className="realism-seat-hint">E to sit</div>}
            {seatMode === 'seated' && (
              <div className="realism-seat-hint">E to stand · scroll or V to zoom</div>
            )}
          </>
        )}
        {lookMode === 'locked' && !locked && !pendingPromotion && !isGameOver && (
          <div className="realism-enter-hint" onClick={() => lockRequestRef.current?.()}>
            <p>
              {lockHintState === 'cooldown' ? '…' : lockHintState === 'error' ? 'Click again' : 'Click to walk in'}
            </p>
            <p className="realism-enter-hint__sub">
              WASD to move · mouse to look · E to sit · click to move a piece · Q to release the mouse · L for
              lights · R for radio · F for full screen · B for mini board
            </p>
          </div>
        )}
        {!immersive && !touch && lookMode === 'drag' && !inventory?.item && playing && (
          <div className="realism-drag-caption">
            WASD to move · drag to look · Shift for shift lock · E to sit · click to move a piece · L for lights · R for radio · F for full
            screen · B for mini board
          </div>
        )}
        {pendingPromotion && (
          <PromotionPicker turn={turn} onResolve={resolvePromotion} onCancel={cancelPromotion} />
        )}
        {isGameOver && (
          <div className="realism-overlay">
            <div className="realism-overlay__card">
              <p>{result}</p>
              <div className="realism-overlay__actions">
                <button type="button" onClick={() => {
                  setPanel(null)
                  onRematch()
                }}>
                  Rematch
                </button>
                <button type="button" onClick={onBack ?? (() => setEnabled(false))}>
                  Back
                </button>
              </div>
            </div>
          </div>
        )}
        {sidebar && !immersive && (touch ? panel === 'game' && playing : isFullscreen && !overlayHidden) && (
          <div className="realism-fullscreen-overlay">{sidebar}</div>
        )}
        {boardOpen && playing && (
          <Realism2DBoardOverlay
            onExpand={touch ? () => togglePanel('board') : undefined}
            enlarged={panel === 'board'}
            size={board2dSize}
            onSizeChange={setBoard2dSize}
            minimized={lookMode === 'locked' && !locked}
            fullscreen={isFullscreen}
            fen={fen}
            turn={turn}
            checkedKingSquare={checkedKingSquare}
            canMove={effectiveCanMove}
            legalMovesFrom={legalMovesFrom}
            onMove={onMove}
            boardOrientation={boardOrientation}
            lastMove={lastMove}
          />
        )}
        {playing && !immersive && (
          <div className="realism-controls" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            {touch && <ControlButton label="Game" pressed={panel === 'game'} onClick={() => togglePanel('game')} />}
            <ControlButton label="Lights" hotkey="L" pressed={roomLightOn} onClick={() => setRoomLightOn((v) => !v)} />
            {!touch && <ControlButton
              label={isFullscreen ? 'Exit full screen' : 'Full screen'}
              hotkey="F"
              pressed={isFullscreen}
              onClick={toggleFullscreen}
            />}
            <ControlButton label="Radio" hotkey="R" pressed={radioOpen} onClick={() => (radioOpen ? setPanel(null) : openRadio())} />
            <ControlButton
              label={touch ? 'Board' : 'Mini board'}
              hotkey="B"
              pressed={boardOpen}
              onClick={toggleBoard}
            />
            <ControlButton
              label={seatMode === 'walk' || seatMode === 'standing-up' ? 'Sit' : 'Stand'}
              hotkey="E"
              onClick={() => {
                if (touch) setPanel(null)
                sitRequestRef.current?.()
              }}
              disabled={inventory?.down || (seatMode === 'walk' && !nearSeat) || seatMode === 'sitting-in' || seatMode === 'standing-up'}
              title={seatMode === 'walk' && !nearSeat ? 'Walk up to your chair to sit' : undefined}
            />
            <ControlButton label="Immersive" onClick={() => enterFullscreen('immersive')} />
            {lookMode === 'locked' &&
              (locked ? (
                <ControlButton label="Shift lock off" hotkey="⇧" onClick={() => document.exitPointerLock()} />
              ) : (
                <ControlButton
                  label="Walk in"
                  onClick={() => lockRequestRef.current?.()}
                  disabled={lockHintState === 'cooldown'}
                />
              ))}
            {!touch && lockUnavailable && (
              <span className="realism-controls__note">Open in Chrome/Edge for full controls</span>
            )}
          </div>
        )}
        {playing && !immersive && (
          <RealismSettingsPanel
            onUse2D={onUse2D}
            touch={touch}
            open={panel === 'settings'}
            onToggle={() => togglePanel('settings')}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onLeave={onBack}
          />
        )}
      </div>
    </div>
  )
}
