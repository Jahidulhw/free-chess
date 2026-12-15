export function ColorChoice({ value, onChange }) {
  return (
    <div className="color-choice">
      <span className="color-choice__label">Play as</span>
      <div className="color-choice__options">
        <button
          type="button"
          className={value === 'w' ? 'active' : ''}
          onClick={() => onChange('w')}
        >
          White
        </button>
        <button
          type="button"
          className={value === 'b' ? 'active' : ''}
          onClick={() => onChange('b')}
        >
          Black
        </button>
      </div>
    </div>
  )
}
