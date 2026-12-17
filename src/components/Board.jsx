import { useMemo, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import { useTheme } from '../theme/ThemeContext'

const SELECTED_STYLE = {
  backgroundColor: 'rgba(255, 215, 0, 0.45)',
  boxShadow: 'inset 0 0 0 3px rgba(255, 255, 255, 0.7)',
}
const CHECK_STYLE = {
  backgroundColor: 'rgba(220, 40, 40, 0.55)',
  boxShadow: 'inset 0 0 0 3px rgba(255, 255, 255, 0.7)',
}
const LEGAL_MOVE_STYLE = {
  backgroundImage:
    'radial-gradient(circle, rgba(255,255,255,0.9) 24%, rgba(20,20,20,0.45) 26%, transparent 30%)',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}
const LEGAL_CAPTURE_STYLE = {
  boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.8), inset 0 0 0 6px rgba(20,20,20,0.45)',
}

const PROMOTION_PIECES = ['q', 'r', 'b', 'n']
const PROMOTION_GLYPHS = {
  w: { q: '♕', r: '♖', b: '♗', n: '♘' },
  b: { q: '♛', r: '♜', b: '♝', n: '♞' },
}
const PROMOTION_LABELS = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }

export function Board({
  fen,
  turn,
  checkedKingSquare,
  canMove,
  legalMovesFrom,
  onMove,
  boardOrientation = 'white',
  arrows = [],
}) {
  const { styles: themeStyles } = useTheme()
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

  const canInteract = canMove && !pendingPromotion

  const options = {
    position: fen,
    boardOrientation,
    allowDragging: canInteract,
    boardStyle: themeStyles.boardStyle,
    lightSquareStyle: themeStyles.lightSquareStyle,
    darkSquareStyle: themeStyles.darkSquareStyle,
    lightSquareNotationStyle: themeStyles.notationStyle,
    darkSquareNotationStyle: themeStyles.notationStyle,
    alphaNotationStyle: themeStyles.notationStyle,
    numericNotationStyle: themeStyles.notationStyle,
    squareStyles,
    arrows,
    canDragPiece: ({ piece }) => canInteract && piece.pieceType[0] === turn,
    onPieceDrop: ({ sourceSquare, targetSquare }) => {
      if (!targetSquare) {
        clearSelection()
        return false
      }
      return Boolean(attemptMove(sourceSquare, targetSquare))
    },
    onSquareClick: ({ square, piece }) => {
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

  return (
    <>
      <Chessboard options={options} />
      {pendingPromotion && (
        <div className="promotion-picker">
          <p className="promotion-picker__label">Promote to:</p>
          <div className="promotion-picker__options">
            {PROMOTION_PIECES.map((piece) => (
              <button
                key={piece}
                type="button"
                aria-label={PROMOTION_LABELS[piece]}
                onClick={() => resolvePromotion(piece)}
              >
                {PROMOTION_GLYPHS[turn][piece]}
              </button>
            ))}
          </div>
          <button type="button" className="promotion-picker__cancel" onClick={cancelPromotion}>
            Cancel
          </button>
        </div>
      )}
    </>
  )
}
