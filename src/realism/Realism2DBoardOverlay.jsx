import { Board } from '../components/Board'

const SIZES = { small: 200, medium: 260, large: 340 }
const MIN_PX = 180
const MAX_PX = 380

export function Realism2DBoardOverlay({ size, onSizeChange, interactive = true, ...boardProps }) {
  const px = SIZES[size] ?? SIZES.medium

  function handleResizeStart(e) {
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const startY = e.clientY
    const startPx = px
    let finalPx = startPx

    function handleMove(ev) {
      const delta = ev.clientX - startX + (ev.clientY - startY)
      finalPx = Math.max(MIN_PX, Math.min(MAX_PX, startPx + delta / 2))
    }
    function handleUp() {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      let nearest = 'small'
      let nearestDist = Infinity
      for (const [key, value] of Object.entries(SIZES)) {
        const dist = Math.abs(value - finalPx)
        if (dist < nearestDist) {
          nearestDist = dist
          nearest = key
        }
      }
      onSizeChange?.(nearest)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
  }

  return (
    <div
      className={`realism-2d-board${interactive ? '' : ' realism-2d-board--locked'}`}
      style={{ width: px, height: px }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="realism-2d-board__inner">
        <Board {...boardProps} interactive={interactive} />
      </div>
      {!interactive && (
        <div className="realism-2d-board__lock-hint">Press Esc to use the mini board</div>
      )}
      <div
        className="realism-2d-board__resize"
        onPointerDown={handleResizeStart}
        title="Drag to resize"
      />
    </div>
  )
}
