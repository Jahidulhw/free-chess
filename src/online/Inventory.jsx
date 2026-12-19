import { useRef, useEffect } from 'react'
import { usable } from './useInventory'
import face from './madFace.svg'
import './inventory.css'

const slots = {
  sandwich: { label: 'Popeyes', name: 'Popeyes chicken sandwich', action: 'Eat', busy: 'Nom nom…' },
  controller: { label: 'Xbox', name: 'Xbox controller', action: 'Stow' },
  vape: { label: 'Mad Labs', name: 'Mad Labs vape', action: 'Hit', busy: 'Hhhaaah…' },
  muha: { label: 'Muha', name: 'Muha Meds Horchata', action: 'Hit', busy: 'Hhhaaah…' },
  geekbar: { label: 'Geek Bar', name: 'Geek Bar Pulse', action: 'Hit', busy: 'Hhhaaah…' },
  weights: { label: 'Weights', name: 'Dumbbells', action: 'Lift', busy: 'Lifting…' },
  spray: { label: 'BASED', name: 'BASED Santal Sea Salt Spray', action: 'Spray', busy: 'Styling…' },
  mirror: { label: 'Mirror', name: 'Pocket mirror', action: 'Look', busy: 'Lower' },
  'hot-chicken': { label: "Dave's Hot Chicken", name: "Dave's Hot Chicken sandwich", action: 'Eat', busy: 'Crunch…' },
  cologne: { label: 'Le Male in Blue', name: 'Jean Paul Gaultier Le Male in Blue Eau de Parfum', action: 'Spray', busy: 'Spraying…' },
  sneakers: { label: 'Balenciaga', name: 'Balenciaga sneakers', action: 'Wear', busy: 'Lacing…' },
}

function ItemIcon({ item }) {
  if (item === 'vape') return <VapeIcon />
  if (item === 'muha' || item === 'geekbar') {
    // Show just the device from the same reference sheet used by the 3D shell.
    const muha = item === 'muha'
    const size = muha ? 1600 : 474
    const outline = muha
      ? 'M1036 698 Q1030 505 1185 500 Q1335 500 1336 698 L1329 1300 Q1328 1436 1210 1436 H1145 Q1018 1433 1019 1300 L1027 705 Z'
      : 'M207 68 L211 37 Q214 30 238 34 Q245 35 246 45 L250 72 L280 79 Q295 81 295 100 V222 Q292 243 266 240 L201 228 Q185 224 185 204 V87 Q185 70 207 68Z'
    return (
      <svg viewBox={muha ? '1016 496 324 944' : '182 30 116 213'} aria-hidden="true">
        <clipPath id={item}><path d={outline} /></clipPath>
        <image href={`/realism/models/items/${item}.webp`} width={size} height={size} clipPath={`url(#${item})`} />
      </svg>
    )
  }
  const file = item === 'sandwich' ? 'chicken-sandwich' : item
  return <img src={`/realism/models/items/${file}.webp`} alt="" draggable="false" />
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
  const { item, using, items, down, dispatch } = inventory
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

  const locked = down || (using && item !== 'mirror')
  return (
    <div className="online-inventory" data-online-inventory={inventory.character.id} role="group" aria-label="Inventory">
      {items.map((id, i) => {
        const { action, busy, name, label } = slots[id]
        const shoes = id === 'sneakers'
        const worn = shoes && inventory.sneakersOn
        const active = item === id
        const verb = active && down ? 'Dizzy…' : active && using
          ? (worn ? 'Unlacing…' : busy)
          : (worn ? 'Remove' : action)
        const handheld = !shoes && usable(id)
        const text = touch || (active && locked) ? verb : `${verb} · ${handheld ? 'G' : i + 1}`
        const toggle = shoes ? verb : active ? 'Stow' : 'Equip'
        const title = active && handheld ? `${verb} (G) or stow (${i + 1})` : `${toggle} ${name} (${i + 1})`
        return (
          <button key={id} type="button" data-slot={i + 1} aria-pressed={active || worn} disabled={locked}
            aria-label={`${name}, ${active || shoes ? text : 'equip'}`} title={title}
            {...(handheld ? slot(id) : { onClick: () => dispatch(id) })}>
            <kbd>{i + 1}</kbd>
            <ItemIcon item={id} />
            <span aria-live="polite">{active || worn ? text : label}</span>
          </button>
        )
      })}
      {touch && item !== 'sneakers' && usable(item) && (
        <div className="touch-actions">
          <button type="button" disabled={locked} onClick={() => dispatch('use')}>Use</button>
          <button type="button" disabled={locked} onClick={() => dispatch(item)}>Stow</button>
        </div>
      )}
    </div>
  )
}
