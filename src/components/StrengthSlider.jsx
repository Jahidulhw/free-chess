const LEVEL_LABELS = [
  { max: 2, label: 'Beginner' },
  { max: 6, label: 'Easy' },
  { max: 11, label: 'Intermediate' },
  { max: 16, label: 'Advanced' },
  { max: 20, label: 'Maximum' },
]

function labelForSkill(skill) {
  return LEVEL_LABELS.find((level) => skill <= level.max)?.label ?? 'Maximum'
}

export function StrengthSlider({ value, onChange, disabled }) {
  return (
    <div className="strength-slider">
      <label htmlFor="strength">
        Bot strength: <strong>{labelForSkill(value)}</strong> (Skill {value}/20)
      </label>
      <input
        id="strength"
        type="range"
        min="0"
        max="20"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  )
}
