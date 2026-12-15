import { openings } from '../data/openings'

export function LearnHome({ onStart }) {
  return (
    <div className="learn-home">
      <p className="learn-home__intro">
        Pick an opening. <strong>Learn</strong> shows you each move with an arrow and a short
        explanation. <strong>Practice</strong> asks you to play it from memory.
      </p>
      <div className="learn-home__list">
        {openings.map((opening) => (
          <div key={opening.id} className="lesson-card">
            <div className="lesson-card__info">
              <h3>{opening.title}</h3>
              {opening.eco && <span className="lesson-card__eco">{opening.eco}</span>}
              <p>{opening.intro}</p>
            </div>
            <div className="lesson-card__actions">
              <button type="button" onClick={() => onStart(opening.id, 'learn')}>
                Learn
              </button>
              <button type="button" onClick={() => onStart(opening.id, 'practice')}>
                Practice
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
