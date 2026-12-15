import { useMemo, useState } from 'react'
import { Chessboard } from 'react-chessboard'

const SELECTED_STYLE = { backgroundColor: 'rgba(255, 215, 0, 0.45)' }
const CHECK_STYLE = { backgroundColor: 'rgba(220, 40, 40, 0.55)' }
const LEGAL_MOVE_STYLE = {
  backgroundImage:
    'radial-gradient(circle, rgba(20,20,20,0.3) 22%, transparent 26%)',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}
const LEGAL_CAPTURE_STYLE = {
  boxShadow: 'inset 0 0 0 5px rgba(20,20,20,0.3)',
}

export function Board({
  fen,
  turn,
  checkedKingSquare,
  canMove,
  legalMovesFrom,
  onMove,
  boardOrientation = 'white',
}) {
  const [selectedSquare, setSelectedSquare] = useState(null)
  const [legalMoves, setLegalMoves] = useState([])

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

  function attemptMove(from, to) {
    const result = onMove({ from, to, promotion: 'q' })
    clearSelection()
    return result
  }

  const squareStyles = useMemo(() => {
    const styles = {}
    if (checkedKingSquare) {
      styles[checkedKingSquare] = { ...styles[checkedKingSquare], ...CHECK_STYLE }
    }
    if (selectedSquare) {
      styles[selectedSquare] = { ...styles[selectedSquare], ...SELECTED_STYLE }
      for (const legalMove of legalMoves) {
        styles[legalMove.to] = {
          ...styles[legalMove.to],
          ...(legalMove.captured ? LEGAL_CAPTURE_STYLE : LEGAL_MOVE_STYLE),
        }
      }
    }
    return styles
  }, [checkedKingSquare, selectedSquare, legalMoves])

  const options = {
    position: fen,
    boardOrientation,
    allowDragging: canMove,
    squareStyles,
    canDragPiece: ({ piece }) => canMove && piece.pieceType[0] === turn,
    onPieceDrop: ({ sourceSquare, targetSquare }) => {
      if (!targetSquare) {
        clearSelection()
        return false
      }
      return Boolean(attemptMove(sourceSquare, targetSquare))
    },
    onSquareClick: ({ square, piece }) => {
      if (!canMove) return
      if (selectedSquare) {
        if (square === selectedSquare) {
          clearSelection()
          return
        }
        if (legalMoves.some((legalMove) => legalMove.to === square)) {
          attemptMove(selectedSquare, square)
          return
        }
        if (piece && piece.pieceType[0] === turn) {
          selectSquare(square)
        } else {
          clearSelection()
        }
        return
      }
      if (piece && piece.pieceType[0] === turn) {
        selectSquare(square)
      }
    },
  }

  return <Chessboard options={options} />
}
