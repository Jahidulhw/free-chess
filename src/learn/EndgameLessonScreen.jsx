import { useState } from 'react'
import { LessonScreen } from './LessonScreen'
import { EndgameScreen } from './EndgameScreen'

// Learn/Practice for an endgame lesson reuses LessonScreen one position at a
// time — each position becomes a single-line pseudo-lesson, same shape as
// an opening, and advancing to the next position just remounts LessonScreen
// (via `key`) on a fresh pseudo-lesson, the same pattern LearnSection already
// uses when switching between whole lessons.
function buildPositionLesson(lesson, position, index) {
  return {
    id: `${lesson.id}-${index}`,
    type: 'endgame',
    title: lesson.title,
    intro: position.intro ?? (index === 0 ? lesson.intro : undefined),
    fen: position.fen,
    side: position.side,
    goal: position.goal,
    moveLimit: position.moveLimit,
    line: position.line,
    branches: position.branches,
  }
}

export function EndgameLessonScreen({ lesson, mode, onExit }) {
  const [positionIndex, setPositionIndex] = useState(0)
  const [challenging, setChallenging] = useState(false)
  const position = lesson.positions[positionIndex]
  const positionLesson = buildPositionLesson(lesson, position, positionIndex)
  const hasNext = positionIndex + 1 < lesson.positions.length

  // "Try it vs Stockfish" reuses the old free-play Challenge mode, scoped to
  // just the position that was practiced — not the whole multi-position
  // lesson. There's no way back into Learn/Practice from here, same as
  // Challenge mode launched directly used to work.
  if (challenging) {
    return <EndgameScreen lesson={{ ...lesson, positions: [position] }} onExit={onExit} />
  }

  return (
    <LessonScreen
      key={`${lesson.id}-${mode}-${positionIndex}`}
      lesson={positionLesson}
      mode={mode}
      onExit={onExit}
      positionLabel={lesson.positions.length > 1 ? `Position ${positionIndex + 1} of ${lesson.positions.length}` : null}
      onNext={hasNext ? () => setPositionIndex((i) => i + 1) : undefined}
      onTryChallenge={() => setChallenging(true)}
    />
  )
}
