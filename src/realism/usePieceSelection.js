import { useState } from 'react'

// Shared click-to-select / legal-move-highlight / promotion-prompt state
// machine, used by both the 2D board and the 3D realism board so the two
// stay behaviorally identical.
export function usePieceSelection({ legalMovesFrom, onMove, turn }) {
  const [selectedSquare, setSelectedSquare] = useState(null)
  const [legalMoves, setLegalMoves] = useState([])
  const [pendingPromotion, setPendingPromotion] = useState(null)

  function clearSelection() {
    setSelectedSquare(null)
    setLegalMoves([])
  }

  function selectSquare(square) {
    const moves = legalMovesFrom(square)
    if (moves.length === 0) {
      clearSelection()
      return
    }
    setSelectedSquare(square)
    setLegalMoves(moves)
  }

  function isPromotionMove(from, to) {
    return legalMovesFrom(from).some((move) => move.to === to && move.promotion)
  }

  function attemptMove(from, to) {
    if (isPromotionMove(from, to)) {
      setPendingPromotion({ from, to })
      clearSelection()
      return false
    }
    const result = onMove({ from, to })
    clearSelection()
    return result
  }

  function resolvePromotion(promotion) {
    if (!pendingPromotion) return
    onMove({ from: pendingPromotion.from, to: pendingPromotion.to, promotion })
    setPendingPromotion(null)
  }

  function cancelPromotion() {
    setPendingPromotion(null)
  }

  function handleSquareClick(square, piece, canInteract) {
    if (!canInteract) return
    if (selectedSquare) {
      if (square === selectedSquare) {
        clearSelection()
        return
      }
      if (legalMoves.some((legalMove) => legalMove.to === square)) {
        attemptMove(selectedSquare, square)
        return
      }
      if (piece && piece.color === turn) {
        selectSquare(square)
      } else {
        clearSelection()
      }
      return
    }
    if (piece && piece.color === turn) {
      selectSquare(square)
    }
  }

  return {
    selectedSquare,
    legalMoves,
    pendingPromotion,
    clearSelection,
    selectSquare,
    attemptMove,
    resolvePromotion,
    cancelPromotion,
    handleSquareClick,
  }
}
