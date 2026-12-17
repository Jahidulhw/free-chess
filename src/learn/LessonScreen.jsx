import { Board } from '../components/Board'
import { MoveList } from '../components/MoveList'
import { useLesson } from './useLesson'

export function LessonScreen({ lesson, mode, onExit, onNext, positionLabel, onTryChallenge }) {
  const {
    fen,
    turn,
    checkedKingSquare,
    history,
    legalMovesFrom,
    boardOrientation,
    canMove,
    arrows,
    currentPlyData,
    isOpponentTurn,
    missCount,
    hintLevel,
    feedback,
    checking,
    liveMode,
    status,
    attemptMove,
    restart,
    myMoveCount,
    plies,
    currentPly,
  } = useLesson(lesson, mode)

  const myMovesPlayed = plies.slice(0, currentPly).filter((ply) => ply.isMine).length
  const myMoveNumber = Math.min(myMovesPlayed + (canMove ? 1 : 0), myMoveCount)

  let headline = ''
  let detail = null

  if (checking) {
    headline = 'Checking…'
  } else if (feedback === 'alt') {
    headline = 'Also works!'
  } else if (status === 'complete') {
    headline = 'Lesson complete!'
  } else if (status === 'failed') {
    headline = liveMode
      ? 'Not quite — that move changes the result.'
      : `Not quite — the move was ${currentPlyData?.san}.`
    detail = liveMode ? null : (currentPlyData?.why ?? null)
  } else if (isOpponentTurn) {
    headline = "Opponent's move…"
  } else if (canMove) {
    if (liveMode) {
      headline = 'Your move — any move that keeps the result works.'
    } else if (mode === 'learn') {
      headline = `Play ${currentPlyData.san}`
      detail = currentPlyData.why ?? null
    } else if (hintLevel >= 1) {
      headline = `Hint: follow the arrow (${currentPlyData.san})`
      detail = currentPlyData.why ?? null
    } else {
      headline = 'Your move — play it from memory.'
    }
  }

  return (
    <div className="lesson">
      <div className="lesson__top">
        <button type="button" className="lesson__back" onClick={onExit}>
          ← Lessons
        </button>
        <h2 className="lesson__title">
          {lesson.title} · {mode === 'learn' ? 'Learn' : 'Practice'}
          {positionLabel ? ` · ${positionLabel}` : ''}
        </h2>
      </div>
      <div className="game-layout">
        <div className="game-layout__board">
          <div className={`board-wrapper${feedback ? ` board-wrapper--${feedback}` : ''}`}>
            <Board
              fen={fen}
              turn={turn}
              checkedKingSquare={checkedKingSquare}
              canMove={canMove}
              legalMovesFrom={legalMovesFrom}
              onMove={attemptMove}
              boardOrientation={boardOrientation}
              arrows={arrows}
            />
          </div>
          <p className="game-status">{headline}</p>
        </div>
        <div className="game-layout__sidebar">
          <div className="lesson-panel">
            {lesson.intro && status === 'playing' && currentPly === 0 && (
              <p className="lesson-panel__intro">{lesson.intro}</p>
            )}
            {detail && <p className="lesson-panel__why">{detail}</p>}
            {mode === 'practice' && canMove && status === 'playing' && (
              <p className="lesson-panel__attempts">Attempts on this move: {missCount} / 3</p>
            )}
            <p className="lesson-panel__progress">
              Move {myMoveNumber} of {myMoveCount}
            </p>
            <div className="lesson-panel__actions">
              <button type="button" className="lesson-panel__restart" onClick={restart}>
                Restart
              </button>
              {onNext && status === 'complete' && (
                <button type="button" className="lesson-panel__next" onClick={onNext}>
                  Next →
                </button>
              )}
              {onTryChallenge && mode === 'practice' && status === 'complete' && (
                <button type="button" className="lesson-panel__challenge" onClick={onTryChallenge}>
                  Try it vs Stockfish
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
