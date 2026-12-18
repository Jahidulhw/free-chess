export const ROOM_WIDTH = 5.5
export const ROOM_DEPTH = 6.5
export const ROOM_HEIGHT = 3

export const TABLE_CENTER_X = 0
export const TABLE_CENTER_Z = -0.4
export const TABLE_TOP_Y = 0.78 // top face of the table slab itself
export const TABLE_SIZE = 1.5
export const TABLE_COLLISION_HALF = 0.95 // a bit larger than the visual table so you stop before bumping it

// The rim/lip sits flush on top of the table slab (its own layer, not
// coplanar with the slab's top face) — this is the surface the board
// actually rests on, so nothing downstream needs to improvise an offset.
export const TABLE_RIM_HEIGHT = 0.012
export const TABLE_PLAY_SURFACE_Y = TABLE_TOP_Y + TABLE_RIM_HEIGHT

export const BOARD_GROUP_POSITION = [TABLE_CENTER_X, TABLE_PLAY_SURFACE_Y, TABLE_CENTER_Z]

// Wall-mounted light switch, placed on the right wall near the spawn point.
export const LIGHT_SWITCH_X = ROOM_WIDTH / 2
export const LIGHT_SWITCH_Y = 1.3
export const LIGHT_SWITCH_Z = 1.5
export const LIGHT_SWITCH_HALF_HEIGHT = 0.06
export const LIGHT_SWITCH_HALF_DEPTH = 0.05

export const EYE_HEIGHT = 1.55
export const WALK_MARGIN = 0.35

export const WALK_SPAWN_POSITION = [0, EYE_HEIGHT, 1.9]
// Aimed so the crosshair starts resting right on the board's center,
// before the player ever touches the mouse.
export const WALK_SPAWN_PITCH = -Math.atan(
  (EYE_HEIGHT - TABLE_PLAY_SURFACE_Y) / (WALK_SPAWN_POSITION[2] - TABLE_CENTER_Z),
)
