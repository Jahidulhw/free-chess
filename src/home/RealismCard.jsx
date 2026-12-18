import { useRealism } from '../realism/RealismContext'
import '../realism/realism.css'

export function RealismCard() {
  const { enabled, setEnabled } = useRealism()

  return (
    <section className="home-screen__section">
      <div className="realism-card">
        <h3>Realism Mode</h3>
        <p>
          Walk around a dark concrete room and play at the table — a flickering fluorescent light, an
          empty chair across from you, and quiet ambient sound. Available in Vs Bot.
        </p>
        <button
          type="button"
          className={`realism-card__toggle${enabled ? ' active' : ''}`}
          onClick={() => setEnabled(!enabled)}
        >
          {enabled ? 'Realism Mode: On' : 'Realism Mode: Off'}
        </button>
      </div>
    </section>
  )
}
