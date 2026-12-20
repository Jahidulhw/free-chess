import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { useChessGame } from '../game/useChessGame'
import { useStockfish } from '../game/useStockfish'
import { isTablebaseEligible, invertCategory, queryTablebase, resultPreservesGoal } from './tablebaseClient'

const DEFEND_MOVE_TIME_MS = 1500

function fenAfter(fen, san) {
  const scratch = new Chess(fen)
  scratch.move(san)
  return scratch.fen()
}

function movesToMate(dtm) {
  if (typeof dtm !== 'number') return null
  return Math.ceil(Math.abs(dtm) / 2)
}

export function useEndgameDrill(lesson) {
  const positions = lesson.positions
  const { fen, turn, checkedKingSquare, history, move, legalMovesFrom, load, isGameOver, isCheckmate, isDrawnPosition } =
    useChessGame(positions[0].fen)
  const { isReady, getBestMove, stop } = useStockfish()

  const [positionIndex, setPositionIndex] = useState(0)
  const [moveCount, setMoveCount] = useState(0)
  const [drillStatus, setDrillStatus] = useState('playing') // 'playing' | 'success' | 'failed'
  const [feedback, setFeedback] = useState(null) // { kind: 'progress' | 'mistake', message } | null
  const [verdictLoading, setVerdictLoading] = useState(false)
  const [preMoveFen, setPreMoveFen] = useState(null)

  // Guards against a late tablebase response landing after the player has
  // already retried or moved on to a different position.
  const attemptTokenRef = useRef(0)

  const currentPosition = positions[positionIndex] ?? null

  const goToPosition = useCallback(
    (index) => {
      stop()
      attemptTokenRef.current += 1
      const position = positions[index]
      if (position) load(position.fen)
      setPositionIndex(index)
      setMoveCount(0)
      setDrillStatus('playing')
      setFeedback(null)
      setVerdictLoading(false)
      setPreMoveFen(null)
    },
    [positions, stop, load],
  )

  const retryFromStart = useCallback(() => goToPosition(positionIndex), [goToPosition, positionIndex])

  const retryFromMistake = useCallback(() => {
    if (!preMoveFen) {
      retryFromStart()
      return
    }
    stop()
    attemptTokenRef.current += 1
    load(preMoveFen)
    setMoveCount((count) => Math.max(0, count - 1))
    setDrillStatus('playing')
    setFeedback(null)
    setVerdictLoading(false)
  }, [preMoveFen, stop, load, retryFromStart])

  const nextPosition = useCallback(() => goToPosition(positionIndex + 1), [goToPosition, positionIndex])

  // Checks the tablebase after one of my moves and reports whether I'm still
  // on track for the goal, degrading silently if the position isn't covered
  // or the request fails.
  // `reachedMoveLimit`, when given the count reached, means this was also
  // the lesson's final allowed move — a confirmed on-track result ends the
  // drill in success instead of just reporting progress, since there's no
  // next move to check.
  const checkOutcome = useCallback(
    async (fenBeforeMove, postMoveFen, token, reachedMoveLimit = null) => {
      // Checkmate/stalemate is handled by the game-over effect instead.
      if (new Chess(postMoveFen).isGameOver()) return
      const declareSurvived = () => {
        setDrillStatus('success')
        setFeedback({ kind: 'progress', message: `Survived ${reachedMoveLimit} moves — drill complete.` })
      }
      if (!isTablebaseEligible(postMoveFen)) {
        // Outside tablebase range we can't confirm the final move held the
        // goal — degrade the same way the mid-drill check does, and still
        // let a move-limit finish succeed rather than hang forever.
        if (reachedMoveLimit !== null) declareSurvived()
        return
      }
      setVerdictLoading(true)
      const response = await queryTablebase(postMoveFen)
      if (attemptTokenRef.current !== token) return
      setVerdictLoading(false)
      if (!response) {
        if (reachedMoveLimit !== null) declareSurvived()
        return
      }

      const myCategory = invertCategory(response.category)
      const isDrawGoal = currentPosition.goal === 'draw'
      const stillOnTrack = resultPreservesGoal(myCategory, currentPosition.goal)

      if (stillOnTrack) {
        if (reachedMoveLimit !== null) {
          declareSurvived()
          return
        }
        const message = isDrawGoal
          ? myCategory === 'draw'
            ? 'Still a draw.'
            : 'Still holding — better than a draw right now.'
          : movesToMate(response.dtm)
            ? `Still winning — mate in ${movesToMate(response.dtm)}.`
            : 'Still winning.'
        setFeedback({ kind: 'progress', message })
        return
      }

      let bestMoveSan = null
      if (isTablebaseEligible(fenBeforeMove)) {
        const preResponse = await queryTablebase(fenBeforeMove)
        if (attemptTokenRef.current !== token) return
        bestMoveSan = preResponse?.moves?.[0]?.san ?? null
      }
      if (attemptTokenRef.current !== token) return
      const base = isDrawGoal ? 'That threw away the draw.' : 'That threw away the win.'
      setFeedback({ kind: 'mistake', message: bestMoveSan ? `${base} Best was ${bestMoveSan}.` : base })
      setDrillStatus('failed')
    },
    [currentPosition],
  )

  const attemptMove = useCallback(
    ({ from, to, promotion }) => {
      if (drillStatus !== 'playing' || !currentPosition) return false
      if (turn !== currentPosition.side) return false

      const fenBeforeMove = fen
      const result = move({ from, to, promotion })
      if (!result) return false

      const token = attemptTokenRef.current
      setPreMoveFen(fenBeforeMove)
      const nextMoveCount = moveCount + 1
      setMoveCount(nextMoveCount)

      if (currentPosition.goal === 'promote' && result.promotion) {
        setDrillStatus('success')
        setFeedback({ kind: 'progress', message: 'Promoted — drill complete!' })
        return true
      }

      const moveLimit = currentPosition.moveLimit ?? Infinity
      const reachedLimit = nextMoveCount >= moveLimit
      if (reachedLimit && currentPosition.goal !== 'draw') {
        setDrillStatus('failed')
        setFeedback({ kind: 'mistake', message: 'Ran out of moves — that ends the drill.' })
        return true
      }

      // For a draw goal, reaching the move limit isn't itself success — the
      // final move still has to be checked, same as every other move, so a
      // blunder on the very last move doesn't get waved through as "survived".
      checkOutcome(fenBeforeMove, fenAfter(fenBeforeMove, result.san), token, reachedLimit ? nextMoveCount : null)
      return true
    },
    [drillStatus, currentPosition, turn, fen, move, moveCount, checkOutcome],
  )

  // The opposing side plays the tablebase-perfect defense whenever the
  // position is covered (same source of truth as the live-mode opponent in
  // useLesson), so a drill never gets an easier or stranger ride than the
  // lesson's own verdict checks assume. Stockfish is only a fallback for
  // positions outside tablebase range or when the lookup is unavailable.
  useEffect(() => {
    if (drillStatus !== 'playing' || !currentPosition || !isReady || isGameOver) return
    if (turn === currentPosition.side) return
    let cancelled = false
    const playOpponentMove = async () => {
      if (isTablebaseEligible(fen)) {
        const response = await queryTablebase(fen)
        if (cancelled) return
        const best = response?.moves?.[0]
        if (best?.uci) {
          move({
            from: best.uci.slice(0, 2),
            to: best.uci.slice(2, 4),
            promotion: best.uci.length > 4 ? best.uci[4] : undefined,
          })
          return
        }
      }
      const uciMove = await getBestMove(fen, { moveTime: DEFEND_MOVE_TIME_MS })
      if (cancelled || !uciMove || uciMove === '(none)') return
      move({
        from: uciMove.slice(0, 2),
        to: uciMove.slice(2, 4),
        promotion: uciMove.length > 4 ? uciMove[4] : undefined,
      })
    }
    playOpponentMove()
    return () => {
      cancelled = true
    }
  }, [drillStatus, currentPosition, isReady, isGameOver, turn, fen, getBestMove, move])

  // Checkmate/stalemate/draw-by-rule can follow either side's move — derive
  // the outcome at render time rather than in an effect, the same way
  // useLesson derives its 'complete' status.
  let terminalStatus = null
  let terminalFeedback = null
  if (drillStatus === 'playing' && currentPosition && isGameOver) {
    if (isCheckmate) {
      const iWasMated = turn === currentPosition.side
      terminalStatus = iWasMated ? 'failed' : 'success'
      terminalFeedback = iWasMated
        ? { kind: 'mistake', message: 'Checkmated — that ends the drill.' }
        : { kind: 'progress', message: 'Checkmate — nicely done!' }
    } else if (isDrawnPosition) {
      if (currentPosition.goal === 'draw') {
        terminalStatus = 'success'
        terminalFeedback = { kind: 'progress', message: 'Drawn — the position is safe.' }
      } else {
        terminalStatus = 'failed'
        terminalFeedback = { kind: 'mistake', message: 'The position is drawn, not won — that ends the drill.' }
      }
    }
  }

  const status = currentPosition ? (terminalStatus ?? drillStatus) : 'complete'
  const displayedFeedback = terminalFeedback ?? feedback
  const canMove = status === 'playing' && Boolean(currentPosition) && turn === currentPosition.side
  const isOpponentTurn = status === 'playing' && Boolean(currentPosition) && turn !== currentPosition.side

  return {
    fen,
    turn,
    checkedKingSquare,
    history,
    legalMovesFrom,
    boardOrientation: (currentPosition?.side ?? 'w') === 'w' ? 'white' : 'black',
    canMove,
    attemptMove,
    isOpponentTurn,
    engineReady: isReady,
    status,
    feedback: displayedFeedback,
    verdictLoading,
    currentPosition,
    positionIndex,
    positionCount: positions.length,
    moveCount,
    canRetryFromMistake: Boolean(preMoveFen),
    retryFromStart,
    retryFromMistake,
    nextPosition,
  }
}
