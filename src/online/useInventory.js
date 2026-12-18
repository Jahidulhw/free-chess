import { useEffect, useReducer } from 'react'

export const BITE_MS = 1600
const initial = { item: null, eating: false, eaten: false }

function changeSlot(state, action) {
  if (action === 'reset') return initial
  if (state.eating) return action === 'finish' ? { ...initial, eaten: true } : state
  if (action === 'eat' && state.item === 'sandwich') return { ...state, eating: true }
  if (action === 'sandwich' && state.eaten) return state
  if (action !== 'sandwich' && action !== 'controller') return state
  return { ...state, item: state.item === action ? null : action }
}

export function useInventory() {
  const [state, dispatch] = useReducer(changeSlot, initial)
  useEffect(() => {
    if (!state.eating) return
    const id = setTimeout(() => dispatch('finish'), BITE_MS)
    return () => clearTimeout(id)
  }, [state.eating])
  return { ...state, dispatch }
}
