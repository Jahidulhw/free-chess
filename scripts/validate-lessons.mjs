#!/usr/bin/env node
// Replays every lesson in src/data/openings (and src/data/endgames, once it
// exists) with chess.js and fails on any illegal move or malformed FEN.
//
// Lesson schema (see the brief):
//   { id, type: "opening"|"endgame", tier, popularity, side, title, eco?,
//     intro?, line?: [{ move, why? }], branches?: [{ afterPly, line }],
//     fen?, goal?, moveLimit? }
//
// branches[].afterPly is the 0-based index of the last ply shared with the
// main `line`; the branch's own `line` replaces everything after that ply.

import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { Chess } from 'chess.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const dataDir = join(__dirname, '..', 'src', 'data')
const lessonDirs = ['openings', 'endgames'].filter((name) =>
  existsSync(join(dataDir, name)),
)

const errors = []
let lessonCount = 0

function loadLessons(dirName) {
  const dirPath = join(dataDir, dirName)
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

for (const dirName of lessonDirs) {
  for (const { file, lesson } of loadLessons(dirName)) {
    lessonCount += 1
    const context = `${file} (${lesson.id ?? 'no id'})`

    if (!lesson.id) errors.push(`${file}: missing "id"`)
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
  }
}

if (errors.length > 0) {
  console.error(`✗ ${errors.length} problem(s) found across ${lessonCount} lesson(s):\n`)
  for (const error of errors) console.error(`  - ${error}`)
  process.exit(1)
}

console.log(`✓ ${lessonCount} lesson(s) validated across ${lessonDirs.join(', ') || '(no lesson dirs found)'}`)
