// Only the local player's exhale adds a hit. One level wears off every ten
// seconds, with a quieter tail for the last level.
const STEP_MS = 10000
const MAX_LEVEL = 6
let lastHit = -Infinity
let level = 0
let previous = 0
let side = 1
let ambushDelay = 0

function smooth(x) {
  const t = Math.min(Math.max(x, 0), 1)
  return t * t * (3 - 2 * t)
}

export function madLevel(now = performance.now()) {
  return Math.max(0, level - Math.floor((now - lastHit) / STEP_MS))
}

export function addMadHit(now = performance.now()) {
  previous = madIntensity(now)
  level = Math.min(MAX_LEVEL, madLevel(now) + 1)
  lastHit = now
  side = Math.random() < .5 ? -1 : 1
  ambushDelay = 850 + Math.random() * 500
}

export function clearMadFeeling() {
  lastHit = -Infinity
  level = previous = 0
}

// Also used for mouse sensitivity, so keep this in [0, 1].
export function madIntensity(now = performance.now()) {
  const age = now - lastHit
  const remaining = (level + 1) * STEP_MS - age
  if (remaining <= 0) return 0
  const target = Math.sqrt(Math.min(level, remaining / STEP_MS) / MAX_LEVEL)
  return previous + (target - previous) * smooth(age / 700)
}

export function madPulse(now) {
  const age = now - lastHit
  return smooth(age / 220) * (1 - smooth((age - 220) / 1650))
}

export function madHaunt(now) {
  const stage = madLevel(now)
  if (stage < 3) return null
  const age = now - lastHit
  const period = 7200 - (level - 4) * 900
  const cycle = Math.floor(age / period)
  const phase = age % period
  return {
    stage, phase,
    side: cycle % 2 ? -side : side,
    dread: smooth(age / 650) * smooth(((level - 2) * STEP_MS - age) / 1800),
    jumpAge: stage >= 4 ? phase - ambushDelay : -1,
  }
}
