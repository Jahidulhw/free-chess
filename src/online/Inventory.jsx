import { useEffect } from 'react'
import './inventory.css'

const keys = {
  Digit1: 'sandwich', Numpad1: 'sandwich',
  Digit2: 'controller', Numpad2: 'controller',
  KeyG: 'eat',
}

export function InventoryBar({ inventory }) {
  const { item, eating, eaten, dispatch } = inventory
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
  const foodAction = eaten ? 'Empty' : eating ? 'Eating…' : food ? 'Eat · G' : 'Popeyes'
  return (
    <div className="online-inventory" data-online-inventory="" role="group" aria-label="Inventory">
      <button type="button" data-slot="1" aria-pressed={food} disabled={eating || eaten}
        aria-label={`Popeyes chicken sandwich, ${food ? foodAction : eaten ? 'empty' : 'equip'}`}
        title={eaten ? 'Refills next game' : food ? 'Eat (G) or stow (1)' : 'Equip Popeyes chicken sandwich (1)'}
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
    </div>
  )
}
