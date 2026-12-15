import { useEffect, useState } from 'react'
import { useChessGame } from '../game/useChessGame'
import { useStockfish } from '../game/useStockfish'
import { Board } from '../components/Board'
import { MoveList } from '../components/MoveList'
import { GameControls } from '../components/GameControls'
import { StrengthSlider } from '../components/StrengthSlider'

const MIN_MOVE_TIME_MS = 150
const MAX_MOVE_TIME_MS = 1200
const PLAYER_COLOR = 'w'
const BOT_COLOR = 'b'

function moveTimeForSkill(skill) {
  return Math.round(MIN_MOVE_TIME_MS + (skill / 20) * (MAX_MOVE_TIME_MS - MIN_MOVE_TIME_MS))
}

export function VsBot() {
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
  const { isReady, setSkillLevel, getBestMove } = useStockfish()
  const [skill, setSkill] = useState(10)

  const isBotTurn = isReady && !isGameOver && turn === BOT_COLOR

  useEffect(() => {
    if (isReady) setSkillLevel(skill)
  }, [isReady, skill, setSkillLevel])

  useEffect(() => {
    if (!isBotTurn) return
    let cancelled = false
    getBestMove(fen, { moveTime: moveTimeForSkill(skill) }).then((uciMove) => {
      if (cancelled || !uciMove || uciMove === '(none)') return
      move({
        from: uciMove.slice(0, 2),
        to: uciMove.slice(2, 4),
        promotion: uciMove.length > 4 ? uciMove[4] : undefined,
      })
    })
    return () => {
      cancelled = true
    }
  }, [isBotTurn, fen, skill, getBestMove, move])

  function handleUndo() {
    // Undo the bot's reply and the player's move so it's the player's turn again
    undo()
    undo()
  }

  const canUserMove = !isGameOver && turn === PLAYER_COLOR

  let statusText = 'Your move'
  if (result) statusText = result
  else if (!isReady) statusText = 'Loading engine…'
  else if (isBotTurn) statusText = 'Bot is thinking…'

  return (
    <div className="game-layout">
      <div className="game-layout__board">
        <div className="board-wrapper">
          <Board
            fen={fen}
            turn={turn}
            checkedKingSquare={checkedKingSquare}
            canMove={canUserMove}
            legalMovesFrom={legalMovesFrom}
            onMove={move}
          />
        </div>
        <p className="game-status">{statusText}</p>
      </div>
      <div className="game-layout__sidebar">
        <StrengthSlider value={skill} onChange={setSkill} disabled={isBotTurn} />
        <GameControls
          onNewGame={reset}
          onUndo={handleUndo}
          onResign={() => resign(PLAYER_COLOR)}
          canUndo={history.length >= 2}
          canResign={!isGameOver}
        />
        <MoveList history={history} />
      </div>
    </div>
  )
}
