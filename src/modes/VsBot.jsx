import { useEffect, useState } from 'react'
import { useChessGame } from '../game/useChessGame'
import { useStockfish } from '../game/useStockfish'
import { Board } from '../components/Board'
import { MoveList } from '../components/MoveList'
import { GameControls } from '../components/GameControls'
import { StrengthSlider } from '../components/StrengthSlider'
import { ColorChoice } from '../components/ColorChoice'
import { useRealism } from '../realism/RealismContext'
import { RealismGameShell } from '../realism/RealismGameShell'

const MIN_MOVE_TIME_MS = 150
const MAX_MOVE_TIME_MS = 1200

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
  const { isReady, setSkillLevel, getBestMove, stop, newGame } = useStockfish()
  const { enabled: realismEnabled } = useRealism()
  const [skill, setSkill] = useState(10)
  const [playerColor, setPlayerColor] = useState('w')
  const botColor = playerColor === 'w' ? 'b' : 'w'

  const isBotTurn = isReady && !isGameOver && turn === botColor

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

  function handleNewGame() {
    newGame()
    reset()
  }

  function handleUndo() {
    // Cancel any in-flight search before rewinding so a late bestmove can't land on the wrong position
    stop()
    // Undo the bot's reply and the player's move so it's the player's turn again
    undo()
    undo()
  }

  function handleColorChange(color) {
    if (color === playerColor) return
    setPlayerColor(color)
    handleNewGame()
  }

  const canUserMove = !isGameOver && turn === playerColor

  let statusText = 'Your move'
  if (result) statusText = result
  else if (!isReady) statusText = 'Loading engine…'
  else if (isBotTurn) statusText = 'Bot is thinking…'

  const sidebarContent = (
    <>
      <ColorChoice value={playerColor} onChange={handleColorChange} />
      <StrengthSlider value={skill} onChange={setSkill} disabled={isBotTurn} />
      <GameControls
        onNewGame={handleNewGame}
        onUndo={handleUndo}
        onResign={() => resign(playerColor)}
        canUndo={history.length >= 2 && !isBotTurn}
        canResign={!isGameOver}
      />
      <MoveList history={history} />
    </>
  )

  return (
    <div className="game-layout">
      <div className="game-layout__board">
        {realismEnabled ? (
          <RealismGameShell
            fen={fen}
            turn={turn}
            checkedKingSquare={checkedKingSquare}
            canMove={canUserMove}
            legalMovesFrom={legalMovesFrom}
            onMove={move}
            boardOrientation={playerColor === 'w' ? 'white' : 'black'}
            isGameOver={isGameOver}
            result={statusText}
            onRematch={handleNewGame}
            sidebar={sidebarContent}
          />
        ) : (
          <div className="board-wrapper">
            <Board
              fen={fen}
              turn={turn}
              checkedKingSquare={checkedKingSquare}
              canMove={canUserMove}
              legalMovesFrom={legalMovesFrom}
              onMove={move}
              boardOrientation={playerColor === 'w' ? 'white' : 'black'}
            />
          </div>
        )}
        <p className="game-status">{statusText}</p>
      </div>
      <div className="game-layout__sidebar">{sidebarContent}</div>
    </div>
  )
}
