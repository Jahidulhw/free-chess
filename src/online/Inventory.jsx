import { useRef, useEffect } from 'react'
import { usable } from './useInventory'
import based from './based.svg'
import face from './madFace.svg'
import './inventory.css'

const slots = {
  sandwich: { label: 'Popeyes', name: 'Popeyes chicken sandwich', action: 'Eat', busy: 'Nom nom…' },
  controller: { label: 'Xbox', name: 'Xbox controller', action: 'Stow' },
  vape: { label: 'Mad Labs', name: 'Mad Labs vape', action: 'Hit', busy: 'Hhhaaah…' },
  weights: { label: 'Weights', name: 'Dumbbells', action: 'Lift', busy: 'Lifting…' },
  spray: { label: 'BASED', name: 'BASED Santal Sea Salt Spray', action: 'Spray', busy: 'Styling…' },
  mirror: { label: 'Mirror', name: 'Pocket mirror', action: 'Look', busy: 'Lower' },
}

function ItemIcon({ item }) {
  if (item === 'vape') return <VapeIcon />
  if (item === 'sandwich' || item === 'controller') {
    const file = item === 'sandwich' ? 'chicken-sandwich' : 'controller'
    return <img src={`/realism/models/items/${file}.webp`} alt="" draggable="false" />
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 64 52" height="45">
      <defs>
        <linearGradient id={item + '-metal'} x2="1" y2=".5">
          <stop stopColor="#76838f" /><stop offset=".35" stopColor="#fff" />
          <stop offset=".65" stopColor="#9aadb5" /><stop offset="1" stopColor="#455461" />
        </linearGradient>
      </defs>
      {item === 'weights' && (
        <g transform="rotate(-30 32 26)">
          <rect x="4" y="22" width="56" height="8" rx="3" fill="url(#weights-metal)" />
          {[13, 51].map(x => (
            <g key={x} transform={`translate(${x} 26)`}>
              <path d="M-8-12 -4-17H5L9-12V12L5 17H-4L-8 12Z" fill="#191e22" stroke="#929ba2" />
              <path d="M-7-10H8M-7 10H8" stroke="#fa982b" strokeWidth="3" />
              <text textAnchor="middle" y="4" fontSize="10" fontWeight="bold" fill="white">20</text>
            </g>
          ))}
        </g>
      )}
      {item === 'spray' && (
        <g transform="rotate(-12 32 26)">
          <path d="M28 13V2h8v11" fill="#19191d" stroke="#878388" />
          <rect x="26" y="9" width="12" height="6" fill="#454448" />
          <rect x="21" y="14" width="22" height="36" rx="6" fill="#151416" stroke="#999293" />
          <image href={based} x="23" y="18" width="18" height="30" />
        </g>
      )}
      {item === 'mirror' && (
        <g transform="rotate(24 32 26)">
          <rect x="29" y="29" width="6" height="23" rx="3" fill="#e3ae60" />
          <circle cx="32" cy="18" r="16" fill="url(#mirror-metal)" stroke="#f2c67c" strokeWidth="3" />
          <path d="m24 20 9-11m-4 16L40 12" stroke="#fff" strokeWidth="2" opacity=".8" />
        </g>
      )}
    </svg>
  )
}

// Little pink-and-red Mad Labs icon for the slot
function VapeIcon() {
  return (
    <svg viewBox="0 0 356 675" height="45" aria-hidden="true">
      <defs>
        <linearGradient id="madlabs">
          <stop stopColor="#ac4e52" />
          <stop offset=".12" stopColor="#ffb3aa" />
          <stop offset=".7" stopColor="#ed8586" />
          <stop offset="1" stopColor="#b75e68" />
        </linearGradient>
      </defs>
      <path d="M1 195h354l-3 402q0 78-72 78H76q-72 0-72-78z" fill="url(#madlabs)" />
      <path d="M0 198Q0 133 30 113L66 76h134Q206 104 271 105 356 105 356 198Z" fill="#e21529" />
      <path d="M53 80 65 12Q68 1 80 1h112q15 0 18 12l12 67q-84 14-169 0" fill="#ffbbb1" />
      <image href={face} x="25" y="253" width="306" height="370" />
    </svg>
  )
}

export function InventoryBar({ inventory, touch }) {
  const { item, using, items, dispatch } = inventory
  useEffect(() => {
    function handleKey(event) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
      if (event.target.isContentEditable || event.target.closest?.('input, textarea, select')) return
      const digit = event.code.match(/^(?:Digit|Numpad)([123])$/)
      const action = event.code === 'KeyG' ? 'use' : digit && items[digit[1] - 1]
      if (!action) return
      event.preventDefault()
      dispatch(action)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [dispatch, items])

  const timer = useRef(null)
  const held = useRef(false)
  function cancelHold() {
    clearTimeout(timer.current)
  }
  useEffect(() => cancelHold, [])

  function slot(name) {
    return {
      onPointerDown(event) {
        if (!touch || !event.isPrimary) return
        cancelHold()
        held.current = false
        event.currentTarget.setPointerCapture(event.pointerId)
        timer.current = setTimeout(() => {
          held.current = true
          if (item !== name) dispatch(name)
          dispatch('use')
        }, 450)
      },
      onLostPointerCapture: cancelHold,
      onPointerCancel: cancelHold,
      onPointerUp: cancelHold,
      onClick(event) {
        if (!held.current || !event.detail) dispatch(item === name ? 'use' : name)
        held.current = false
      },
    }
  }

  const locked = using && item !== 'mirror'
  return (
    <div className="online-inventory" data-online-inventory="" role="group" aria-label="Inventory">
      {items.map((id, i) => {
        const { action, busy, name, label } = slots[id]
        const active = item === id
        const verb = active && using ? busy : action
        const key = usable(id) ? 'G' : i + 1
        const text = touch || locked ? verb : `${verb} · ${key}`
        return (
          <button key={id} type="button" data-slot={i + 1} aria-pressed={active} disabled={locked}
            aria-label={`${name}, ${active ? text : 'equip'}`}
            title={active && usable(id) ? `${verb} (G) or stow (${i + 1})` : `${active ? 'Stow' : 'Equip'} ${name} (${i + 1})`}
            {...(usable(id) ? slot(id) : { onClick: () => dispatch(id) })}>
            <kbd>{i + 1}</kbd>
            <ItemIcon item={id} />
            <span aria-live="polite">{active ? text : label}</span>
          </button>
        )
      })}
      {touch && usable(item) && (
        <div className="touch-actions">
          <button type="button" disabled={locked} onClick={() => dispatch('use')}>Use</button>
          <button type="button" disabled={locked} onClick={() => dispatch(item)}>Stow</button>
        </div>
      )}
    </div>
  )
}
