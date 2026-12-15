#!/usr/bin/env node
// Validates every lesson in src/data/openings and src/data/endgames.
//
// Lesson schema (see the brief):
//   { id, type: "opening"|"endgame", tier, popularity, side, title, eco?,
//     category?, tags?, intro?, allowOpponentBlunders?,
//     line?: [{ move, why? }], branches?: [{ afterPly, line }],
//     positions?: [{ fen, goal, moveLimit?, hint? }] }
//
// branches[].afterPly is the 0-based index of the last ply shared with the
// main `line`; the branch's own `line` replaces everything after that ply.
//
// Checks:
//  - chess.js replay of every line/branch (legal moves, valid FENs)
//  - no duplicate lesson ids, no two lessons sharing an identical main line
//  - every move of MY side (main line + branches) must not lose more than
//    100cp vs. Stockfish's best move at depth 16. Opponent moves get the
//    same check UNLESS the lesson sets allowOpponentBlunders: true.
//  - every endgame position with <=7 pieces must have its goal confirmed by
//    the Lichess tablebase (win for mate/promote/win-material, draw for draw)
//
// Stockfish evaluations and tablebase lookups are cached to
// scripts/.engine-cache.json / scripts/.tb-cache.json (gitignored) so
// re-running after adding a batch of lessons doesn't re-check content that
// hasn't changed.

import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { Chess } from 'chess.js'

// Captured before the Stockfish engine is ever require()'d: its Emscripten
// bundle nulls out the global `fetch` as part of its own Node-environment
// setup (to force fs-based asset loading instead), which would otherwise
// break the tablebase lookups below if they ran after engine creation.
const nodeFetch = globalThis.fetch.bind(globalThis)

const require = createRequire(import.meta.url)
const __dirname = dirname(fileURLToPath(import.meta.url))
const dataDir = join(__dirname, '..', 'src', 'data')
const engineCachePath = join(__dirname, '.engine-cache.json')
const tbCachePath = join(__dirname, '.tb-cache.json')

const SEARCH_DEPTH = 16
const CENTIPAWN_LOSS_THRESHOLD = 100
const MATE_SCORE_BASE = 100000
const TABLEBASE_URL = 'https://tablebase.lichess.ovh/standard'
const TABLEBASE_DELAY_MS = 150

const errors = []
let lessonCount = 0
let engineCallCount = 0
let tablebaseCallCount = 0

// ---------------------------------------------------------------------------
// File loading
// ---------------------------------------------------------------------------

function loadJsonCache(path) {
  if (!existsSync(path)) return {}
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return {}
  }
}

function saveJsonCache(path, data) {
  writeFileSync(path, JSON.stringify(data))
}

const engineCache = loadJsonCache(engineCachePath)
const tbCache = loadJsonCache(tbCachePath)
let engineCacheDirty = false
let tbCacheDirty = false

function loadLessons(dirName) {
  const dirPath = join(dataDir, dirName)
  if (!existsSync(dirPath)) return []
  return readdirSync(dirPath)
    .filter((file) => file.endsWith('.json'))
    .map((file) => {
      const fullPath = join(dirPath, file)
      try {
        return { file: join(dirName, file), lesson: JSON.parse(readFileSync(fullPath, 'utf8')) }
      } catch (err) {
        errors.push(`${join(dirName, file)}: failed to parse JSON — ${err.message}`)
        return null
      }
    })
    .filter(Boolean)
}

// ---------------------------------------------------------------------------
// chess.js replay
// ---------------------------------------------------------------------------

function replayLine(chess, line, label, context) {
  line.forEach((entry, index) => {
    if (!entry || typeof entry.move !== 'string') {
      errors.push(`${context}: ${label}[${index}] is missing a "move" string`)
      return
    }
    let result
    try {
      result = chess.move(entry.move)
    } catch {
      result = null
    }
    if (!result) {
      errors.push(
        `${context}: illegal move "${entry.move}" at ${label}[${index}] (position: ${chess.fen()})`,
      )
    }
  })
}

// ---------------------------------------------------------------------------
// Ply bookkeeping shared between the chess.js pass and the engine pass
// ---------------------------------------------------------------------------

function mergeBranch(mainLine, branch) {
  return [...mainLine.slice(0, branch.afterPly + 1), ...branch.line]
}

// Walks `entries` from `startFen`, yielding { fenBefore, san, isMine } for
// each ply, using the FEN's actual side-to-move rather than assuming White
// moves first (same generalization as useLesson.js on the client).
function* walkPlies(lesson, entries) {
  const chess = lesson.fen ? new Chess(lesson.fen) : new Chess()
  const startTurn = chess.turn()
  for (let index = 0; index < entries.length; index += 1) {
    const moverIsStartColor = index % 2 === 0
    const mover = moverIsStartColor ? startTurn : startTurn === 'w' ? 'b' : 'w'
    const fenBefore = chess.fen()
    const result = chess.move(entries[index].move)
    if (!result) return // already reported by replayLine
    yield { fenBefore, san: result.san, isMine: mover === lesson.side }
  }
}

// ---------------------------------------------------------------------------
// Stockfish (reuses the project's own vendored engine — see
// public/stockfish/package.json for the CJS override that makes require()
// work here despite the project being "type": "module").
// ---------------------------------------------------------------------------

function createEngine() {
  const enginePath = join(__dirname, '..', 'public', 'stockfish', 'stockfish-19-lite-single.js')
  const initEngine = require(enginePath)
  const engine = initEngine()

  let pending = null
  let resolveInit
  const initPromise = new Promise((resolve) => {
    resolveInit = resolve
  })

  function send(cmd) {
    setImmediate(() => engine.processCommand(cmd))
  }

  engine.listener = (line) => {
    if (typeof line !== 'string') return
    if (line === 'uciok') {
      send('isready')
    } else if (line === 'readyok') {
      resolveInit()
    } else if (line.startsWith('info') && line.includes(' score ')) {
      if (pending) pending.lastInfo = line
    } else if (line.startsWith('bestmove')) {
      if (pending) {
        const { resolve, lastInfo } = pending
        pending = null
        resolve({ bestmoveLine: line, infoLine: lastInfo })
      }
    }
  }
  send('uci')

  async function rawEvaluate(fen, depth) {
    await initPromise
    send(`position fen ${fen}`)
    return new Promise((resolve) => {
      pending = { resolve, lastInfo: null }
      send(`go depth ${depth}`)
    })
  }

  // Deliberately doesn't send the UCI "quit" command: Emscripten's exit
  // handling for that treats it as a real process exit and kills the whole
  // script immediately, before any code after engine.quit() can run. We
  // just stop using the engine and let main() exit the process itself once
  // everything (including the tablebase checks after this) is done.
  function quit() {}

  return { rawEvaluate, quit }
}

function parseEngineResult({ infoLine, bestmoveLine }) {
  let score = 0
  const scoreMatch = infoLine?.match(/score (cp|mate) (-?\d+)/)
  if (scoreMatch) {
    const [, kind, raw] = scoreMatch
    const n = Number(raw)
    score = kind === 'mate' ? Math.sign(n) * (MATE_SCORE_BASE - Math.min(Math.abs(n), 100)) : n
  }
  const bestMatch = bestmoveLine?.match(/bestmove (\S+)/)
  return { score, bestUci: bestMatch ? bestMatch[1] : null }
}

function bestMoveSan(fen, bestUci) {
  if (!bestUci || bestUci === '(none)') return null
  try {
    const probe = new Chess(fen)
    const result = probe.move({
      from: bestUci.slice(0, 2),
      to: bestUci.slice(2, 4),
      promotion: bestUci.length > 4 ? bestUci[4] : undefined,
    })
    return result?.san ?? null
  } catch {
    return null
  }
}

async function cachedEvaluate(engine, fen, depth) {
  const key = `${depth}|${fen}`
  if (engineCache[key]) return engineCache[key]
  engineCallCount += 1
  const raw = await engine.rawEvaluate(fen, depth)
  const parsed = parseEngineResult(raw)
  engineCache[key] = parsed
  engineCacheDirty = true
  return parsed
}

async function checkMoveQuality(engine, context, label, index, fenBefore, san) {
  // Checkmate ends the game, so Stockfish can't search the resulting
  // position (no legal moves) and would otherwise score it as a loss.
  // A mating move is by definition optimal — nothing to compare against.
  if (san.endsWith('#')) return
  const before = await cachedEvaluate(engine, fenBefore, SEARCH_DEPTH)
  const scratch = new Chess(fenBefore)
  scratch.move(san)
  const fenAfterMove = scratch.fen()
  const after = await cachedEvaluate(engine, fenAfterMove, SEARCH_DEPTH)
  const scoreAfterMoverPerspective = -after.score
  const centipawnLoss = before.score - scoreAfterMoverPerspective
  if (centipawnLoss > CENTIPAWN_LOSS_THRESHOLD) {
    const better = bestMoveSan(fenBefore, before.bestUci)
    const betterText = better ? `, engine prefers ${better}` : ''
    errors.push(
      `${context}: ${label}[${index}] "${san}" loses ~${Math.round(centipawnLoss)}cp${betterText} (fen: ${fenBefore})`,
    )
  }
}

// ---------------------------------------------------------------------------
// Tablebase
// ---------------------------------------------------------------------------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function countPieces(fen) {
  return fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length
}

function invertCategory(category) {
  switch (category) {
    case 'win':
      return 'loss'
    case 'loss':
      return 'win'
    case 'cursed-win':
      return 'blessed-loss'
    case 'blessed-loss':
      return 'cursed-win'
    default:
      return category
  }
}

async function queryTablebase(fen) {
  if (tbCache[fen]) return tbCache[fen]
  tablebaseCallCount += 1
  await sleep(TABLEBASE_DELAY_MS)
  try {
    const response = await nodeFetch(`${TABLEBASE_URL}?fen=${encodeURIComponent(fen)}`)
    if (!response.ok) return null
    const data = await response.json()
    tbCache[fen] = data
    tbCacheDirty = true
    return data
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const openingLessons = loadLessons('openings')
  const endgameLessons = loadLessons('endgames')
  lessonCount = openingLessons.length + endgameLessons.length

  // --- structural + chess.js replay -----------------------------------
  const seenIds = new Map()
  const seenMainLines = new Map()

  for (const { file, lesson } of [...openingLessons, ...endgameLessons]) {
    const context = `${file} (${lesson.id ?? 'no id'})`

    if (!lesson.id) {
      errors.push(`${file}: missing "id"`)
    } else if (seenIds.has(lesson.id)) {
      errors.push(`${context}: duplicate id, also used by ${seenIds.get(lesson.id)}`)
    } else {
      seenIds.set(lesson.id, file)
    }

    if (lesson.type !== 'opening' && lesson.type !== 'endgame') {
      errors.push(`${context}: "type" must be "opening" or "endgame", got ${JSON.stringify(lesson.type)}`)
    }

    if (lesson.fen) {
      try {
        new Chess(lesson.fen)
      } catch (err) {
        errors.push(`${context}: invalid FEN "${lesson.fen}" — ${err.message}`)
      }
    }

    if (Array.isArray(lesson.line)) {
      const chess = lesson.fen ? new Chess(lesson.fen) : new Chess()
      replayLine(chess, lesson.line, 'line', context)

      const lineKey = JSON.stringify(lesson.line.map((entry) => entry.move))
      if (seenMainLines.has(lineKey)) {
        errors.push(`${context}: main line is identical to ${seenMainLines.get(lineKey)}`)
      } else {
        seenMainLines.set(lineKey, file)
      }
    } else if (lesson.type === 'opening') {
      errors.push(`${context}: opening lessons need a "line" array`)
    }

    if (Array.isArray(lesson.branches) && Array.isArray(lesson.line)) {
      lesson.branches.forEach((branch, branchIndex) => {
        const branchContext = `${context} branch[${branchIndex}]`
        if (!Number.isInteger(branch.afterPly) || branch.afterPly < 0 || branch.afterPly >= lesson.line.length) {
          errors.push(
            `${branchContext}: "afterPly" (${branch.afterPly}) must be a valid index into the main line (0-${lesson.line.length - 1})`,
          )
          return
        }
        if (!Array.isArray(branch.line)) {
          errors.push(`${branchContext}: missing "line" array`)
          return
        }
        const chess = lesson.fen ? new Chess(lesson.fen) : new Chess()
        const sharedPlies = lesson.line.slice(0, branch.afterPly + 1)
        replayLine(chess, sharedPlies, 'shared line', branchContext)
        replayLine(chess, branch.line, 'branch line', branchContext)
      })
    }

    if (lesson.type === 'endgame') {
      if (!Array.isArray(lesson.positions) || lesson.positions.length === 0) {
        errors.push(`${context}: endgame lessons need a non-empty "positions" array`)
      } else {
        lesson.positions.forEach((position, index) => {
          if (!position.fen) {
            errors.push(`${context}: positions[${index}] missing "fen"`)
            return
          }
          try {
            new Chess(position.fen)
          } catch (err) {
            errors.push(`${context}: positions[${index}] invalid FEN "${position.fen}" — ${err.message}`)
            return
          }
          if (!['mate', 'promote', 'win-material', 'draw'].includes(position.goal)) {
            errors.push(`${context}: positions[${index}] has an unrecognized goal "${position.goal}"`)
          }
        })
      }
    }
  }

  // --- Stockfish move-quality check (openings only) --------------------
  const soundOpenings = openingLessons.filter(({ lesson }) => Array.isArray(lesson.line))
  if (soundOpenings.length > 0) {
    const engine = createEngine()
    for (const { file, lesson } of soundOpenings) {
      const context = `${file} (${lesson.id ?? 'no id'})`
      const lines = [
        { label: 'line', entries: lesson.line },
        ...(lesson.branches ?? []).map((branch, i) => ({
          label: `branch[${i}]`,
          entries: mergeBranch(lesson.line, branch),
        })),
      ]
      for (const { label, entries } of lines) {
        let plyIndex = 0
        for (const ply of walkPlies(lesson, entries)) {
          const shouldCheck = ply.isMine || !lesson.allowOpponentBlunders
          if (shouldCheck) {
            // eslint-disable-next-line no-await-in-loop -- sequential by design, see module docstring
            await checkMoveQuality(engine, context, label, plyIndex, ply.fenBefore, ply.san)
          }
          plyIndex += 1
        }
      }
    }
    engine.quit()
  }

  // --- Tablebase endgame verification -----------------------------------
  for (const { file, lesson } of endgameLessons) {
    if (!Array.isArray(lesson.positions)) continue
    const context = `${file} (${lesson.id ?? 'no id'})`
    for (let index = 0; index < lesson.positions.length; index += 1) {
      const position = lesson.positions[index]
      if (!position.fen || countPieces(position.fen) > 7) continue
      // eslint-disable-next-line no-await-in-loop -- sequential by design, see module docstring
      const data = await queryTablebase(position.fen)
      if (!data) {
        errors.push(`${context}: positions[${index}]: tablebase request failed for ${position.fen}`)
        continue
      }
      const fenTurn = position.fen.split(' ')[1]
      const myCategory = fenTurn === lesson.side ? data.category : invertCategory(data.category)
      const isDrawGoal = position.goal === 'draw'
      const ok = isDrawGoal ? myCategory === 'draw' : myCategory === 'win'
      if (!ok) {
        errors.push(
          `${context}: positions[${index}]: tablebase category is "${data.category}" (mine: "${myCategory}") which doesn't confirm goal "${position.goal}" — fen: ${position.fen}`,
        )
      }
    }
  }

  if (engineCacheDirty) saveJsonCache(engineCachePath, engineCache)
  if (tbCacheDirty) saveJsonCache(tbCachePath, tbCache)

  if (errors.length > 0) {
    console.error(`✗ ${errors.length} problem(s) found across ${lessonCount} lesson(s):\n`)
    for (const error of errors) console.error(`  - ${error}`)
    process.exitCode = 1
    return
  }

  console.log(
    `✓ ${lessonCount} lesson(s) validated (${openingLessons.length} openings, ${endgameLessons.length} endgames). ` +
      `${engineCallCount} new engine eval(s), ${tablebaseCallCount} new tablebase lookup(s).`,
  )
}

// The vendored Stockfish engine's async WASM plumbing doesn't always keep
// the event loop alive on its own, which can let Node exit before a pending
// evaluation's callback ever fires. An explicit keep-alive handle guarantees
// we only exit once main() actually finishes.
const keepAlive = setInterval(() => {}, 1 << 30)

main()
  .catch((err) => {
    console.error('FATAL', err)
    process.exitCode = 1
  })
  .finally(() => {
    clearInterval(keepAlive)
    // The engine instance (if any) is never cleanly shut down — see quit()
    // above — so we exit explicitly rather than hoping the process notices
    // there's nothing left to do.
    process.exit(process.exitCode ?? 0)
  })
