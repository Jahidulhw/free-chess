import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { PRESET_THEMES, DEFAULT_THEME_ID, MAX_CUSTOM_THEMES } from './presets'
import { resolveTheme } from './resolveTheme'
import { cropAndResizeImage } from './imageProcessing'
import { extractTwoColors } from './colorExtraction'
import { loadThemeState, saveThemeState } from './themeStorage'

const ThemeContext = createContext(null)

function makeId() {
  return `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function ThemeProvider({ children }) {
  const [{ selectedThemeId: initialSelectedId, customThemes: initialCustomThemes }] = useState(loadThemeState)
  const [selectedThemeId, setSelectedThemeId] = useState(initialSelectedId)
  const [customThemes, setCustomThemes] = useState(initialCustomThemes)
  const [storageWarning, setStorageWarning] = useState(null)

  useEffect(() => {
    const ok = saveThemeState({ selectedThemeId, customThemes })
    setStorageWarning(ok ? null : "Couldn't save your themes locally — storage may be full.")
  }, [selectedThemeId, customThemes])

  const allThemes = useMemo(() => [...PRESET_THEMES, ...customThemes], [customThemes])

  const selectedTheme = useMemo(
    () => allThemes.find((t) => t.id === selectedThemeId) || PRESET_THEMES[0],
    [allThemes, selectedThemeId],
  )

  const styles = useMemo(() => resolveTheme(selectedTheme), [selectedTheme])

  function selectTheme(id) {
    setSelectedThemeId(id)
  }

  async function addCustomThemeFromFile(file) {
    if (customThemes.length >= MAX_CUSTOM_THEMES) {
      throw new Error(`You can have up to ${MAX_CUSTOM_THEMES} custom themes — delete one first.`)
    }
    const image = await cropAndResizeImage(file)
    const { light, dark } = await extractTwoColors(image)
    const theme = {
      id: makeId(),
      name: `Custom ${customThemes.length + 1}`,
      kind: 'custom',
      mode: 'image',
      image,
      light,
      dark,
      opacity: 60,
    }
    setCustomThemes((prev) => [...prev, theme])
    setSelectedThemeId(theme.id)
    return theme
  }

  function updateCustomTheme(id, patch) {
    setCustomThemes((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }

  function deleteCustomTheme(id) {
    setCustomThemes((prev) => prev.filter((t) => t.id !== id))
    setSelectedThemeId((prev) => (prev === id ? DEFAULT_THEME_ID : prev))
  }

  const value = {
    themes: allThemes,
    presetThemes: PRESET_THEMES,
    customThemes,
    selectedThemeId,
    selectedTheme,
    styles,
    storageWarning,
    maxCustomThemes: MAX_CUSTOM_THEMES,
    selectTheme,
    addCustomThemeFromFile,
    updateCustomTheme,
    deleteCustomTheme,
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider')
  return ctx
}
