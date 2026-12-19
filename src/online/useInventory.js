import { useEffect, useReducer } from 'react'
import { playEquipment, playNomNomNom, playVapeHit } from './nomSound'
import { addMadHit, clearMadFeeling } from './madFeeling'
import { isVape } from './vapes'

export const BITE_MS = 1600
export const HIT_MS = 2200
export const EXHALE_AT = 0.62
const durations = { sandwich: BITE_MS, weights: 2400, spray: 2000 }
export const usable = item => item === 'mirror' || isVape(item) || Object.hasOwn(durations, item)
export const itemDurationMs = item => isVape(item) ? HIT_MS : durations[item]
const initial = { item: null, using: false, styled: false }

function changeSlot(state, action, items) {
  if (action === 'reset') return initial
  if (action === 'style') return { ...state, styled: true }
  if (action === 'fade') return { ...state, styled: false }
  if (action === 'finish') return { ...state, using: false }
  // Mirror inspection is a toggle. It can be stowed or switched out at any time.
  if (state.using && state.item !== 'mirror') return state
  if (action === 'use' && usable(state.item)) return { ...state, using: !state.using }
  if (!items?.includes(action)) return state
  return { ...state, item: state.item === action ? null : action, using: false }
}

export function useInventory(character) {
  const { items } = character
  const [state, dispatch] = useReducer((s, action) => changeSlot(s, action, items), initial)
  const { item, using, styled } = state
  const spraying = using && item === 'spray'
  useEffect(() => {
    if (state === initial) clearMadFeeling()
  }, [state])
  useEffect(() => {
    if (!styled || spraying) return
    const id = setTimeout(() => dispatch('fade'), 20000)
    return () => clearTimeout(id)
  }, [styled, spraying])
  useEffect(() => {
    if (!using || item === 'mirror') return
    const ms = itemDurationMs(item)
    let effect
    if (isVape(item)) {
      playVapeHit((ms * EXHALE_AT) / 1000)
      effect = setTimeout(() => addMadHit(), ms * EXHALE_AT)
    } else if (item === 'sandwich') {
      playNomNomNom(BITE_MS * 0.0003)
      playNomNomNom(BITE_MS * 0.00078)
    } else {
      playEquipment(item, ms)
      if (item === 'spray') effect = setTimeout(() => dispatch('style'), ms * .4)
    }
    const id = setTimeout(() => dispatch('finish'), ms)
    return () => { clearTimeout(id); clearTimeout(effect) }
  }, [using, item])
  return { ...state, items, hasVape: items?.some(isVape), character, dispatch }
}
