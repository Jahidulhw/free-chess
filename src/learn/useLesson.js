import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { useChessGame } from '../game/useChessGame'
import { invertCategory, queryTablebase, resultPreservesGoal } from './tablebaseClient'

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

// For an endgame lesson in Practice mode, a move that doesn't match the
// script isn't necessarily wrong — it only matters whether it keeps the
// same result. This resolves that against the (cached) Lichess tablebase.
async function checkMoveAgainstTablebase(fenBefore, { from, to, promotion }, side, goal) {
  const scratch = new Chess(fenBefore)
  const result = scratch.move({ from, to, promotion })
  if (!result) return { legal: false }
  const data = await queryTablebase(scratch.fen())
  if (!data) return { legal: true, ok: false, offline: true }
  const myCategory = invertCategory(data.category)
  return { legal: true, ok: resultPreservesGoal(myCategory, goal), result }
}

export function useLesson(lesson, mode) {
  const isEndgame = lesson.type === 'endgame'
  const {
    fen,
    turn,
    checkedKingSquare,
    history,
    move,
    legalMovesFrom,
    reset,
    load,
    isGameOver,
    isCheckmate,
    isDrawnPosition,
  } = useChessGame(lesson.fen)
  const [attemptSeed, setAttemptSeed] = useState(0)
  const [currentPly, setCurrentPly] = useState(0)
  const [missCount, setMissCount] = useState(0)
  const [hintLevel, setHintLevel] = useState(0) // 0 none, 1 arrow, 2 revealed
  const [feedback, setFeedback] = useState(null) // 'correct' | 'alt' | 'wrong' | null, transient
  const [lineStatus, setLineStatus] = useState('playing') // 'playing' | 'failed'
  const [checking, setChecking] = useState(false)
  const [liveMode, setLiveMode] = useState(false)
  const [liveMyMoveCount, setLiveMyMoveCount] = useState(0)
  const checkTokenRef = useRef(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps -- attemptSeed is a re-pick trigger, not read in the body
  const plies = useMemo(() => buildPlies(lesson, pickLineEntries(lesson)), [lesson, attemptSeed])

  const restart = useCallback(() => {
    checkTokenRef.current += 1
    if (lesson.fen) load(lesson.fen)
    else reset()
    setCurrentPly(0)
    setMissCount(0)
    setHintLevel(0)
    setFeedback(null)
    setLineStatus('playing')
    setChecking(false)
    setLiveMode(false)
    setLiveMyMoveCount(0)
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
    if (liveMode || lineStatus !== 'playing') return
    const ply = plies[currentPly]
    if (!ply || ply.isMine) return
    const timer = setTimeout(() => {
      move({ from: ply.from, to: ply.to, promotion: ply.promotion })
      setCurrentPly((p) => p + 1)
      setMissCount(0)
      setHintLevel(0)
    }, OPPONENT_MOVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [currentPly, liveMode, lineStatus, plies, move])

  // Once a position has gone live (the player found a sound alternative to
  // the script), there's no more scripted line to drive the opponent's
  // replies — ask the tablebase for its best move at the live position.
  useEffect(() => {
    if (!liveMode || lineStatus !== 'playing' || isGameOver) return
    if (turn === lesson.side) return
    let cancelled = false
    const timer = setTimeout(async () => {
      const data = await queryTablebase(fen)
      if (cancelled) return
      const best = data?.moves?.[0]
      if (!best) return
      move({
        from: best.uci.slice(0, 2),
        to: best.uci.slice(2, 4),
        promotion: best.uci.length > 4 ? best.uci[4] : undefined,
      })
    }, OPPONENT_MOVE_DELAY_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [liveMode, lineStatus, isGameOver, turn, lesson.side, fen, move])

  const attemptMove = useCallback(
    ({ from, to, promotion }) => {
      if (lineStatus !== 'playing' || checking) return false

      if (liveMode) {
        if (turn !== lesson.side) return false
        const token = (checkTokenRef.current += 1)
        setChecking(true)
        checkMoveAgainstTablebase(fen, { from, to, promotion }, lesson.side, lesson.goal).then((outcome) => {
          if (checkTokenRef.current !== token) return
          setChecking(false)
          if (outcome.legal && outcome.ok) {
            move({ from, to, promotion })
            setFeedback('correct')
            setTimeout(() => setFeedback(null), FEEDBACK_FLASH_MS)
            setLiveMyMoveCount((c) => c + 1)
          } else {
            registerMiss()
          }
        })
        return false
      }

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

      // Doesn't match the script. For an endgame lesson in Practice mode,
      // it might still be a sound alternative — ask the tablebase before
      // counting it as a miss, and if it holds up, go live for the rest of
      // this position.
      if (isEndgame && mode === 'practice') {
        const token = (checkTokenRef.current += 1)
        setChecking(true)
        checkMoveAgainstTablebase(fen, { from, to, promotion }, lesson.side, lesson.goal).then((outcome) => {
          if (checkTokenRef.current !== token) return
          setChecking(false)
          if (outcome.legal && outcome.ok) {
            move({ from, to, promotion })
            setFeedback('alt')
            setTimeout(() => setFeedback(null), FEEDBACK_FLASH_MS)
            setLiveMode(true)
            setLiveMyMoveCount(1)
          } else {
            registerMiss()
          }
        })
        return false
      }

      registerMiss()
      return false
    },
    [lineStatus, checking, liveMode, turn, lesson.side, lesson.goal, fen, move, registerMiss, plies, currentPly, isEndgame, mode],
  )

  const currentPlyData = liveMode ? null : (plies[currentPly] ?? null)

  let liveStatus = null
  if (liveMode && lineStatus === 'playing') {
    const lastMove = history[history.length - 1]
    if (isCheckmate) {
      liveStatus = turn === lesson.side ? 'failed' : 'complete'
    } else if (isDrawnPosition) {
      liveStatus = lesson.goal === 'draw' ? 'complete' : 'failed'
    } else if (lesson.goal === 'promote' && lastMove?.promotion) {
      liveStatus = 'complete'
    } else if (lesson.goal === 'draw' && liveMyMoveCount >= (lesson.moveLimit ?? Infinity)) {
      liveStatus = 'complete'
    }
  }

  const status = liveStatus ?? (lineStatus === 'failed' ? 'failed' : liveMode || currentPlyData ? 'playing' : 'complete')
  const canMoveScripted = !liveMode && status === 'playing' && Boolean(currentPlyData?.isMine)
  const canMoveLive = liveMode && status === 'playing' && turn === lesson.side
  const canMove = (canMoveScripted || canMoveLive) && !checking
  const showArrow = canMoveScripted && (mode === 'learn' || hintLevel >= 1)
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
    isOpponentTurn: status === 'playing' && !canMove && !checking,
    missCount,
    hintLevel,
    feedback,
    checking,
    liveMode,
    status,
    attemptMove,
    restart,
    myMoveCount: plies.filter((ply) => ply.isMine).length,
  }
}
