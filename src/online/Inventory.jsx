import { useRef, useEffect } from 'react'
import face from './madFace.svg'
import './inventory.css'

const keys = {
  Digit1: 'sandwich', Numpad1: 'sandwich',
  Digit2: 'controller', Numpad2: 'controller',
  Digit3: 'vape', Numpad3: 'vape',
  KeyG: 'eat',
}

// Little pink-and-red Mad Labs icon for the slot
function VapeIcon() {
  return (
    <svg viewBox="0 0 356 675" height="45" aria-hidden="true" className="online-inventory-vape">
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
  const { item, eating, dispatch } = inventory
  useEffect(() => {
    function handleKey(event) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
      if (event.target.isContentEditable || event.target.closest?.('input, textarea, select')) return
      const action = keys[event.code]
      if (!action) return
      event.preventDefault()
      dispatch(action)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [dispatch])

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
          dispatch('eat')
        }, 450)
      },
      onLostPointerCapture: cancelHold,
      onPointerCancel: cancelHold,
      onPointerUp: cancelHold,
      onClick(event) {
        if (!held.current || !event.detail) dispatch(item === name ? 'eat' : name)
        held.current = false
      },
    }
  }

  const food = item === 'sandwich'
  const pad = item === 'controller'
  const vape = item === 'vape'
  const foodAction = eating && food ? 'Nom nom…' : food ? (touch ? 'Eat' : 'Eat · G') : 'Popeyes'
  const vapeAction = eating && vape ? 'Hhhaaah…' : vape ? (touch ? 'Hit' : 'Hit · G') : 'Mad Labs'
  return (
    <div className="online-inventory" data-online-inventory="" role="group" aria-label="Inventory">
      <button type="button" data-slot="1" aria-pressed={food} disabled={eating}
        aria-label={`Popeyes chicken sandwich, ${food ? foodAction : 'equip'}`}
        title={food ? 'Eat (G) — it never runs out — or stow (1)' : 'Equip Popeyes chicken sandwich (1)'}
        {...slot('sandwich')}>
        <kbd>1</kbd>
        <img src="/realism/models/items/chicken-sandwich.webp" alt="" draggable="false" />
        <span aria-live="polite">{foodAction}</span>
      </button>
      <button type="button" data-slot="2" aria-pressed={pad} disabled={eating}
        aria-label={`${pad ? 'Stow' : 'Equip'} Xbox controller`}
        title={pad ? 'Stow controller (2)' : 'Equip Xbox controller (2)'}
        onClick={() => dispatch('controller')}>
        <kbd>2</kbd>
        <img src="/realism/models/items/controller.webp" alt="" draggable="false" />
        <span>{pad ? (touch ? 'Stow' : 'Stow · 2') : 'Xbox'}</span>
      </button>
      <button type="button" data-slot="3" aria-pressed={vape} disabled={eating}
        aria-label={`Mad Labs vape, ${vape ? vapeAction : 'equip'}`}
        title={vape ? 'Take a hit (G) — it never runs out — or stow (3)' : 'Equip Mad Labs vape (3)'}
        {...slot('vape')}>
        <kbd>3</kbd>
        <VapeIcon />
        <span aria-live="polite">{vapeAction}</span>
      </button>
      {touch && (food || vape) && (
        <div className="touch-actions">
          <button type="button" disabled={eating} onClick={() => dispatch('eat')}>Use</button>
          <button type="button" disabled={eating} onClick={() => dispatch(item)}>Stow</button>
        </div>
      )}
    </div>
  )
}
