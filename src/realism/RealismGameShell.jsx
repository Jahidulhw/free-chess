import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useTheme } from '../theme/ThemeContext'
import { useRealism } from './RealismContext'
import { usePieceSelection } from './usePieceSelection'
import { PromotionPicker } from '../components/PromotionPicker'
import { createAmbientAudio } from './ambientAudio'
import { RealismSettingsPanel } from './RealismSettingsPanel'
import { Realism2DBoardOverlay } from './Realism2DBoardOverlay'
import './realism.css'

const RealismScene = lazy(() =>
  import('./RealismScene').then((m) => ({ default: m.RealismScene })),
)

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
}) {
  const { selectedTheme } = useTheme()
  const {
    quality,
    flicker,
    ambientVolume,
    roomLightOn,
    setRoomLightOn,
    mouseLook,
    setMouseLook,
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
  const [locked, setLocked] = useState(false)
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
      if (mouseLook === 'locked' && !locked) {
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
    setMouseLook('drag')
  }

  useEffect(() => {
    function handleFullscreenChange() {
      const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement)
      setIsFullscreen(active)
      // In full screen, ask (Chromium only) to receive Esc ourselves, so a
      // single Esc can't release the mouse and leave full screen at once.
      // The Esc handler below then does one step per press. Holding Esc
      // still exits full screen.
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

  // Esc order: the first press releases the mouse (pointer lock), the next
  // one leaves full screen. Some browsers release pointer lock themselves on
  // Esc before the keydown reaches the page; that same press must not also
  // exit full screen, hence the short grace period after an unlock.
  useEffect(() => {
    let unlockedAt = 0
    function handlePointerLockChange() {
      if (!document.pointerLockElement) unlockedAt = performance.now()
    }
    function handleEscape(e) {
      if (e.code !== 'Escape' && e.key !== 'Escape') return
      if (document.pointerLockElement) {
        document.exitPointerLock()
        return
      }
      if (performance.now() - unlockedAt < 250) return
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen
        exit?.call(document)?.catch?.(() => {})
      }
    }
    document.addEventListener('pointerlockchange', handlePointerLockChange)
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('pointerlockchange', handlePointerLockChange)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [])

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
          onLockChange={setLocked}
          lockRequestRef={lockRequestRef}
          mouseLook={mouseLook}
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
        />
      </Suspense>
      {mouseLook === 'locked' && locked && (
        <div className={`realism-crosshair realism-crosshair--${hoverStatus}`} />
      )}
      {(mouseLook === 'drag' || locked) && !pendingPromotion && !isGameOver && (
        <>
          {seatMode === 'walk' && nearSeat && <div className="realism-seat-hint">E to sit</div>}
          {seatMode === 'seated' && (
            <div className="realism-seat-hint">E to stand · scroll or V to zoom</div>
          )}
        </>
      )}
      {mouseLook === 'locked' && !locked && !pendingPromotion && !isGameOver && (
        <div className="realism-enter-hint" onClick={() => lockRequestRef.current?.()}>
          <p>
            {lockHintState === 'cooldown' ? '…' : lockHintState === 'error' ? 'Click again' : 'Click to walk in'}
          </p>
          <p className="realism-enter-hint__sub">
            WASD to move · mouse to look · E to sit · click to move a piece · L for lights · F for full screen · B
            for 2D board · Esc to let go
          </p>
        </div>
      )}
      {mouseLook === 'drag' && !pendingPromotion && !isGameOver && (
        <div className="realism-drag-caption">
          WASD to move · drag to look · E to sit · click to move a piece · L for lights · F for full screen · B for
          2D board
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
              <button type="button" onClick={() => setEnabled(false)}>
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
          fen={fen}
          turn={turn}
          checkedKingSquare={checkedKingSquare}
          canMove={effectiveCanMove}
          legalMovesFrom={legalMovesFrom}
          onMove={onMove}
          boardOrientation={boardOrientation}
          lastMove={lastMove}
          interactive={!(mouseLook === 'locked' && locked)}
        />
      )}
      <RealismSettingsPanel isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
    </div>
  )
}
