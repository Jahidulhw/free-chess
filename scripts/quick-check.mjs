// Lightweight structural check (no tablebase calls): confirms side/line
// presence and that every line/branch replays as legal chess.js moves.
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'

function replay(fen, entries, label) {
  const chess = new Chess(fen)
  for (const entry of entries) {
    const result = chess.move(entry.move)
    if (!result) throw new Error(`${label}: illegal move "${entry.move}" at ${chess.fen()}`)
  }
}

for (const path of process.argv.slice(2)) {
  const lesson = JSON.parse(readFileSync(path, 'utf8'))
  let ok = true
  lesson.positions.forEach((position, i) => {
    const label = `${path} positions[${i}]`
    if (position.side !== 'w' && position.side !== 'b') {
      console.error(`${label}: bad side ${position.side}`)
      ok = false
    }
    if (!Array.isArray(position.line) || position.line.length === 0) {
      console.error(`${label}: missing line`)
      ok = false
    }
    try {
      replay(position.fen, position.line, `${label} line`)
      for (const branch of position.branches || []) {
        const shared = position.line.slice(0, branch.afterPly + 1)
        replay(position.fen, [...shared, ...branch.line], `${label} branch`)
      }
    } catch (err) {
      console.error(err.message)
      ok = false
    }
  })
  console.log(`${path}: ${ok ? 'OK' : 'FAILED'}`)
}
