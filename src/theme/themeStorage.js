import { DEFAULT_THEME_ID } from './presets'

const STORAGE_KEY = 'free-chess:theme:v1'

export function loadThemeState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { selectedThemeId: DEFAULT_THEME_ID, customThemes: [] }
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.customThemes)) {
      return { selectedThemeId: DEFAULT_THEME_ID, customThemes: [] }
    }
    return {
      selectedThemeId: parsed.selectedThemeId || DEFAULT_THEME_ID,
      customThemes: parsed.customThemes,
    }
  } catch {
    return { selectedThemeId: DEFAULT_THEME_ID, customThemes: [] }
  }
}

export function saveThemeState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
