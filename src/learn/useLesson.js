import { useCallback, useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { useChessGame } from '../game/useChessGame'

const OPPONENT_MOVE_DELAY_MS = 550
const FEEDBACK_FLASH_MS = 450
const MAX_MISSES = 3
const HINT_ARROW_AFTER_MISSES = 2

function mergeBranch(mainLine, branch) {
  return [...mainLine.slice(0, branch.afterPly + 1), ...branch.line]
}

// Picks the main line or one of the lesson's branches with equal
// probability, so repeated practice attempts exercise opponent deviations.
function pickLineEntries(lesson) {
  const candidates = [lesson.line, ...(lesson.branches ?? []).map((branch) => mergeBranch(lesson.line, branch))]
  return candidates[Math.floor(Math.random() * candidates.length)]
}

// Replays the SAN line on a scratch board (starting from the lesson's `fen`
// when given) to resolve each move to from/to/promotion, since that's what
// we compare the player's drag/click against.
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

export function useLesson(lesson, mode) {
  const {
    fen,
    turn,
    checkedKingSquare,
    history,
    move,
    legalMovesFrom,
    reset,
    load,
  } = useChessGame(lesson.fen)
  const [attemptSeed, setAttemptSeed] = useState(0)
  const [currentPly, setCurrentPly] = useState(0)
  const [missCount, setMissCount] = useState(0)
  const [hintLevel, setHintLevel] = useState(0) // 0 none, 1 arrow, 2 revealed
  const [feedback, setFeedback] = useState(null) // 'correct' | 'wrong' | null, transient
  const [lineStatus, setLineStatus] = useState('playing') // 'playing' | 'failed'

  // eslint-disable-next-line react-hooks/exhaustive-deps -- attemptSeed is a re-pick trigger, not read in the body
  const plies = useMemo(() => buildPlies(lesson, pickLineEntries(lesson)), [lesson, attemptSeed])

  const restart = useCallback(() => {
    if (lesson.fen) load(lesson.fen)
    else reset()
    setCurrentPly(0)
    setMissCount(0)
    setHintLevel(0)
    setFeedback(null)
    setLineStatus('playing')
    setAttemptSeed((seed) => seed + 1)
  }, [lesson.fen, reset, load])

  const registerMiss = useCallback(() => {
    setFeedback('wrong')
    setTimeout(() => setFeedback(null), FEEDBACK_FLASH_MS)
    if (mode !== 'practice') return
    setMissCount((prev) => {
      const next = prev + 1
      if (next >= MAX_MISSES) {
        setHintLevel(2)
        setLineStatus('failed')
      } else if (next >= HINT_ARROW_AFTER_MISSES) {
        setHintLevel(1)
      }
      return next
    })
  }, [mode])

  // Auto-plays the opponent's half of the scripted line after a short delay.
  useEffect(() => {
    if (lineStatus !== 'playing') return
    const ply = plies[currentPly]
    if (!ply || ply.isMine) return
    const timer = setTimeout(() => {
      move({ from: ply.from, to: ply.to, promotion: ply.promotion })
      setCurrentPly((p) => p + 1)
      setMissCount(0)
      setHintLevel(0)
    }, OPPONENT_MOVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [currentPly, lineStatus, plies, move])

  const attemptMove = useCallback(
    ({ from, to, promotion }) => {
      if (lineStatus !== 'playing') return false

      const ply = plies[currentPly]
      if (!ply || !ply.isMine) return false

      const matches = ply.from === from && ply.to === to && (!ply.promotion || ply.promotion === promotion)
      if (matches) {
        move({ from, to, promotion })
        setFeedback('correct')
        setTimeout(() => setFeedback(null), FEEDBACK_FLASH_MS)
        setCurrentPly((p) => p + 1)
        setMissCount(0)
        setHintLevel(0)
        return true
      }

      registerMiss()
      return false
    },
    [lineStatus, registerMiss, plies, currentPly, move],
  )

  const currentPlyData = plies[currentPly] ?? null

  const status = lineStatus === 'failed' ? 'failed' : currentPlyData ? 'playing' : 'complete'
  const canMove = status === 'playing' && Boolean(currentPlyData?.isMine)
  const showArrow = canMove && (mode === 'learn' || hintLevel >= 1)
  const arrows = showArrow
    ? [{ startSquare: currentPlyData.from, endSquare: currentPlyData.to, color: 'rgb(46, 139, 87)' }]
    : []

  return {
    fen,
    turn,
    checkedKingSquare,
    history,
    legalMovesFrom,
    boardOrientation: lesson.side === 'w' ? 'white' : 'black',
    canMove,
    arrows,
    plies,
    currentPly,
    currentPlyData,
    isOpponentTurn: status === 'playing' && !canMove,
    missCount,
    hintLevel,
    feedback,
    status,
    attemptMove,
    restart,
    myMoveCount: plies.filter((ply) => ply.isMine).length,
  }
}
