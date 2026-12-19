import { useRef, useState } from 'react'
import { useMusic } from '../music/MusicContext'

export function MusicSection() {
  const {
    playlist,
    currentTrackId,
    isPlaying,
    shuffle,
    repeat,
    addFiles,
    addYoutubeUrl,
    removeTrack,
    renameTrack,
    reorderTrack,
    selectTrack,
    toggle,
    toggleShuffle,
    cycleRepeat,
  } = useMusic()

  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [youtubeError, setYoutubeError] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editingName, setEditingName] = useState('')
  const dragIndexRef = useRef(null)
  const fileInputRef = useRef(null)

  function handleFileChange(e) {
    const files = e.target.files
    e.target.value = ''
    if (files && files.length > 0) addFiles(files)
  }

  async function handleAddYoutube(e) {
    e.preventDefault()
    if (!youtubeUrl.trim()) return
    setYoutubeError(null)
    try {
      await addYoutubeUrl(youtubeUrl)
      setYoutubeUrl('')
    } catch (err) {
      setYoutubeError(err.message || 'Could not add that link.')
    }
  }

  function startEditing(track) {
    setEditingId(track.id)
    setEditingName(track.name)
  }

  function commitEditing() {
    if (editingId && editingName.trim()) renameTrack(editingId, editingName.trim())
    setEditingId(null)
  }

  function handleDragStart(index) {
    dragIndexRef.current = index
  }

  function handleDragOver(e) {
    e.preventDefault()
  }

  function handleDrop(index) {
    const from = dragIndexRef.current
    dragIndexRef.current = null
    if (from === null || from === index) return
    reorderTrack(from, index)
  }

  return (
    <section className="home-screen__section">
      <h2>Music</h2>
      <p className="home-screen__hint">Upload audio files or paste a YouTube link, then play while you play.</p>

      <div className="music-add-row">
        <button type="button" onClick={() => fileInputRef.current?.click()}>
          Upload audio
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          multiple
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
        <form className="music-add-row__youtube" onSubmit={handleAddYoutube}>
          <input
            type="text"
            placeholder="Paste a YouTube video or playlist link"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
          />
          <button type="submit">Add</button>
        </form>
      </div>
      {youtubeError && <p className="home-screen__error">{youtubeError}</p>}

      {playlist.length === 0 ? (
        <p className="home-screen__hint">No tracks yet — upload a file or paste a link above.</p>
      ) : (
        <>
          <div className="music-playlist-controls">
            <button type="button" className={shuffle ? 'active' : ''} onClick={toggleShuffle}>
              Shuffle {shuffle ? 'on' : 'off'}
            </button>
            <button type="button" className={repeat !== 'off' ? 'active' : ''} onClick={cycleRepeat}>
              Repeat: {repeat}
            </button>
          </div>

          <ul className="music-playlist">
            {playlist.map((track, index) => (
              <li
                key={track.id}
                className={`music-playlist__row${track.id === currentTrackId ? ' music-playlist__row--active' : ''}`}
                draggable
                onDragStart={() => handleDragStart(index)}
                onDragOver={handleDragOver}
                onDrop={() => handleDrop(index)}
              >
                <span className="music-playlist__handle" aria-hidden="true">⠿</span>
                {playlist.length > 1 && (
                  <button type="button" className="music-playlist__raise" disabled={!index}
                    aria-label="Move track up" onClick={() => reorderTrack(index, index - 1)}>
                    ↑
                  </button>
                )}
                <button
                  type="button"
                  className="music-playlist__play"
                  onClick={() => (track.id === currentTrackId ? toggle() : selectTrack(track.id))}
                  aria-label={track.id === currentTrackId && isPlaying ? 'Pause' : 'Play'}
                >
                  {track.id === currentTrackId && isPlaying ? '⏸' : '▶'}
                </button>

                {editingId === track.id ? (
                  <input
                    type="text"
                    className="music-playlist__name-input"
                    value={editingName}
                    autoFocus
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={commitEditing}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEditing()
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                  />
                ) : (
                  <span className="music-playlist__name" onDoubleClick={() => startEditing(track)}>
                    {track.name}
                    {track.kind === 'youtube' ? ' (YouTube)' : ''}
                  </span>
                )}

                <button
                  type="button"
                  className="music-playlist__rename"
                  onClick={() => startEditing(track)}
                  aria-label="Rename"
                >
                  ✎
                </button>
                <button
                  type="button"
                  className="music-playlist__delete"
                  onClick={() => removeTrack(track.id)}
                  aria-label="Delete"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
