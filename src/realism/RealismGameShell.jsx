import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useTheme } from '../theme/ThemeContext'
import { useRealism } from './RealismContext'
import { usePieceSelection } from './usePieceSelection'
import { PromotionPicker } from '../components/PromotionPicker'
import { createAmbientAudio } from './ambientAudio'
import { RealismSettingsPanel } from './RealismSettingsPanel'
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
}) {
  const { selectedTheme } = useTheme()
  const { quality, flicker, ambientVolume, roomLightOn, setRoomLightOn, setEnabled } = useRealism()
  const selection = usePieceSelection({ legalMovesFrom, onMove, turn })
  const { pendingPromotion, resolvePromotion, cancelPromotion } = selection
  const [locked, setLocked] = useState(false)
  const lockRequestRef = useRef(null)
  const shellRef = useRef(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [overlayHidden, setOverlayHidden] = useState(false)

  const audioRef = useRef(null)
  if (!audioRef.current) audioRef.current = createAmbientAudio()

  function toggleFullscreen() {
    const el = shellRef.current
    if (!el) return
    const current = document.fullscreenElement || document.webkitFullscreenElement
    if (!current) {
      const request = el.requestFullscreen || el.webkitRequestFullscreen
      request?.call(el)
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen
      exit?.call(document)
    }
  }

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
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
      } else if (e.code === 'Tab' && isFullscreen) {
        e.preventDefault()
        setOverlayHidden((v) => !v)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- toggleFullscreen reads shellRef, stable enough
  }, [isFullscreen, setRoomLightOn])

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
          checkedKingSquare={checkedKingSquare}
          canMove={canMove && !pendingPromotion && !isGameOver}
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
        />
      </Suspense>
      {locked && <div className="realism-crosshair" />}
      {!locked && !pendingPromotion && !isGameOver && (
        <div className="realism-enter-hint" onClick={() => lockRequestRef.current?.()}>
          <p>Click to walk in</p>
          <p className="realism-enter-hint__sub">
            WASD to move · mouse to look · click to move a piece · L for lights · F for full screen · Esc to let go
          </p>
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
      <RealismSettingsPanel isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
    </div>
  )
}
