export function ThemeCard({ theme, selected, onClick }) {
  const swatchStyle = theme.kind === 'custom' && theme.mode === 'image' && theme.image
    ? { backgroundImage: `url(${theme.image})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { background: `linear-gradient(135deg, ${theme.light} 50%, ${theme.dark} 50%)` }

  return (
    <button
      type="button"
      className={`theme-card${selected ? ' theme-card--selected' : ''}`}
      onClick={onClick}
    >
      <span className="theme-card__swatch" style={swatchStyle} />
      <span className="theme-card__name">{theme.name}</span>
    </button>
  )
}

export function UploadThemeCard({ onFileSelected, disabled, disabledReason }) {
  function handleChange(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) onFileSelected(file)
  }

  return (
    <label
      className={`theme-card theme-card--upload${disabled ? ' theme-card--disabled' : ''}`}
      title={disabled ? disabledReason : undefined}
    >
      <span className="theme-card__swatch theme-card__swatch--upload">+</span>
      <span className="theme-card__name">Upload picture</span>
      <input
        type="file"
        accept="image/*"
        onChange={handleChange}
        disabled={disabled}
        style={{ display: 'none' }}
      />
    </label>
  )
}
