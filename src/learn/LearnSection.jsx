import { useState } from 'react'
import { getOpeningById } from '../data/openings'
import { LearnHome } from './LearnHome'
import { LessonScreen } from './LessonScreen'

export function LearnSection() {
  const [selection, setSelection] = useState(null) // { lessonId, mode } | null

  if (selection) {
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

  return <LearnHome onStart={(lessonId, mode) => setSelection({ lessonId, mode })} />
}
