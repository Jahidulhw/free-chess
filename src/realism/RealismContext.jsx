import { createContext, useContext, useEffect, useState } from 'react'
import { loadRealismState, saveRealismState } from './realismStorage'

const RealismContext = createContext(null)

export function RealismProvider({ children }) {
  const initial = useState(loadRealismState)[0]
  const [enabled, setEnabled] = useState(initial.enabled)
  const [quality, setQuality] = useState(initial.quality)
  const [flicker, setFlicker] = useState(initial.flicker)
  const [ambientVolume, setAmbientVolume] = useState(initial.ambientVolume)
  const [roomLightOn, setRoomLightOn] = useState(initial.roomLightOn)
  const [mouseLook, setMouseLook] = useState(initial.mouseLook)

  useEffect(() => {
    saveRealismState({ enabled, quality, flicker, ambientVolume, roomLightOn, mouseLook })
  }, [enabled, quality, flicker, ambientVolume, roomLightOn, mouseLook])

  const value = {
    enabled,
    setEnabled,
    quality,
    setQuality,
    flicker,
    setFlicker,
    ambientVolume,
    setAmbientVolume: (v) => setAmbientVolume(Math.max(0, Math.min(100, v))),
    roomLightOn,
    setRoomLightOn,
    mouseLook,
    setMouseLook,
  }

  return <RealismContext.Provider value={value}>{children}</RealismContext.Provider>
}

export function useRealism() {
  const ctx = useContext(RealismContext)
  if (!ctx) throw new Error('useRealism must be used within a RealismProvider')
  return ctx
}
