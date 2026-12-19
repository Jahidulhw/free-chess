import { useEffect, useReducer } from 'react'
import { playNomNomNom, playVapeHit } from './nomSound'
import { addMadHit, clearMadFeeling } from './madFeeling'

export const BITE_MS = 1600
// Raise, inhale, lower. The exhale starts as it comes down (EXHALE_AT of the way through)
export const HIT_MS = 2200
export const EXHALE_AT = 0.62
export const ITEMS = ['sandwich', 'controller', 'vape']
export const usable = (item) => item === 'sandwich' || item === 'vape'
export const itemDurationMs = (item) => (item === 'vape' ? HIT_MS : BITE_MS)
const initial = { item: null, eating: false }

function changeSlot(state, action) {
  if (action === 'reset') return initial
  // Nothing runs out: after a bite or a hit you're still holding a whole one
  if (state.eating) return action === 'finish' ? { ...state, eating: false } : state
  if (action === 'eat' && usable(state.item)) return { ...state, eating: true }
  if (!ITEMS.includes(action)) return state
  return { ...state, item: state.item === action ? null : action }
}

export function useInventory() {
  const [state, dispatch] = useReducer(changeSlot, initial)
  useEffect(() => {
    if (state === initial) clearMadFeeling()
  }, [state])
  useEffect(() => {
    if (!state.eating) return
    const ms = itemDurationMs(state.item)
    let feel
    if (state.item === 'vape') {
      playVapeHit((ms * EXHALE_AT) / 1000)
      feel = setTimeout(() => addMadHit(), ms * EXHALE_AT)
    } else {
      // Noms land on the two chomps of the bite animation (holdPose.js)
      playNomNomNom(BITE_MS * 0.0003)
      playNomNomNom(BITE_MS * 0.00078)
    }
    const id = setTimeout(() => dispatch('finish'), ms)
    return () => { clearTimeout(id); clearTimeout(feel) }
    // The item can't change mid-use (the reducer ignores it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.eating])
  return { ...state, dispatch }
}
