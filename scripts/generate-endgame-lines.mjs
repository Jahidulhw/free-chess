#!/usr/bin/env node
// Generates `line`/`branches` for every position in the given endgame
// lesson JSON file(s), from the tablebase, and writes them back in place.
//
// Usage: node scripts/generate-endgame-lines.mjs src/data/endgames/foo.json [...]
//
// For each position ({ fen, side, goal, ... }) this plays out BOTH sides'
// moves by repeatedly taking the tablebase's own top-ranked move
// (`moves[0]`) at the current position — which, per the Lichess tablebase's
// own sort order, is simultaneously "the best move for whoever is to move"
// regardless of whether that's a winning, drawing, or losing mover. That
// single fact is what lets one loop generate my best moves AND the
// opponent's most stubborn defense: they're the same lookup.
//
// Stops when the goal is reached (checkmate; a promotion on a promote/
// win-material goal; a chess.js-detected draw on a draw goal) or after 20
// of my moves, whichever comes first.
//
// Also looks for the first point where the opponent has a plausible
// alternative defense (a different top-tablebase move that still keeps the
// same result for me) and generates up to 2 short branches from there.
//
// `why` text is NOT generated — add that by hand afterward. Any existing
// `line`/`branches` in the file are discarded and replaced.
//
// Reuses scripts/.tb-cache.json, the same cache validate-lessons.mjs reads.

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { Chess } from 'chess.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const tbCachePath = join(__dirname, '.tb-cache.json')

const TABLEBASE_URL = 'https://tablebase.lichess.ovh/standard'
const TABLEBASE_DELAY_MS = 150
const MAX_MY_MOVES = 20
const MAX_PLIES = 80

function loadCache() {
  if (!existsSync(tbCachePath)) return {}
  try {
    return JSON.parse(readFileSync(tbCachePath, 'utf8'))
  } catch {
    return {}
  }
}

const tbCache = loadCache()
let tbCacheDirty = false

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Retries on failure rather than silently treating a rate-limit or network
// blip as "no more moves" — that would quietly truncate a generated line.
async function queryTablebase(fen, attempt = 1) {
  if (tbCache[fen]) return tbCache[fen]
  await sleep(TABLEBASE_DELAY_MS)
  let response
  try {
    response = await fetch(`${TABLEBASE_URL}?fen=${encodeURIComponent(fen)}`)
  } catch (err) {
    if (attempt >= 5) {
      console.error(`  tablebase fetch failed after ${attempt} attempts for ${fen}: ${err.message}`)
      return null
    }
    console.error(`  tablebase fetch error (attempt ${attempt}), retrying: ${err.message}`)
    await sleep(TABLEBASE_DELAY_MS * attempt * 4)
    return queryTablebase(fen, attempt + 1)
  }
  if (!response.ok) {
    if (attempt >= 5) {
      console.error(`  tablebase request failed after ${attempt} attempts for ${fen}: HTTP ${response.status}`)
      return null
    }
    console.error(`  tablebase request HTTP ${response.status} (attempt ${attempt}), retrying: ${fen}`)
    await sleep(TABLEBASE_DELAY_MS * attempt * 4)
    return queryTablebase(fen, attempt + 1)
  }
  const data = await response.json()
  tbCache[fen] = data
  tbCacheDirty = true
  return data
}

function resultPreservesGoal(category, goal) {
  if (goal === 'draw') return category !== 'loss'
  return category === 'win' || category === 'cursed-win'
}

function isDrawnByRule(chess) {
  return chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial() || chess.isDraw()
}

// Plays best-move-for-the-mover autoplay from `chess`'s current position
// until the goal is reached or a cap is hit. Mutates `chess` in place.
async function autoplayBestLine(chess, startMover, side, goal, { collectRecords = false, myMoveCountStart = 0 } = {}) {
  const line = []
  const records = []
  let mover = startMover
  let myMoveCount = myMoveCountStart

  for (let i = 0; i < MAX_PLIES; i += 1) {
    if (chess.isGameOver()) break
    const fenBefore = chess.fen()
    // eslint-disable-next-line no-await-in-loop -- sequential by design, same as validate-lessons.mjs
    const data = await queryTablebase(fenBefore)
    if (!data || !Array.isArray(data.moves) || data.moves.length === 0) {
      console.error(`  autoplay stopped early (no tablebase data) at ply ${i} for ${fenBefore}`)
      break
    }

    const isMine = mover === side
    const chosen = data.moves[0]
    const result = chess.move(chosen.san)
    if (!result) break

    line.push({ move: result.san, isMine })
    if (collectRecords) records.push({ fenBefore, mover, isMine, moves: data.moves })
    if (isMine) myMoveCount += 1
    mover = mover === 'w' ? 'b' : 'w'

    if (chess.isCheckmate()) break
    if (isMine && /=[QRBN]/.test(result.san) && (goal === 'promote' || goal === 'win-material')) break
    if (goal === 'draw' && isDrawnByRule(chess)) break
    if (myMoveCount >= MAX_MY_MOVES) break
  }

  return { line, records }
}

async function generateBranches(records, side, goal) {
  const branches = []
  for (let i = 0; i < records.length && branches.length === 0; i += 1) {
    const rec = records[i]
    if (rec.isMine) continue // branches represent opponent alternatives

    const alternatives = rec.moves.slice(1).filter((m) => resultPreservesGoal(m.category, goal))
    const myMoveCountBefore = records.slice(0, i).filter((r) => r.isMine).length
    const nextMover = rec.mover === 'w' ? 'b' : 'w'

    for (const alt of alternatives.slice(0, 2)) {
      const branchChess = new Chess(rec.fenBefore)
      const altResult = branchChess.move(alt.san)
      if (!altResult) continue
      // eslint-disable-next-line no-await-in-loop -- sequential by design
      const { line: continuation } = await autoplayBestLine(branchChess, nextMover, side, goal, {
        myMoveCountStart: myMoveCountBefore,
      })
      branches.push({
        afterPly: i - 1,
        line: [{ move: altResult.san }, ...continuation.map((entry) => ({ move: entry.move }))],
      })
    }
  }
  return branches
}

async function generatePosition(position) {
  const { fen, side, goal } = position
  const chess = new Chess(fen)
  const startMover = chess.turn()
  const { line, records } = await autoplayBestLine(chess, startMover, side, goal, { collectRecords: true })
  const branches = await generateBranches(records, side, goal)

  return {
    line: line.map((entry) => ({ move: entry.move })),
    branches: branches.length > 0 ? branches : undefined,
  }
}

async function processFile(path) {
  const lesson = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(lesson.positions)) {
    console.error(`${path}: no "positions" array, skipping`)
    return
  }

  for (let i = 0; i < lesson.positions.length; i += 1) {
    const position = lesson.positions[i]
    console.log(`${path} — position ${i + 1}/${lesson.positions.length} (${position.fen})`)
    // eslint-disable-next-line no-await-in-loop -- sequential by design
    const { line, branches } = await generatePosition(position)
    const { fen, side, goal, moveLimit, hint, intro } = position
    const next = { fen, side, goal }
    if (moveLimit !== undefined) next.moveLimit = moveLimit
    if (intro !== undefined) next.intro = intro
    if (hint !== undefined) next.hint = hint
    next.line = line
    if (branches) next.branches = branches
    lesson.positions[i] = next
    console.log(`  → ${line.length} plies${branches ? `, ${branches.length} branch(es)` : ''}`)
  }

  writeFileSync(path, `${JSON.stringify(lesson, null, 2)}\n`)
}

async function main() {
  const files = process.argv.slice(2)
  if (files.length === 0) {
    console.error('Usage: node scripts/generate-endgame-lines.mjs <file.json> [...]')
    process.exitCode = 1
    return
  }
  for (const file of files) {
    // eslint-disable-next-line no-await-in-loop -- sequential by design
    await processFile(file)
  }
  if (tbCacheDirty) writeFileSync(tbCachePath, JSON.stringify(tbCache))
}

main().catch((err) => {
  console.error('FATAL', err)
  process.exitCode = 1
})
