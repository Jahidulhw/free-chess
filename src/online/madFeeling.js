// The Mad Labs feeling, local to this screen only. Each hit adds time (capped),
// it eases in over a few seconds and drifts back out at the end.
const ADD_MS = 20000
const MAX_MS = 60000
const RAMP_IN_MS = 3500
const FADE_OUT_MS = 6000

let start = 0
let until = 0

export function addMadHit(now = performance.now()) {
  if (now >= until) start = now
  until = Math.min(Math.max(until, now) + ADD_MS, now + MAX_MS)
}

export function clearMadFeeling() {
  start = until = 0
}

export function madIntensity(now = performance.now()) {
  if (now >= until) return 0
  const smooth = (x) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t) }
  return smooth((now - start) / RAMP_IN_MS) * smooth((until - now) / FADE_OUT_MS)
}
