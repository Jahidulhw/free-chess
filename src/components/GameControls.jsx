export function GameControls({ onNewGame, onUndo, onResign, canUndo, canResign }) {
  return (
    <div className="game-controls">
      <button type="button" onClick={onNewGame}>
        New game
      </button>
      <button type="button" onClick={onUndo} disabled={!canUndo}>
        Undo
      </button>
      <button type="button" onClick={onResign} disabled={!canResign}>
        Resign
      </button>
    </div>
  )
}
