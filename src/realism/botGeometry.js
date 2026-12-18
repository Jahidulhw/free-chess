import { LatheGeometry, Vector2 } from 'three'
import { CHAIR_SEAT_HEIGHT } from './sceneConstants'

// A tall, gaunt, seated figure — same lathe-profile technique as the chess
// pieces (pieceGeometry.js), just at human scale. Points are (radius,
// height) pairs, bottom to top, revolved around the Y axis.
const LATHE_SEGMENTS_HIGH = 20
const LATHE_SEGMENTS_LOW = 12

// Taller and narrower than a normal torso — "gaunt, too-tall" — tapering to
// a thin neck.
const ROBE_PROFILE = [
  [0, 0],
  [0.32, 0],
  [0.3, 0.06],
  [0.25, 0.16],
  [0.21, CHAIR_SEAT_HEIGHT],
  [0.185, 0.64],
  [0.155, 0.88],
  [0.12, 1.08],
  [0.075, 1.2],
  [0.045, 1.26],
  [0.04, 1.3],
]

// Deterministic pseudo-random in [0,1), seeded by index — gives fixed,
// reproducible jaggedness (hair/teeth/tatters) without a real RNG at
// module scope.
function hash(i) {
  const x = Math.sin(i * 12.9898 + 4.1414) * 43758.5453
  return x - Math.floor(x)
}

// Ragged hem fragments around the bottom of the coat: short, narrow,
// triangular shards (low-segment cones) at irregular angles/lengths.
function buildTatters(count) {
  const out = []
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + hash(i) * 0.4
    out.push({
      angle,
      length: 0.08 + hash(i + 50) * 0.1,
      tilt: (hash(i + 100) - 0.5) * 0.5,
      radius: 0.3 + hash(i + 150) * 0.03,
    })
  }
  return out
}

// Wild hair strands poking out from under the hat, around the head.
function buildHairStrands(count) {
  const out = []
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + hash(i + 7) * 0.5
    out.push({
      angle,
      length: 0.09 + hash(i + 60) * 0.1,
      outward: 0.6 + hash(i + 90) * 0.5,
      tilt: (hash(i + 20) - 0.5) * 0.6,
    })
  }
  return out
}

// Long, thin, jagged teeth packed along a too-wide grin.
function buildTeeth(count) {
  const out = []
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1)
    const x = (t - 0.5) * 0.17
    const upper = i % 2 === 0
    out.push({
      x,
      upper,
      length: 0.018 + hash(i + 30) * 0.014,
      jitter: (hash(i + 40) - 0.5) * 0.006,
    })
  }
  return out
}

const geometryCache = {}

export function botGeometries(quality = 'high') {
  const low = quality === 'low'
  const key = low ? 'low' : 'high'
  if (geometryCache[key]) return geometryCache[key]

  const latheSegments = low ? LATHE_SEGMENTS_LOW : LATHE_SEGMENTS_HIGH
  const geo = {
    robe: new LatheGeometry(ROBE_PROFILE.map(([r, y]) => new Vector2(r, y)), latheSegments),
    tatters: buildTatters(low ? 5 : 9),
    hair: low ? [] : buildHairStrands(8),
    teeth: buildTeeth(low ? 7 : 11),
  }
  geometryCache[key] = geo
  return geo
}
