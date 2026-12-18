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

// The two chairs flanking the table. `facing` is the direction a seated
// person looks (0 = toward +z) — see the `Chair` component in RealismRoom.
// The near chair (spawn side) is always the player's: the board's own layout
// already re-orients around the player's chosen color (squareLocalPosition
// in boardGeometry.js), so the player's pieces are always nearest this
// chair regardless of which color they're playing. The far chair is
// therefore always the bot's seat.
export const CHAIR_NEAR_POSITION = [0, 0, 1.55]
export const CHAIR_NEAR_FACING = Math.PI
export const CHAIR_FAR_POSITION = [0, 0, -2.4]
export const CHAIR_FAR_FACING = 0
export const CHAIR_SEAT_HEIGHT = 0.475

export const BOT_POSITION = CHAIR_FAR_POSITION

// Proximity (in the floor plane) within which the "E to sit" hint appears
// and E actually sits the player down.
export const SEAT_PROXIMITY = 0.9

export const SEAT_EYE_HEIGHT = 0.95
// Nudged a bit closer to the table than the bare chair position — like
// having pulled the chair in — for a better seated view of the board.
export const SEAT_POSITION = [0, SEAT_EYE_HEIGHT, CHAIR_NEAR_POSITION[2] - 0.35]
export const SEAT_YAW = 0
export const SEAT_PITCH = -Math.atan(
  (SEAT_EYE_HEIGHT - TABLE_PLAY_SURFACE_Y) / (SEAT_POSITION[2] - TABLE_CENTER_Z),
)
// How far the seated look can stray from SEAT_YAW/SEAT_PITCH — "mouse looks
// around within a limited range" instead of a free spin while seated.
export const SEAT_YAW_RANGE = Math.PI / 3
export const SEAT_PITCH_MIN = SEAT_PITCH - 0.55
export const SEAT_PITCH_MAX = SEAT_PITCH + 0.5

export const SIT_TRANSITION_SECONDS = 0.4
