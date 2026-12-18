import { useState } from 'react'
import { useMusic } from '../music/MusicContext'

// The room radio's controls. It plays the app's saved music list (the same
// one as the Home page's Music section), so every link added here stays
// saved on this device for good, across games and refreshes.
export function RadioPanel({ onClose, sharedNote }) {
  const {
    playlist,
    currentTrack,
    isPlaying,
    playbackError,
    musicVolume,
    addYoutubeUrl,
    playYoutube,
    selectTrack,
    removeTrack,
    toggle,
    next,
    prev,
    setVolume,
  } = useMusic()
  const [link, setLink] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function handleAdd(e) {
    e.preventDefault()
    if (!link.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const track = await addYoutubeUrl(link)
      playYoutube(track)
      setLink('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="realism-radio"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
      }}
    >
      <div className="realism-radio__head">
        <span className="realism-radio__title">📻 Radio</span>
        <button type="button" className="realism-radio__close" onClick={onClose} title="Close (R)">
          ✕
        </button>
      </div>
      <p className="realism-radio__now">
        {currentTrack ? (
          <>
            <span className={`realism-radio__dot${isPlaying ? ' on' : ''}`} />
            {currentTrack.name}
          </>
        ) : (
          'Nothing tuned in yet — paste a link below'
        )}
      </p>
      <div className="realism-radio__controls">
        <button type="button" onClick={prev} disabled={playlist.length < 2} title="Previous">
          ⏮
        </button>
        <button type="button" className="realism-radio__play" onClick={toggle} disabled={playlist.length === 0}>
          {isPlaying ? '⏸ Pause' : '▶ Play'}
        </button>
        <button type="button" onClick={next} disabled={playlist.length < 2} title="Next">
          ⏭
        </button>
        <input
          type="range"
          min="0"
          max="100"
          value={musicVolume}
          onChange={(e) => setVolume(Number(e.target.value))}
          title="Volume"
          aria-label="Volume"
        />
      </div>
      <form className="realism-radio__add" onSubmit={handleAdd}>
        <input
          type="text"
          placeholder="Paste a YouTube link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
        <button type="submit" disabled={!link.trim() || busy}>
          {busy ? '…' : 'Add & play'}
        </button>
      </form>
      {(error || playbackError) && <p className="realism-radio__error">{error || playbackError}</p>}
      <ul className="realism-radio__list">
        {playlist.length === 0 && <li className="realism-radio__empty">No saved stations yet</li>}
        {playlist.map((t) => (
          <li key={t.id} className={t.id === currentTrack?.id ? 'active' : ''}>
            <button type="button" className="realism-radio__track" onClick={() => selectTrack(t.id)} title={t.name}>
              {t.kind === 'file' ? '🎵' : '▶'} {t.name}
            </button>
            <button type="button" className="realism-radio__remove" onClick={() => removeTrack(t.id)} title="Remove">
              ✕
            </button>
          </li>
        ))}
      </ul>
      <p className="realism-radio__note">
        Saved on this device for every game.
        {sharedNote ? ` ${sharedNote}` : ''}
      </p>
    </div>
  )
}
