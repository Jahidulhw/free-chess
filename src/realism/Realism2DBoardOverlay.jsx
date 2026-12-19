import { useEffect, useState } from 'react'
import { Board } from '../components/Board'

const SIZES = { small: 130, medium: 170, large: 240 }
const MIN_PX = 120
const MAX_PX = 260
// In full screen there's far more room, so the same size steps are scaled up
const FULLSCREEN_SCALE = 1.9

// Always usable, even while the mouse is captured for walking: touching it
// releases the pointer lock first, so it never needs Esc.
function releasePointerLock() {
  if (document.pointerLockElement) document.exitPointerLock()
}

export function Realism2DBoardOverlay({ onExpand, enlarged, size, onSizeChange, minimized = false, fullscreen = false, ...boardProps }) {
  const scale = fullscreen ? FULLSCREEN_SCALE : 1
  const px = Math.round((SIZES[size] ?? SIZES.medium) * scale)
  // While minimized (mouse free / Esc), the board shrinks to a small chip;
  // clicking it opens the board until the next time it minimizes.
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (minimized) setExpanded(false)
  }, [minimized])

  function handleResizeStart(e) {
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const startY = e.clientY
    const startPx = px
    let finalPx = startPx

    function handleMove(ev) {
      const delta = ev.clientX - startX + (ev.clientY - startY)
      finalPx = Math.max(MIN_PX * scale, Math.min(MAX_PX * scale, startPx + delta / 2))
    }
    function handleUp() {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      let nearest = 'small'
      let nearestDist = Infinity
      for (const [key, value] of Object.entries(SIZES)) {
        const dist = Math.abs(value * scale - finalPx)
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

  if (minimized && !expanded) {
    return (
      <button
        type="button"
        className="realism-2d-board-chip"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          setExpanded(true)
        }}
        title="Show mini board"
      >
        ♟ Mini board
      </button>
    )
  }

  return (
    <div
      className="realism-2d-board"
      data-enlarged={enlarged}
      style={{ width: px, height: px }}
      onPointerDownCapture={releasePointerLock}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {onExpand && (
        <button type="button" className="touch-board-size" onClick={onExpand}
          aria-label={enlarged ? 'Shrink board' : 'Enlarge board'}>
          {enlarged ? '−' : '+'}
        </button>
      )}
      <div className="realism-2d-board__inner">
        <Board {...boardProps} />
      </div>
      <div
        className="realism-2d-board__resize"
        onPointerDown={handleResizeStart}
        title="Drag to resize"
      />
    </div>
  )
}
