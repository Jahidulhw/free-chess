import { useMemo } from 'react'
import { Chessboard } from 'react-chessboard'
import { useTheme } from '../theme/ThemeContext'
import { usePieceSelection } from '../realism/usePieceSelection'
import { PromotionPicker } from './PromotionPicker'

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
const LAST_MOVE_STYLE = {
  backgroundColor: 'rgba(255, 215, 0, 0.25)',
}

export function Board({
  fen,
  turn,
  checkedKingSquare,
  canMove,
  legalMovesFrom,
  onMove,
  boardOrientation = 'white',
  arrows = [],
  lastMove,
  interactive = true,
}) {
  const { styles: themeStyles } = useTheme()
  const {
    selectedSquare,
    legalMoves,
    pendingPromotion,
    clearSelection,
    attemptMove,
    resolvePromotion,
    cancelPromotion,
    handleSquareClick,
  } = usePieceSelection({ legalMovesFrom, onMove, turn })

  const squareStyles = useMemo(() => {
    const styles = {}
    if (lastMove) {
      styles[lastMove.from] = { ...styles[lastMove.from], ...LAST_MOVE_STYLE }
      styles[lastMove.to] = { ...styles[lastMove.to], ...LAST_MOVE_STYLE }
    }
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
  }, [checkedKingSquare, selectedSquare, legalMoves, lastMove])

  const canInteract = canMove && interactive && !pendingPromotion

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
      handleSquareClick(square, piece ? { color: piece.pieceType[0] } : null, canInteract)
    },
  }

  return (
    <>
      <Chessboard options={options} />
      {pendingPromotion && (
        <PromotionPicker turn={turn} onResolve={resolvePromotion} onCancel={cancelPromotion} />
      )}
    </>
  )
}
