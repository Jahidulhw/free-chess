const PROMOTION_PIECES = ['q', 'r', 'b', 'n']
const PROMOTION_GLYPHS = {
  w: { q: '♕', r: '♖', b: '♗', n: '♘' },
  b: { q: '♛', r: '♜', b: '♝', n: '♞' },
}
const PROMOTION_LABELS = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }

export function PromotionPicker({ turn, onResolve, onCancel }) {
  return (
    <div className="promotion-picker">
      <p className="promotion-picker__label">Promote to:</p>
      <div className="promotion-picker__options">
        {PROMOTION_PIECES.map((piece) => (
          <button key={piece} type="button" aria-label={PROMOTION_LABELS[piece]} onClick={() => onResolve(piece)}>
            {PROMOTION_GLYPHS[turn][piece]}
          </button>
        ))}
      </div>
      <button type="button" className="promotion-picker__cancel" onClick={onCancel}>
        Cancel
      </button>
    </div>
  )
}
