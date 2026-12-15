import { Board } from '../components/Board'
import { MoveList } from '../components/MoveList'
import { useEndgameDrill } from './useEndgameDrill'

export function EndgameScreen({ lesson, onExit }) {
  const {
    fen,
    turn,
    checkedKingSquare,
    history,
    legalMovesFrom,
    boardOrientation,
    canMove,
    attemptMove,
    isOpponentTurn,
    engineReady,
    status,
    feedback,
    verdictLoading,
    currentPosition,
    positionIndex,
    positionCount,
    moveCount,
    canRetryFromMistake,
    retryFromStart,
    retryFromMistake,
    nextPosition,
  } = useEndgameDrill(lesson)

  let headline = ''
  if (status === 'complete') {
    headline = 'All positions solved!'
  } else if (status === 'success') {
    headline = feedback?.message ?? 'Solved!'
  } else if (status === 'failed') {
    headline = feedback?.message ?? 'That ends the drill.'
  } else if (!engineReady) {
    headline = 'Loading engine…'
  } else if (isOpponentTurn) {
    headline = 'Opponent is thinking…'
  } else {
    headline = 'Your move.'
  }

  const flashClass = status === 'success' ? 'correct' : status === 'failed' ? 'wrong' : null

  return (
    <div className="lesson">
      <div className="lesson__top">
        <button type="button" className="lesson__back" onClick={onExit}>
          ← Lessons
        </button>
        <h2 className="lesson__title">{lesson.title} · Drill</h2>
      </div>
      <div className="game-layout">
        <div className="game-layout__board">
          <div className={`board-wrapper${flashClass ? ` board-wrapper--${flashClass}` : ''}`}>
            <Board
              fen={fen}
              turn={turn}
              checkedKingSquare={checkedKingSquare}
              canMove={canMove}
              legalMovesFrom={legalMovesFrom}
              onMove={attemptMove}
              boardOrientation={boardOrientation}
            />
          </div>
          <p className="game-status">{headline}</p>
        </div>
        <div className="game-layout__sidebar">
          <div className="lesson-panel">
            {status !== 'complete' && <p className="lesson-panel__intro">{lesson.intro}</p>}
            {status === 'playing' && currentPosition?.hint && (
              <p className="lesson-panel__why">Hint: {currentPosition.hint}</p>
            )}
            {status === 'playing' && feedback?.kind === 'progress' && (
              <p className="lesson-panel__why">{feedback.message}</p>
            )}
            {verdictLoading && <p className="lesson-panel__attempts">Checking tablebase…</p>}
            {status !== 'complete' && (
              <p className="lesson-panel__progress">
                Position {positionIndex + 1} of {positionCount} · Move {moveCount}
                {currentPosition?.moveLimit ? ` / ${currentPosition.moveLimit}` : ''}
              </p>
            )}
            <div className="lesson-panel__actions">
              {status === 'success' && (
                <button type="button" className="lesson-panel__restart" onClick={nextPosition}>
                  {positionIndex + 1 < positionCount ? 'Next position' : 'Finish'}
                </button>
              )}
              {status === 'failed' && (
                <>
                  <button type="button" className="lesson-panel__restart" onClick={retryFromStart}>
                    Retry from start
                  </button>
                  {canRetryFromMistake && (
                    <button type="button" className="lesson-panel__restart" onClick={retryFromMistake}>
                      Retry before the mistake
                    </button>
                  )}
                </>
              )}
              {status === 'playing' && (
                <button type="button" className="lesson-panel__restart" onClick={retryFromStart}>
                  Restart
                </button>
              )}
            </div>
          </div>
          <MoveList history={history} />
        </div>
      </div>
    </div>
  )
}
