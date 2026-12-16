const TABLEBASE_URL = 'https://tablebase.lichess.ovh/standard'
const STORAGE_KEY = 'free-chess-tablebase-cache-v1'
const MAX_CACHED_ENTRIES = 500

const memoryCache = new Map()
let storageCache = null

function loadStorageCache() {
  if (storageCache) return storageCache
  storageCache = {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) storageCache = JSON.parse(raw)
  } catch {
    storageCache = {}
  }
  return storageCache
}

function saveToStorage(fen, data) {
  try {
    const cache = loadStorageCache()
    if (Object.keys(cache).length >= MAX_CACHED_ENTRIES) {
      // Simple cap: drop everything rather than track real LRU order.
      storageCache = {}
    }
    storageCache[fen] = data
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storageCache))
  } catch {
    // localStorage unavailable or full — in-memory cache still works for this session.
  }
}

// Only positions with this many pieces or fewer are covered by the Lichess
// tablebase (syzygy 7-piece tables).
export function countPieces(fen) {
  const board = fen.split(' ')[0]
  return board.replace(/[^a-zA-Z]/g, '').length
}

export function isTablebaseEligible(fen) {
  return countPieces(fen) <= 7
}

// Returns the parsed tablebase response for `fen`, or null if the position
// isn't covered, the request fails, or we're offline — callers should
// degrade gracefully rather than block on this.
export async function queryTablebase(fen) {
  if (!isTablebaseEligible(fen)) return null
  if (memoryCache.has(fen)) return memoryCache.get(fen)

  const cached = loadStorageCache()[fen]
  if (cached) {
    memoryCache.set(fen, cached)
    return cached
  }

  try {
    const response = await fetch(`${TABLEBASE_URL}?fen=${encodeURIComponent(fen)}`)
    if (!response.ok) return null
    const data = await response.json()
    memoryCache.set(fen, data)
    saveToStorage(fen, data)
    return data
  } catch {
    return null
  }
}

// The tablebase reports `category` from the perspective of the side to move
// in the queried FEN. `invertCategory` flips it to the other side's view.
export function invertCategory(category) {
  switch (category) {
    case 'win':
      return 'loss'
    case 'loss':
      return 'win'
    case 'cursed-win':
      return 'blessed-loss'
    case 'blessed-loss':
      return 'cursed-win'
    default:
      return category // 'draw' and anything unrecognized stay as-is
  }
}

// Whether `myCategory` (already from my own perspective — see invertCategory
// above) still satisfies a lesson position's goal. Shared by the live
// drill (useEndgameDrill) and the Learn/Practice divergence check
// (useLesson), so "did I just throw away the win/draw" means the same
// thing in both places.
export function resultPreservesGoal(myCategory, goal) {
  if (goal === 'draw') return myCategory !== 'loss'
  return myCategory === 'win' || myCategory === 'cursed-win'
}
