import {
  ROOM_WIDTH,
  ROOM_DEPTH,
  TABLE_CENTER_X,
  TABLE_CENTER_Z,
  TABLE_COLLISION_HALF,
  CHAIR_NEAR_POSITION,
  CHAIR_FAR_POSITION,
  CHAIR_COLLISION_HALF,
  WALK_MARGIN,
  RADIO_POSITION,
  RADIO_COLLISION_HALF,
} from './sceneConstants'

// The one set of walking rules for the room, shared by every way a body
// moves in it: keyboard walking (with either mouse-look mode), standing up
// from the chair, and the other player's avatar in online games.

export const ROOM_HALF_W = ROOM_WIDTH / 2 - WALK_MARGIN
export const ROOM_HALF_D = ROOM_DEPTH / 2 - WALK_MARGIN

// Solid things you can't walk through: [centerX, centerZ, halfSize] squares.
export const COLLIDERS = [
  [TABLE_CENTER_X, TABLE_CENTER_Z, TABLE_COLLISION_HALF],
  [CHAIR_NEAR_POSITION[0], CHAIR_NEAR_POSITION[2], CHAIR_COLLISION_HALF],
  [CHAIR_FAR_POSITION[0], CHAIR_FAR_POSITION[2], CHAIR_COLLISION_HALF],
  [RADIO_POSITION[0], RADIO_POSITION[2], RADIO_COLLISION_HALF],
]

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export function clampToRoom(x, z) {
  return { x: clamp(x, -ROOM_HALF_W, ROOM_HALF_W), z: clamp(z, -ROOM_HALF_D, ROOM_HALF_D) }
}

function insideCollider(x, z, [cx, cz, half]) {
  return Math.abs(x - cx) < half && Math.abs(z - cz) < half
}

// Puts any point in a legal spot: inside the walls and outside every
// collider, pushed out along whichever side is nearest. Then clamped to
// the room again, in case the push went toward a wall.
export function resolvePosition(x, z) {
  let p = clampToRoom(x, z)
  for (const c of COLLIDERS) {
    if (!insideCollider(p.x, p.z, c)) continue
    const [cx, cz, half] = c
    const dx = p.x - cx
    const dz = p.z - cz
    if (half - Math.abs(dx) < half - Math.abs(dz)) p.x = cx + Math.sign(dx || 1) * half
    else p.z = cz + Math.sign(dz || 1) * half
    p = clampToRoom(p.x, p.z)
  }
  return p
}

// One movement step from (curX, curZ) toward (nextX, nextZ). Walls clamp;
// colliders are resolved one axis at a time so you slide along them
// instead of stopping dead. Starting inside a collider (which shouldn't
// happen) first pushes you out of it, so nothing can be walked through.
export function stepWithCollision(curX, curZ, nextX, nextZ) {
  const start = resolvePosition(curX, curZ)
  let { x, z } = clampToRoom(nextX, nextZ)
  for (const [cx, cz, half] of COLLIDERS) {
    if (Math.abs(x - cx) < half && Math.abs(start.z - cz) < half) x = start.x
    if (Math.abs(z - cz) < half && Math.abs(x - cx) < half) z = start.z
  }
  return resolvePosition(x, z)
}
