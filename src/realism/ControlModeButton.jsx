import { useRealism } from './RealismContext'

const modes = [
  { id: 'auto', label: 'Auto' },
  { id: 'touch', label: 'Touch' },
  { id: 'mouse', label: 'Mouse & keyboard' },
]

export function ControlModeButton() {
  const { controlMode, setControlMode } = useRealism()
  const index = modes.findIndex((mode) => mode.id === controlMode)
  const next = modes[(index + 1) % modes.length]

  return (
    <button
      type="button"
      className="control-mode"
      title={`Switch to ${next.label}`}
      onClick={() => setControlMode(next.id)}
    >
      Controls: {modes[index].label} <span aria-hidden="true">↻</span>
    </button>
  )
}
