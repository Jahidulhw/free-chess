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
}) {
  const { selectedTheme } = useTheme()
  const { quality, flicker, ambientVolume, setEnabled } = useRealism()
  const selection = usePieceSelection({ legalMovesFrom, onMove, turn })
  const { pendingPromotion, resolvePromotion, cancelPromotion } = selection
  const [locked, setLocked] = useState(false)
  const lockRequestRef = useRef(null)

  const audioRef = useRef(null)
  if (!audioRef.current) audioRef.current = createAmbientAudio()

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
    <div className="realism-shell">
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
          onFlickerSound={handleFlickerSound}
          onLockChange={setLocked}
          lockRequestRef={lockRequestRef}
        />
      </Suspense>
      {locked && <div className="realism-crosshair" />}
      {!locked && !pendingPromotion && !isGameOver && (
        <div className="realism-enter-hint" onClick={() => lockRequestRef.current?.()}>
          <p>Click to walk in</p>
          <p className="realism-enter-hint__sub">WASD to move · mouse to look · click to move a piece · Esc to let go</p>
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
      <RealismSettingsPanel />
    </div>
  )
}
