import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useTheme } from '../theme/ThemeContext'
import { useRealism } from './RealismContext'
import { usePieceSelection } from './usePieceSelection'
import { PromotionPicker } from '../components/PromotionPicker'
import { createAmbientAudio } from './ambientAudio'
import { RealismSettingsPanel } from './RealismSettingsPanel'
import { Realism2DBoardOverlay } from './Realism2DBoardOverlay'
import { RadioPanel } from './RadioPanel'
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

export function RealismGameShell({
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
}) {
  const { selectedTheme } = useTheme()
  const { isPlaying: radioPlaying, setSpatialGain } = useMusic()
  const [radioOpen, setRadioOpen] = useState(false)
  // Music goes back to full volume outside the room
  useEffect(() => () => setSpatialGain(1), [setSpatialGain])

  function openRadio() {
    if (document.pointerLockElement) document.exitPointerLock()
    setRadioOpen(true)
  }
  const {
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
  const lookMode = !lockUnavailable && shiftLock ? 'locked' : 'drag'
  const fullscreenAvailable =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled)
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
  const shellRef = useRef(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [overlayHidden, setOverlayHidden] = useState(false)
  const effectiveCanMove = canMove && !pendingPromotion && !isGameOver

  const audioRef = useRef(null)
  if (!audioRef.current) audioRef.current = createAmbientAudio()

  function toggleFullscreen() {
    const el = shellRef.current
    if (!el) return
    const current = document.fullscreenElement || document.webkitFullscreenElement
    if (!current) {
      const request = el.requestFullscreen || el.webkitRequestFullscreen
      request?.call(el)
      // Try to pick up pointer lock the moment fullscreen actually engages,
      // while still reasonably close to the gesture that triggered it —
      // Safari in particular is strict about this, so it may still require
      // one more click, but this gives it the best shot.
      if (lookMode === 'locked' && !locked) {
        const onceFullscreen = () => {
          document.removeEventListener('fullscreenchange', onceFullscreen)
          document.removeEventListener('webkitfullscreenchange', onceFullscreen)
          if (document.fullscreenElement || document.webkitFullscreenElement) {
            lockRequestRef.current?.()
          }
        }
        document.addEventListener('fullscreenchange', onceFullscreen)
        document.addEventListener('webkitfullscreenchange', onceFullscreen)
      }
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen
      exit?.call(document)
    }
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
      const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement)
      setIsFullscreen(active)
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
  }, [])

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
      if (lockUnavailable) return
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
  }, [lockUnavailable])

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'KeyF') {
        e.preventDefault()
        toggleFullscreen()
      } else if (e.code === 'KeyL') {
        e.preventDefault()
        setRoomLightOn((v) => !v)
      } else if (e.code === 'KeyB') {
        e.preventDefault()
        setBoard2dVisible((v) => !v)
      } else if (e.code === 'KeyR') {
        e.preventDefault()
        setRadioOpen((open) => {
          if (!open && document.pointerLockElement) document.exitPointerLock()
          return !open
        })
      } else if (e.code === 'KeyE' || (e.code === 'Space' && seatMode === 'seated')) {
        e.preventDefault()
        sitRequestRef.current?.()
      } else if (e.code === 'KeyV' && seatMode === 'seated') {
        e.preventDefault()
        zoomSnapRequestRef.current?.()
      } else if (e.code === 'Tab' && isFullscreen) {
        e.preventDefault()
        setOverlayHidden((v) => !v)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- toggleFullscreen reads shellRef, stable enough
  }, [isFullscreen, setRoomLightOn, setBoard2dVisible, seatMode])

  function handleLightSwitchSound(kind) {
    audioRef.current.switchToggle(kind)
  }

  useEffect(() => {
    const audio = audioRef.current
    function startOnce() {
      audio.start()
      window.removeEventListener('pointerdown', startOnce)
    }
    window.addEventListener('pointerdown', startOnce)
    return () => {
      window.removeEventListener('pointerdown', startOnce)
      audio.stop()
    }
  }, [])

  useEffect(() => {
    audioRef.current.setVolume(ambientVolume)
  }, [ambientVolume])

  useEffect(() => {
    if (scaresEnabled) audioRef.current.startDrone()
    else audioRef.current.stopDrone()
  }, [scaresEnabled])

  const prevFenRef = useRef(fen)
  useEffect(() => {
    if (fen === prevFenRef.current) return
    prevFenRef.current = fen
    const timer = setTimeout(() => audioRef.current.clack(), 180)
    return () => clearTimeout(timer)
  }, [fen])

  // Release the mouse for any DOM overlay that needs a visible, clickable cursor.
  useEffect(() => {
    if ((pendingPromotion || isGameOver) && document.pointerLockElement) {
      document.exitPointerLock()
    }
  }, [pendingPromotion, isGameOver])

  function handleFlickerSound() {
    audioRef.current.flicker()
  }

  return (
    <div ref={shellRef} className={`realism-shell${isFullscreen ? ' realism-shell--fullscreen' : ''}`}>
      <Suspense fallback={<RealismLoading />}>
        <RealismScene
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
          onSeatModeChange={setSeatMode}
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
      {radioOpen && <RadioPanel onClose={() => setRadioOpen(false)} sharedNote={radioNote} />}
      {inventory && <MadFeelingOverlay shellRef={shellRef} />}
      {inventory && !radioOpen && !pendingPromotion && !isGameOver && (
        <InventoryBar inventory={inventory} />
      )}
      {lookMode === 'locked' && locked && (
        <div className={`realism-crosshair realism-crosshair--${hoverStatus}`} />
      )}
      {(lookMode === 'drag' || locked) && !pendingPromotion && !isGameOver && (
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
      {lookMode === 'drag' && !inventory?.item && !pendingPromotion && !isGameOver && (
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
              <button type="button" onClick={onRematch}>
                Rematch
              </button>
              <button type="button" onClick={onBack ?? (() => setEnabled(false))}>
                Back
              </button>
            </div>
          </div>
        </div>
      )}
      {isFullscreen && sidebar && !overlayHidden && (
        <div className="realism-fullscreen-overlay">{sidebar}</div>
      )}
      {board2dVisible && (
        <Realism2DBoardOverlay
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
      {!isGameOver && (
        <div className="realism-controls" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          <ControlButton label="Lights" hotkey="L" pressed={roomLightOn} onClick={() => setRoomLightOn((v) => !v)} />
          <ControlButton
            label={isFullscreen ? 'Exit full screen' : 'Full screen'}
            hotkey="F"
            pressed={isFullscreen}
            onClick={toggleFullscreen}
            disabled={!fullscreenAvailable}
            title={fullscreenAvailable ? undefined : 'Full screen is not available here'}
          />
          <ControlButton label="Radio" hotkey="R" pressed={radioOpen} onClick={() => (radioOpen ? setRadioOpen(false) : openRadio())} />
          <ControlButton
            label="Mini board"
            hotkey="B"
            pressed={board2dVisible}
            onClick={() => setBoard2dVisible((v) => !v)}
          />
          <ControlButton
            label={seatMode === 'walk' || seatMode === 'standing-up' ? 'Sit' : 'Stand'}
            hotkey="E"
            onClick={() => sitRequestRef.current?.()}
            disabled={(seatMode === 'walk' && !nearSeat) || seatMode === 'sitting-in' || seatMode === 'standing-up'}
            title={seatMode === 'walk' && !nearSeat ? 'Walk up to your chair to sit' : undefined}
          />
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
          {lockUnavailable && (
            <span className="realism-controls__note">Open in Chrome/Edge for full controls</span>
          )}
        </div>
      )}
      <RealismSettingsPanel isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
    </div>
  )
}
