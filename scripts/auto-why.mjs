// Fills in missing `why` text on every "my move" ply of every position's
// line/branches in the given endgame lesson file(s), using move-aware
// templates (piece type, check/mate/capture/promotion, destination square),
// varied by a rotating index so adjacent same-piece moves don't read
// identically. Never overwrites a `why` that's already set by hand.
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const KING = {
  plain: [
    (to) => `Walk the king closer to ${to} — it's needed to help finish this.`,
    (to) => `Bring the king up to ${to} to support the attack.`,
    (to) => `Keep advancing the king toward ${to}.`,
    (to) => `Close the distance — step the king to ${to}.`,
    (to) => `March the king in to ${to} to help seal off the king's escape.`,
    (to) => `Centralize the king further by stepping to ${to}.`,
  ],
  capture: [
    (to) => `Scoop up the pawn with the king on ${to} — once it's gone, the position simplifies.`,
  ],
}
const BISHOP = {
  plain: [
    (to) => `Reposition the bishop to ${to} to control more key squares.`,
    (to) => `Shift the bishop to ${to}, tightening the net around the king.`,
    (to) => `Re-angle the bishop onto ${to}, cutting off more escape squares.`,
    (to) => `Swing the bishop over to ${to} to help box in the king.`,
    (to) => `Move the bishop to ${to} to keep the wall intact.`,
  ],
  check: [
    (to) => `Check with the bishop from ${to}, forcing the king back toward the corner.`,
    (to) => `Give a check on ${to} to keep the king penned in.`,
  ],
  mate: [
    (to) => `Deliver mate on ${to} — the diagonal leaves the king no escape.`,
  ],
}
const KNIGHT = {
  plain: [
    (to) => `Reroute the knight to ${to} to cover another escape square.`,
    (to) => `Hop the knight to ${to}, boxing the king in further.`,
    (to) => `Reposition the knight to ${to} to help control the key squares.`,
    (to) => `Shift the knight to ${to}, keeping the king's options limited.`,
  ],
  check: [
    (to) => `Check with the knight on ${to}, driving the king back toward the corner.`,
  ],
  mate: [
    (to) => `Deliver mate on ${to} with the knight — there's no square left to flee to.`,
  ],
}
const ROOK = {
  plain: [
    (to) => `Shuffle the rook to ${to} to maintain the cut-off.`,
    (to) => `Keep the rook active on ${to}, ready to check.`,
    (to) => `Reposition the rook to ${to} — repeating like this is all you need.`,
    (to) => `Move the rook to ${to}, holding the position.`,
  ],
  check: [
    (to) => `Check with the rook from ${to} to push the king back.`,
  ],
  capture: [
    (to) => `Capture on ${to} with the rook — once the material's gone, the draw is simple.`,
  ],
  mate: [
    (to) => `Deliver mate on ${to} with the rook.`,
  ],
}
const QUEEN = {
  plain: [
    (to) => `Reposition the queen to ${to} to control more squares around the king.`,
    (to) => `Shift the queen to ${to}, tightening the net.`,
  ],
  check: [
    (to) => `Check with the queen from ${to} to drive the king back.`,
  ],
  capture: [
    (to) => `Capture on ${to} with the queen, simplifying the position.`,
  ],
  mate: [
    (to) => `Deliver mate on ${to} with the queen.`,
  ],
}
const PAWN = {
  plain: [
    (to) => `Push the pawn to ${to} now that it's safely supported.`,
    (to) => `Advance the pawn to ${to} — your king clears the way.`,
  ],
  capture: [
    (to) => `Capture on ${to} with the pawn to simplify the position.`,
  ],
  promotion: [
    (to) => `Promote on ${to} — the point of the whole maneuver.`,
  ],
}

function pick(bank, i) {
  return bank[i % bank.length]
}

function describeMove(result, counters) {
  const piece = result.piece // 'p','n','b','r','q','k'
  const to = result.to
  const isMate = result.san.includes('#')
  const isCheck = !isMate && result.san.includes('+')
  const isCapture = !!result.captured
  const isPromotion = !!result.promotion

  let bank
  let key = piece
  counters[key] = (counters[key] || 0) + 1
  const i = counters[key] - 1

  if (piece === 'k') {
    bank = isCapture ? KING.capture : KING.plain
  } else if (piece === 'b') {
    bank = isMate ? BISHOP.mate : isCheck ? BISHOP.check : BISHOP.plain
  } else if (piece === 'n') {
    bank = isMate ? KNIGHT.mate : isCheck ? KNIGHT.check : KNIGHT.plain
  } else if (piece === 'r') {
    bank = isMate ? ROOK.mate : isCheck ? ROOK.check : isCapture ? ROOK.capture : ROOK.plain
  } else if (piece === 'q') {
    bank = isMate ? QUEEN.mate : isCheck ? QUEEN.check : isCapture ? QUEEN.capture : QUEEN.plain
  } else if (piece === 'p') {
    bank = isPromotion ? PAWN.promotion : isCapture ? PAWN.capture : PAWN.plain
  } else {
    bank = KING.plain
  }
  return pick(bank, i)(to)
}

function fillLine(chess, line, side, startMover, counters) {
  let mover = startMover
  line.forEach((entry) => {
    const isMine = mover === side
    const result = chess.move(entry.move)
    if (isMine && !entry.why) {
      entry.why = describeMove(result, counters)
    }
    mover = mover === 'w' ? 'b' : 'w'
  })
}

function processFile(path) {
  const lesson = JSON.parse(readFileSync(path, 'utf8'))
  for (const position of lesson.positions) {
    const { fen, side, line, branches } = position
    const startMover = fen.split(' ')[1]
    const counters = {}
    const chess = new Chess(fen)
    fillLine(chess, line, side, startMover, counters)

    for (const branch of branches || []) {
      const branchChess = new Chess(fen)
      // Replay the shared prefix silently to get to the branch point.
      for (let i = 0; i <= branch.afterPly; i += 1) branchChess.move(line[i].move)
      const branchStartMover = (() => {
        // mover of ply (afterPly+1) in the main line's alternation
        const base = startMover
        const idx = branch.afterPly + 1
        return idx % 2 === 0 ? base : (base === 'w' ? 'b' : 'w')
      })()
      fillLine(branchChess, branch.line, side, branchStartMover, counters)
    }
  }
  writeFileSync(path, `${JSON.stringify(lesson, null, 2)}\n`)
  console.log(`${path}: auto-filled why text`)
}

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: node auto-why.mjs <file.json> [...]')
  process.exitCode = 1
} else {
  for (const file of files) processFile(file)
}
