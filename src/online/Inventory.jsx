import { useEffect } from 'react'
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
    <svg viewBox="0 0 40 90" height="45" aria-hidden="true" className="online-inventory-vape">
      <path d="M14 2h12l2 10H12z" fill="#ff8fb0" />
      <rect x="6" y="11" width="28" height="8" rx="2" fill="#d8213d" />
      <rect x="6" y="18" width="28" height="68" rx="4" fill="url(#madlabs)" />
      <defs>
        <linearGradient id="madlabs" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e8304a" />
          <stop offset="1" stopColor="#f59ab4" />
        </linearGradient>
      </defs>
      <rect x="11" y="24" width="18" height="12" rx="2" fill="#120a10" />
      <text x="20" y="33" fontSize="7" textAnchor="middle" fill="#9dffcf" fontWeight="700">100%</text>
      <text x="20" y="56" fontSize="8" textAnchor="middle" fill="#fff" fontWeight="900">MAD</text>
      <text x="20" y="65" fontSize="8" textAnchor="middle" fill="#fff" fontWeight="900">LABS</text>
    </svg>
  )
}

export function InventoryBar({ inventory }) {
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

  const food = item === 'sandwich'
  const pad = item === 'controller'
  const vape = item === 'vape'
  const foodAction = eating && food ? 'Nom nom…' : food ? 'Eat · G' : 'Popeyes'
  const vapeAction = eating && vape ? 'Hhhaaah…' : vape ? 'Hit · G' : 'Mad Labs'
  return (
    <div className="online-inventory" data-online-inventory="" role="group" aria-label="Inventory">
      <button type="button" data-slot="1" aria-pressed={food} disabled={eating}
        aria-label={`Popeyes chicken sandwich, ${food ? foodAction : 'equip'}`}
        title={food ? 'Eat (G) — it never runs out — or stow (1)' : 'Equip Popeyes chicken sandwich (1)'}
        onClick={() => dispatch(food ? 'eat' : 'sandwich')}>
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
        <span>{pad ? 'Stow · 2' : 'Xbox'}</span>
      </button>
      <button type="button" data-slot="3" aria-pressed={vape} disabled={eating}
        aria-label={`Mad Labs vape, ${vape ? vapeAction : 'equip'}`}
        title={vape ? 'Take a hit (G) — it never runs out — or stow (3)' : 'Equip Mad Labs vape (3)'}
        onClick={() => dispatch(vape ? 'eat' : 'vape')}>
        <kbd>3</kbd>
        <VapeIcon />
        <span aria-live="polite">{vapeAction}</span>
      </button>
    </div>
  )
}
