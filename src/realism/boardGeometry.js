export const SQUARE_SIZE = 0.135
export const BOARD_SIZE = SQUARE_SIZE * 8
export const BOARD_THICKNESS = 0.012
export const BOARD_BASE_THICKNESS = 0.01

export function squareToRowCol(square) {
  const col = square.charCodeAt(0) - 97
  const row = 8 - Number(square[1])
  return { row, col }
}

export function squareLocalPosition(square, orientation) {
  const { row, col } = squareToRowCol(square)
  const sign = orientation === 'white' ? 1 : -1
  const x = sign * (col - 3.5) * SQUARE_SIZE
  const z = sign * (row - 3.5) * SQUARE_SIZE
  return [x, 0, z]
}

export function squareFromRowCol(row, col) {
  return String.fromCharCode(97 + col) + (8 - row)
}

export function parseFenBoard(fen) {
  const rows = fen.split(' ')[0].split('/')
  const board = {}
  rows.forEach((rowStr, rowIdx) => {
    let col = 0
    for (const ch of rowStr) {
      if (/\d/.test(ch)) {
        col += Number(ch)
      } else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b'
        const type = ch.toLowerCase()
        board[squareFromRowCol(rowIdx, col)] = { type, color }
        col += 1
      }
    }
  })
  return board
}
