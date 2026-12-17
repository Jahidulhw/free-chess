const STORAGE_KEY = 'free-chess:music:v1'

const DEFAULT_STATE = {
  playlist: [],
  currentTrackId: null,
  musicVolume: 70,
  shuffle: false,
  repeat: 'off',
}

export function loadMusicState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_STATE }
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.playlist)) return { ...DEFAULT_STATE }
    return { ...DEFAULT_STATE, ...parsed }
  } catch {
    return { ...DEFAULT_STATE }
  }
}

export function saveMusicState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
