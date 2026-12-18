import { useState } from 'react'
import { useRealism } from './RealismContext'

const QUALITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

export function RealismSettingsPanel({ isFullscreen, onToggleFullscreen }) {
  const {
    quality,
    setQuality,
    flicker,
    setFlicker,
    ambientVolume,
    setAmbientVolume,
    roomLightOn,
    setRoomLightOn,
    mouseLook,
    setMouseLook,
    setEnabled,
    scaresEnabled,
    setScaresEnabled,
  } = useRealism()
  const [open, setOpen] = useState(false)

  return (
    <div className={`realism-settings${open ? ' realism-settings--open' : ''}`}>
      <button type="button" className="realism-settings__toggle" onClick={() => setOpen((v) => !v)}>
        ⚙ Realism settings
      </button>
      {open && (
        <div className="realism-settings__panel">
          <div className="realism-settings__row">
            <span>Quality</span>
            <div className="realism-settings__quality">
              {QUALITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={quality === opt.value ? 'active' : ''}
                  onClick={() => setQuality(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="realism-settings__row">
            <label htmlFor="realism-flicker">Flicker</label>
            <input
              id="realism-flicker"
              type="checkbox"
              checked={flicker}
              onChange={(e) => setFlicker(e.target.checked)}
            />
          </div>
          <div className="realism-settings__row">
            <span>Mouse look</span>
            <div className="realism-settings__quality">
              <button
                type="button"
                className={mouseLook === 'locked' ? 'active' : ''}
                onClick={() => setMouseLook('locked')}
              >
                Locked
              </button>
              <button
                type="button"
                className={mouseLook === 'drag' ? 'active' : ''}
                onClick={() => setMouseLook('drag')}
              >
                Drag
              </button>
            </div>
          </div>
          <div className="realism-settings__row">
            <label htmlFor="realism-scares">Scares</label>
            <input
              id="realism-scares"
              type="checkbox"
              checked={scaresEnabled}
              onChange={(e) => setScaresEnabled(e.target.checked)}
            />
          </div>
          <div className="realism-settings__row">
            <label htmlFor="realism-room-light">Room light</label>
            <input
              id="realism-room-light"
              type="checkbox"
              checked={roomLightOn}
              onChange={(e) => setRoomLightOn(e.target.checked)}
            />
          </div>
          <div className="realism-settings__row">
            <label htmlFor="realism-volume">Ambient sound</label>
            <input
              id="realism-volume"
              type="range"
              min="0"
              max="100"
              value={ambientVolume}
              onChange={(e) => setAmbientVolume(Number(e.target.value))}
            />
          </div>
          {onToggleFullscreen && (
            <button type="button" className="realism-settings__fullscreen" onClick={onToggleFullscreen}>
              {isFullscreen ? 'Exit full screen' : 'Full screen'}
            </button>
          )}
          <button type="button" className="realism-settings__exit" onClick={() => setEnabled(false)}>
            Exit Realism Mode
          </button>
        </div>
      )}
    </div>
  )
}
