import { useState } from 'react'
import { Board } from '../components/Board'
import { useTheme } from '../theme/ThemeContext'
import { ThemeCard, UploadThemeCard } from './ThemeCard'
import { MusicSection } from './MusicSection'
import { RealismCard } from './RealismCard'

const PREVIEW_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export function HomeScreen() {
  const {
    presetThemes,
    customThemes,
    selectedThemeId,
    selectedTheme,
    storageWarning,
    maxCustomThemes,
    selectTheme,
    addCustomThemeFromFile,
    updateCustomTheme,
    deleteCustomTheme,
  } = useTheme()

  const [uploadError, setUploadError] = useState(null)
  const atCustomLimit = customThemes.length >= maxCustomThemes
  const selectedIsCustom = selectedTheme.kind === 'custom'

  async function handleUpload(file) {
    setUploadError(null)
    try {
      await addCustomThemeFromFile(file)
    } catch (err) {
      setUploadError(err.message || 'Could not add that picture.')
    }
  }

  return (
    <div className="home-screen">
      <section className="home-screen__section">
        <h2>Board theme</h2>
        <p className="home-screen__hint">
          Pick a theme below — it applies instantly to every board in the app.
        </p>
        {uploadError && <p className="home-screen__error">{uploadError}</p>}
        {storageWarning && <p className="home-screen__error">{storageWarning}</p>}
        <div className="theme-grid">
          {presetThemes.map((theme) => (
            <ThemeCard
              key={theme.id}
              theme={theme}
              selected={theme.id === selectedThemeId}
              onClick={() => selectTheme(theme.id)}
            />
          ))}
          {customThemes.map((theme) => (
            <ThemeCard
              key={theme.id}
              theme={theme}
              selected={theme.id === selectedThemeId}
              onClick={() => selectTheme(theme.id)}
            />
          ))}
          <UploadThemeCard
            onFileSelected={handleUpload}
            disabled={atCustomLimit}
            disabledReason={`You can have up to ${maxCustomThemes} custom themes — delete one first.`}
          />
        </div>
      </section>

      <MusicSection />

      <RealismCard />

      <section className="home-screen__section home-screen__preview">
        <h2>Preview</h2>
        <div className="board-wrapper board-wrapper--preview">
          <Board
            fen={PREVIEW_FEN}
            turn="w"
            checkedKingSquare={null}
            canMove={false}
            legalMovesFrom={() => []}
            onMove={() => false}
            boardOrientation="white"
          />
        </div>

        {selectedIsCustom && (
          <ThemeEditor
            theme={selectedTheme}
            onUpdate={(patch) => updateCustomTheme(selectedTheme.id, patch)}
            onDelete={() => deleteCustomTheme(selectedTheme.id)}
          />
        )}
      </section>
    </div>
  )
}

function ThemeEditor({ theme, onUpdate, onDelete }) {
  function swapColors() {
    onUpdate({ light: theme.dark, dark: theme.light })
  }

  return (
    <div className="theme-editor">
      <div className="theme-editor__row">
        <label className="theme-editor__label" htmlFor="theme-name">
          Name
        </label>
        <input
          id="theme-name"
          type="text"
          value={theme.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          maxLength={30}
        />
      </div>

      <div className="theme-editor__row theme-editor__mode-toggle">
        <button
          type="button"
          className={theme.mode === 'image' ? 'active' : ''}
          onClick={() => onUpdate({ mode: 'image' })}
          disabled={!theme.image}
        >
          Image
        </button>
        <button
          type="button"
          className={theme.mode === 'colors' ? 'active' : ''}
          onClick={() => onUpdate({ mode: 'colors' })}
        >
          Colors
        </button>
      </div>

      {theme.mode === 'image' ? (
        <div className="theme-editor__row">
          <label className="theme-editor__label" htmlFor="theme-opacity">
            Square opacity
          </label>
          <input
            id="theme-opacity"
            type="range"
            min="0"
            max="100"
            value={theme.opacity ?? 60}
            onChange={(e) => onUpdate({ opacity: Number(e.target.value) })}
          />
          <span className="theme-editor__value">{theme.opacity ?? 60}%</span>
        </div>
      ) : (
        <div className="theme-editor__row theme-editor__colors">
          <label>
            Light
            <input
              type="color"
              value={theme.light}
              onChange={(e) => onUpdate({ light: e.target.value })}
            />
          </label>
          <label>
            Dark
            <input
              type="color"
              value={theme.dark}
              onChange={(e) => onUpdate({ dark: e.target.value })}
            />
          </label>
          <button type="button" onClick={swapColors}>
            Swap
          </button>
        </div>
      )}

      <div className="theme-editor__row theme-editor__danger">
        <button type="button" className="theme-editor__delete" onClick={onDelete}>
          Delete this theme
        </button>
      </div>
    </div>
  )
}
