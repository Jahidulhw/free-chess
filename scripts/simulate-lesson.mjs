// Simulates the exact Learn/Practice logic from src/learn/useLesson.js
// (buildPlies + the scripted from/to/promotion matching in attemptMove)
// against real lesson data, without a browser. Always walks the MAIN line
// (not a random branch) and always plays the "correct" move, so this tests
// the happy path a real Learn/Practice session takes when the user follows
// the lesson — the same class of bug that would make a button do nothing.
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'

function buildPlies(lesson, entries) {
  const chess = lesson.fen ? new Chess(lesson.fen) : new Chess()
  const startTurn = chess.turn()
  return entries.map((entry, index) => {
    const moverIsStartColor = index % 2 === 0
    const mover = moverIsStartColor ? startTurn : startTurn === 'w' ? 'b' : 'w'
    const result = chess.move(entry.move)
    return {
      san: result.san,
      from: result.from,
      to: result.to,
      promotion: result.promotion,
      why: entry.why,
      isMine: mover === lesson.side,
    }
  })
}

function simulate(lesson, label) {
  const plies = buildPlies(lesson, lesson.line)
  // Replay with the object form {from,to,promotion}, exactly like attemptMove
  // does, on a fresh board — this is a distinct code path from a plain SAN
  // replay (ambiguous disambiguation, promotion piece selection).
  const chess = lesson.fen ? new Chess(lesson.fen) : new Chess()
  let currentPly = 0
  for (const ply of plies) {
    const result = chess.move({ from: ply.from, to: ply.to, promotion: ply.promotion })
    if (!result) {
      throw new Error(`${label}: object-form move failed at ply ${currentPly}: ${JSON.stringify(ply)}`)
    }
    currentPly += 1
  }
  const myMoveCount = plies.filter((p) => p.isMine).length
  const missingWhy = plies.filter((p) => p.isMine && !p.why).length
  if (currentPly !== plies.length) {
    throw new Error(`${label}: did not reach the end of the line (${currentPly}/${plies.length})`)
  }
  if (myMoveCount === 0) {
    throw new Error(`${label}: no "mine" plies at all — side/FEN turn mismatch?`)
  }
  if (missingWhy > 0) {
    throw new Error(`${label}: ${missingWhy} of my moves have no "why"`)
  }
  console.log(`  OK — ${label}: side=${lesson.side} goal=${lesson.goal} myMoves=${myMoveCount} totalPlies=${plies.length} boardOrientation=${lesson.side === 'w' ? 'white' : 'black'}`)
}

function mergeBranch(mainLine, branch) {
  return [...mainLine.slice(0, branch.afterPly + 1), ...branch.line]
}

function testEndgameFile(path) {
  const data = JSON.parse(readFileSync(path, 'utf8'))
  console.log(`=== ${path} (${data.title}) — category=${data.category} ===`)
  data.positions.forEach((position, i) => {
    const positionLesson = {
      id: `${data.id}-${i}`,
      type: 'endgame',
      title: data.title,
      intro: position.intro ?? (i === 0 ? data.intro : undefined),
      fen: position.fen,
      side: position.side,
      goal: position.goal,
      moveLimit: position.moveLimit,
      line: position.line,
      branches: position.branches,
    }
    simulate(positionLesson, `position ${i} (Learn)`)
    simulate(positionLesson, `position ${i} (Practice)`)
    ;(position.branches || []).forEach((branch, bIdx) => {
      simulate({ ...positionLesson, line: mergeBranch(position.line, branch) }, `position ${i} branch[${bIdx}] (Practice)`)
    })
  })
}

for (const path of process.argv.slice(2)) {
  testEndgameFile(path)
}
console.log('\nAll simulations passed.')
