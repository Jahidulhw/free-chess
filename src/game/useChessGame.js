import { useCallback, useMemo, useState } from 'react'
import { Chess } from 'chess.js'

function findKingSquare(game, color) {
  for (const row of game.board()) {
    for (const square of row) {
      if (square && square.type === 'k' && square.color === color) {
        return square.square
      }
    }
  }
  return null
}

function describeResult(game) {
  if (game.isCheckmate()) {
    return game.turn() === 'w' ? 'Black wins by checkmate' : 'White wins by checkmate'
  }
  if (game.isStalemate()) return 'Draw by stalemate'
  if (game.isThreefoldRepetition()) return 'Draw by threefold repetition'
  if (game.isInsufficientMaterial()) return 'Draw by insufficient material'
  if (game.isDraw()) return 'Draw by 50-move rule'
  return null
}

function statusFromGame(game) {
  const isCheck = game.isCheck()
  return {
    fen: game.fen(),
    turn: game.turn(),
    isCheck,
    checkedKingSquare: isCheck ? findKingSquare(game, game.turn()) : null,
    isGameOver: game.isGameOver(),
    isCheckmate: game.isCheckmate(),
    isDrawnPosition: game.isDraw(),
    result: describeResult(game),
    history: game.history({ verbose: true }),
  }
}

export function useChessGame(initialFen) {
  const [game] = useState(() => (initialFen ? new Chess(initialFen) : new Chess()))
  // chess.js mutates `game` in place; bumping this forces a recompute of status.
  const [version, setVersion] = useState(0)
  const [resigned, setResigned] = useState(null)

  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is a recompute trigger, not read in the body
  const status = useMemo(() => statusFromGame(game), [game, version])

  const sync = useCallback(() => setVersion((v) => v + 1), [])

  const move = useCallback(
    (moveArg) => {
      try {
        const result = game.move(moveArg)
        if (result) sync()
        return result
      } catch {
        return null
      }
    },
    [game, sync],
  )

  const legalMovesFrom = useCallback(
    (square) => game.moves({ square, verbose: true }),
    [game],
  )

  const undo = useCallback(() => {
    game.undo()
    setResigned(null)
    sync()
  }, [game, sync])

  const reset = useCallback(() => {
    game.reset()
    setResigned(null)
    sync()
  }, [game, sync])

  // Loads an arbitrary starting position (endgame drills, opening lessons
  // that don't start from the standard position).
  const load = useCallback(
    (fen) => {
      game.load(fen)
      setResigned(null)
      sync()
    },
    [game, sync],
  )

  const resign = useCallback((color) => {
    setResigned(color)
  }, [])

  const isGameOver = status.isGameOver || resigned !== null
  const result = resigned
    ? `${resigned === 'w' ? 'Black' : 'White'} wins by resignation`
    : status.result

  return {
    fen: status.fen,
    turn: status.turn,
    checkedKingSquare: status.checkedKingSquare,
    history: status.history,
    isGameOver,
    isCheckmate: status.isCheckmate,
    isDrawnPosition: status.isDrawnPosition,
    result,
    move,
    legalMovesFrom,
    undo,
    reset,
    load,
    resign,
  }
}
