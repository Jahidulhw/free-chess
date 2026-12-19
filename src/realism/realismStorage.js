const STORAGE_KEY = 'free-chess:realism:v1'
const touch = typeof window !== 'undefined' && window.matchMedia('(any-pointer: coarse)').matches

const DEFAULT_STATE = {
  enabled: false,
  quality: touch ? 'low' : 'medium',
  flicker: true,
  ambientVolume: 50,
  roomLightOn: false,
  mouseLook: 'locked', // 'locked' | 'drag'
  board2dVisible: true,
  board2dSize: 'medium', // 'small' | 'medium' | 'large'
  scaresEnabled: true,
  seatZoomT: touch ? 1 : 0, // 0 = natural seated view, 1 = near top-down
}

export function loadRealismState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_STATE }
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_STATE }
    return { ...DEFAULT_STATE, ...parsed }
  } catch {
    return { ...DEFAULT_STATE }
  }
}

export function saveRealismState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
