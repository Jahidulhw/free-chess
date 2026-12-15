import { useChessGame } from '../game/useChessGame'
import { Board } from '../components/Board'
import { MoveList } from '../components/MoveList'
import { GameControls } from '../components/GameControls'

export function LocalTwoPlayer() {
  const {
    fen,
    turn,
    checkedKingSquare,
    history,
    isGameOver,
    result,
    move,
    legalMovesFrom,
    undo,
    reset,
    resign,
  } = useChessGame()

  return (
    <div className="game-layout">
      <div className="game-layout__board">
        <div className="board-wrapper">
          <Board
            fen={fen}
            turn={turn}
            checkedKingSquare={checkedKingSquare}
            canMove={!isGameOver}
            legalMovesFrom={legalMovesFrom}
            onMove={move}
          />
        </div>
        <p className="game-status">
          {result ?? `${turn === 'w' ? 'White' : 'Black'} to move`}
        </p>
      </div>
      <div className="game-layout__sidebar">
        <GameControls
          onNewGame={reset}
          onUndo={undo}
          onResign={() => resign(turn)}
          canUndo={history.length > 0}
          canResign={!isGameOver}
        />
        <MoveList history={history} />
      </div>
    </div>
  )
}
