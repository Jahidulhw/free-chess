import { useEffect, useReducer } from 'react'
import { playNomNomNom } from './nomSound'

export const BITE_MS = 1600
const initial = { item: null, eating: false }

function changeSlot(state, action) {
  if (action === 'reset') return initial
  // The sandwich never runs out: after a bite you're still holding a whole one
  if (state.eating) return action === 'finish' ? { ...state, eating: false } : state
  if (action === 'eat' && state.item === 'sandwich') return { ...state, eating: true }
  if (action !== 'sandwich' && action !== 'controller') return state
  return { ...state, item: state.item === action ? null : action }
}

export function useInventory() {
  const [state, dispatch] = useReducer(changeSlot, initial)
  useEffect(() => {
    if (!state.eating) return
    // Noms land on the two chomps of the bite animation (holdPose.js)
    playNomNomNom(BITE_MS * 0.0003)
    playNomNomNom(BITE_MS * 0.00078)
    const id = setTimeout(() => dispatch('finish'), BITE_MS)
    return () => clearTimeout(id)
  }, [state.eating])
  return { ...state, dispatch }
}
