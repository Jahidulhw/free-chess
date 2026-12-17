import { useState } from 'react'
import { getOpeningById } from '../data/openings'
import { getEndgameById } from '../data/endgames'
import { LearnHome } from './LearnHome'
import { LessonScreen } from './LessonScreen'
import { EndgameLessonScreen } from './EndgameLessonScreen'

export function LearnSection() {
  const [selection, setSelection] = useState(null) // { kind: 'opening', lessonId, mode } | { kind: 'endgame', lessonId, mode } | null

  if (selection?.kind === 'opening') {
    const lesson = getOpeningById(selection.lessonId)
    if (lesson) {
      return (
        <LessonScreen
          key={`${selection.lessonId}-${selection.mode}`}
          lesson={lesson}
          mode={selection.mode}
          onExit={() => setSelection(null)}
        />
      )
    }
  }

  if (selection?.kind === 'endgame') {
    const lesson = getEndgameById(selection.lessonId)
    if (lesson) {
      return (
        <EndgameLessonScreen
          key={`${selection.lessonId}-${selection.mode}`}
          lesson={lesson}
          mode={selection.mode}
          onExit={() => setSelection(null)}
        />
      )
    }
  }

  return (
    <LearnHome
      onStartOpening={(lessonId, mode) => setSelection({ kind: 'opening', lessonId, mode })}
      onStartEndgame={(lessonId, mode) => setSelection({ kind: 'endgame', lessonId, mode })}
    />
  )
}
