import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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
const EVAL_MOVE_TIME_MS = 150
// Centipawns the position has to swing against the player, across their own
// move, before the realism-mode bot avatar reacts with a "blunder" head-tilt.
const BLUNDER_THRESHOLD_CP = 150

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
  const { isReady, setSkillLevel, getBestMove, evaluate, stop, newGame } = useStockfish()
  const { enabled: realismEnabled } = useRealism()
  const [skill, setSkill] = useState(10)
  const [playerColor, setPlayerColor] = useState('w')
  const botColor = playerColor === 'w' ? 'b' : 'w'
  const [lastBotMove, setLastBotMove] = useState(null)
  const [isBlunder, setIsBlunder] = useState(null)
  // Pulses on either a blunder or the bot capturing a piece — the realism
  // bot avatar's grin widens for both.
  const [grinTrigger, setGrinTrigger] = useState(null)
  const lastMove = history.length ? { from: history[history.length - 1].from, to: history[history.length - 1].to } : null
  // The fen as it stood the last time it was the player's turn — kept in
  // sync via a layout effect (runs after every render, before the bot-turn
  // effect below) so it always holds "the position right before the
  // player's move" by the time that effect reads it, with no race against
  // when exactly the player clicks.
  const preMoveFenRef = useRef(fen)
  useLayoutEffect(() => {
    if (turn === playerColor) preMoveFenRef.current = fen
  })

  const isBotTurn = isReady && !isGameOver && turn === botColor

  useEffect(() => {
    if (isReady) setSkillLevel(skill)
  }, [isReady, skill, setSkillLevel])

  useEffect(() => {
    if (!isBotTurn) return
    let cancelled = false
    ;(async () => {
      // The player just moved (fen now has the bot to move). Check whether
      // that move was a blunder before the bot replies — the two short
      // evals and the real search are awaited in strict sequence since the
      // engine can only run one search at a time.
      if (realismEnabled) {
        try {
          const beforeEval = await evaluate(preMoveFenRef.current, { moveTime: EVAL_MOVE_TIME_MS })
          if (cancelled) return
          const afterEval = await evaluate(fen, { moveTime: EVAL_MOVE_TIME_MS })
          if (cancelled) return
          // beforeEval is from the player's own perspective (they were to
          // move); afterEval is from the bot's perspective (now to move),
          // so -afterEval is the position's value for the player again.
          const dropForPlayer = beforeEval - -afterEval
          if (dropForPlayer > BLUNDER_THRESHOLD_CP) {
            setIsBlunder({ id: Date.now() })
            setGrinTrigger({ id: Date.now() })
          }
        } catch {
          // Evaluation is a cosmetic extra for the bot avatar — never let a
          // failed/aborted eval block the bot's actual move below.
        }
      }
      if (cancelled) return
      const uciMove = await getBestMove(fen, { moveTime: moveTimeForSkill(skill) })
      if (cancelled || !uciMove || uciMove === '(none)') return
      const botMove = {
        from: uciMove.slice(0, 2),
        to: uciMove.slice(2, 4),
        promotion: uciMove.length > 4 ? uciMove[4] : undefined,
      }
      setLastBotMove({ ...botMove, id: Date.now() })
      const moveResult = move(botMove)
      if (moveResult?.captured) setGrinTrigger({ id: Date.now() })
    })()
    return () => {
      cancelled = true
    }
  }, [isBotTurn, fen, skill, getBestMove, evaluate, move, realismEnabled])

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
            lastBotMove={lastBotMove}
            isBlunder={isBlunder}
            grinTrigger={grinTrigger}
            isBotThinking={isBotTurn}
            lastMove={lastMove}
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
