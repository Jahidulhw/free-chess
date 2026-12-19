import { LatheGeometry, Vector2 } from 'three'

// Classic Staunton-style silhouettes built as lathe profiles (radius, height
// pairs, bottom to top), revolved around the Y axis — this is what makes the
// pieces read as turned wood rather than stacked primitives.
const LATHE_SEGMENTS = 32

function lathe(points) {
  return new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    LATHE_SEGMENTS,
  )
}

// Every piece shares this foot/collar base.
const BASE = [
  [0, 0],
  [0.046, 0],
  [0.046, 0.005],
  [0.038, 0.013],
  [0.03, 0.015],
  [0.024, 0.021],
  [0.028, 0.025],
  [0.024, 0.028],
]

const PAWN_PROFILE = [
  ...BASE,
  [0.017, 0.044],
  [0.019, 0.05],
  [0.015, 0.054],
  [0.023, 0.06],
  [0.025, 0.066],
  [0.017, 0.073],
  [0.007, 0.077],
  [0, 0.08],
]

const ROOK_BODY_PROFILE = [
  ...BASE,
  [0.028, 0.03],
  [0.028, 0.058],
  [0.034, 0.06],
  [0.034, 0.066],
  [0, 0.066],
]

const BISHOP_PROFILE = [
  ...BASE,
  [0.019, 0.037],
  [0.025, 0.05],
  [0.017, 0.067],
  [0.027, 0.088],
  [0.021, 0.102],
  [0.011, 0.117],
  [0, 0.128],
]

const QUEEN_BODY_PROFILE = [
  ...BASE,
  [0.019, 0.042],
  [0.027, 0.058],
  [0.017, 0.078],
  [0.033, 0.102],
  [0.03, 0.112],
  [0.034, 0.118],
  [0, 0.118],
]

const KING_BODY_PROFILE = [
  ...BASE,
  [0.019, 0.042],
  [0.027, 0.06],
  [0.017, 0.082],
  [0.03, 0.105],
  [0.025, 0.124],
  [0.033, 0.14],
  [0.036, 0.146],
  [0, 0.146],
]

const KNIGHT_BASE_PROFILE = [...BASE, [0.028, 0.032], [0.03, 0.05], [0.026, 0.054]]

let cache = null
export function disposePieceGeometries() {
  if (!cache) return
  for (const geometry of Object.values(cache)) geometry.dispose()
  cache = null
}

export function pieceGeometries() {
  if (cache) return cache
  cache = {
    p: lathe(PAWN_PROFILE),
    rBody: lathe(ROOK_BODY_PROFILE),
    bBody: lathe(BISHOP_PROFILE),
    qBody: lathe(QUEEN_BODY_PROFILE),
    kBody: lathe(KING_BODY_PROFILE),
    nBase: lathe(KNIGHT_BASE_PROFILE),
  }
  return cache
}
