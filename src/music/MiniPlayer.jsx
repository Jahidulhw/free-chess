import { useState } from 'react'
import { useMusic } from './MusicContext'

const REPEAT_LABELS = { off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' }
const REPEAT_GLYPHS = { off: '↻', all: '↻', one: '↻¹' }

export function MiniPlayer() {
  const { playlist, currentTrack, isPlaying, musicVolume, shuffle, repeat, playbackError, toggle, next, prev, setVolume, toggleShuffle, cycleRepeat } =
    useMusic()
  const [collapsed, setCollapsed] = useState(false)

  if (playlist.length === 0) return null

  if (collapsed) {
    return (
      <div className="mini-player mini-player--collapsed">
        <button type="button" className="mini-player__expand" onClick={() => setCollapsed(false)}>
          ▲ {currentTrack ? currentTrack.name : 'Music'}
        </button>
      </div>
    )
  }

  return (
    <div className="mini-player">
      {playbackError && <p className="mini-player__error">{playbackError}</p>}
      <div className="mini-player__row">
        <div className="mini-player__track">
          <span className="mini-player__name">{currentTrack ? currentTrack.name : 'No track selected'}</span>
        </div>

        <div className="mini-player__controls">
          <button
            type="button"
            className={shuffle ? 'active' : ''}
            title="Shuffle"
            aria-label="Shuffle"
            onClick={toggleShuffle}
          >
            ⤨
          </button>
          <button type="button" title="Previous" aria-label="Previous" onClick={prev}>
            ⏮
          </button>
          <button type="button" title={isPlaying ? 'Pause' : 'Play'} aria-label={isPlaying ? 'Pause' : 'Play'} onClick={toggle}>
            {isPlaying ? '⏸' : '▶'}
          </button>
          <button type="button" title="Next" aria-label="Next" onClick={next}>
            ⏭
          </button>
          <button
            type="button"
            className={repeat !== 'off' ? 'active' : ''}
            title={REPEAT_LABELS[repeat]}
            aria-label={REPEAT_LABELS[repeat]}
            onClick={cycleRepeat}
          >
            {REPEAT_GLYPHS[repeat]}
          </button>
        </div>

        <div className="mini-player__volume">
          <span aria-hidden="true">🔊</span>
          <input
            type="range"
            min="0"
            max="100"
            value={musicVolume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Music volume"
          />
        </div>

        <button
          type="button"
          className="mini-player__collapse"
          title="Collapse"
          aria-label="Collapse player"
          onClick={() => setCollapsed(true)}
        >
          ▼
        </button>
      </div>
    </div>
  )
}
