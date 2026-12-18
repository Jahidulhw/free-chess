import { LatheGeometry, Vector2 } from 'three'
import { CHAIR_SEAT_HEIGHT } from './sceneConstants'

// A tall, thin, seated hooded silhouette — same lathe-profile technique as
// the chess pieces (pieceGeometry.js), just at human scale. Points are
// (radius, height) pairs, bottom to top, revolved around the Y axis.
const LATHE_SEGMENTS = 20

const ROBE_PROFILE = [
  [0, 0],
  [0.34, 0],
  [0.32, 0.06],
  [0.27, 0.16],
  [0.24, CHAIR_SEAT_HEIGHT],
  [0.22, 0.62],
  [0.19, 0.82],
  [0.155, 1.0],
  [0.12, 1.1],
  [0.07, 1.16],
  [0.055, 1.19],
]

let cache = null
export function botGeometries() {
  if (cache) return cache
  cache = {
    robe: new LatheGeometry(ROBE_PROFILE.map(([r, y]) => new Vector2(r, y)), LATHE_SEGMENTS),
  }
  return cache
}
