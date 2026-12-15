import { useState } from 'react'
import { getOpeningById } from '../data/openings'
import { getEndgameById } from '../data/endgames'
import { LearnHome } from './LearnHome'
import { LessonScreen } from './LessonScreen'
import { EndgameScreen } from './EndgameScreen'

export function LearnSection() {
  const [selection, setSelection] = useState(null) // { kind: 'opening', lessonId, mode } | { kind: 'endgame', lessonId } | null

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
      return <EndgameScreen key={selection.lessonId} lesson={lesson} onExit={() => setSelection(null)} />
    }
  }

  return (
    <LearnHome
      onStartOpening={(lessonId, mode) => setSelection({ kind: 'opening', lessonId, mode })}
      onStartEndgame={(lessonId) => setSelection({ kind: 'endgame', lessonId })}
    />
  )
}
