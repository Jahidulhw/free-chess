export const ROOM_WIDTH = 5.5
export const ROOM_DEPTH = 6.5
export const ROOM_HEIGHT = 3

export const TABLE_CENTER_X = 0
export const TABLE_CENTER_Z = -0.4
export const TABLE_TOP_Y = 0.78
export const TABLE_SIZE = 1.5
export const TABLE_COLLISION_HALF = 0.95 // a bit larger than the visual table so you stop before bumping it

export const BOARD_GROUP_POSITION = [TABLE_CENTER_X, TABLE_TOP_Y + 0.005, TABLE_CENTER_Z]

export const EYE_HEIGHT = 1.55
export const WALK_MARGIN = 0.35

export const WALK_SPAWN_POSITION = [0, EYE_HEIGHT, 1.9]
// Aimed so the crosshair starts resting right on the board's center,
// before the player ever touches the mouse.
export const WALK_SPAWN_PITCH = -Math.atan(
  (EYE_HEIGHT - TABLE_TOP_Y) / (WALK_SPAWN_POSITION[2] - TABLE_CENTER_Z),
)
