import { useRealism } from './RealismContext'
import { ControlModeButton } from './ControlModeButton'

const QUALITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

export function RealismSettingsPanel({ isFullscreen, onToggleFullscreen, touch, open, onToggle, onLeave, onUse2D }) {
  const {
    quality,
    mobile,
    setQuality,
    flicker,
    setFlicker,
    ambientVolume,
    setAmbientVolume,
    roomLightOn,
    setRoomLightOn,
    setEnabled,
    scaresEnabled,
    setScaresEnabled,
  } = useRealism()

  return (
    <div className={`realism-settings${open ? ' realism-settings--open' : ''}`}>
      <button type="button" className="realism-settings__toggle" aria-label="Realism settings" aria-expanded={open} onClick={onToggle}>
        ⚙{!touch && ' Realism settings'}
      </button>
      {open && (
        <div className="realism-settings__panel">
          <button type="button" className="realism-settings__fullscreen" onClick={onUse2D}>Use 2D board</button>
          <ControlModeButton />
          <div className="realism-settings__row">
            <span>Quality</span>
            {mobile ? <span>Low (mobile)</span> : (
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
            )}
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
            <span>{touch ? 'Touch' : 'Mouse look'}</span>
            <span>{touch ? 'Drag stick to walk · Swipe to look · Tap to play' : 'Free cursor · Shift for shift lock'}</span>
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
          <button type="button" className="realism-settings__exit" onClick={onLeave ?? (() => setEnabled(false))}>
            {onLeave ? 'Leave game' : 'Exit Realism Mode'}
          </button>
        </div>
      )}
    </div>
  )
}
