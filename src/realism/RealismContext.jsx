import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { detectTouch, loadRealismState, saveRealismState, subscribeTouch } from './realismStorage'

const RealismContext = createContext(null)

export function RealismProvider({ children }) {
  const initial = useState(loadRealismState)[0]
  const [enabled, setEnabled] = useState(initial.enabled)
  const [controlMode, setControlMode] = useState(initial.controlMode)
  const detectedTouch = useSyncExternalStore(subscribeTouch, detectTouch)
  const [quality, setQuality] = useState(initial.quality)
  const [flicker, setFlicker] = useState(initial.flicker)
  const [ambientVolume, setAmbientVolume] = useState(initial.ambientVolume)
  const [roomLightOn, setRoomLightOn] = useState(initial.roomLightOn)
  const [mouseLook, setMouseLook] = useState(initial.mouseLook)
  const [board2dVisible, setBoard2dVisible] = useState(initial.board2dVisible)
  const [board2dSize, setBoard2dSize] = useState(initial.board2dSize)
  const [scaresEnabled, setScaresEnabled] = useState(initial.scaresEnabled)
  // 0 = natural seated view, 1 = near top-down — the seated scroll-zoom's
  // last-committed position, remembered across sessions.
  const [seatZoomT, setSeatZoomT] = useState(initial.seatZoomT)

  useEffect(() => {
    saveRealismState({
      enabled,
      controlMode,
      quality,
      flicker,
      ambientVolume,
      roomLightOn,
      mouseLook,
      board2dVisible,
      board2dSize,
      scaresEnabled,
      seatZoomT,
    })
  }, [
    enabled,
    controlMode,
    quality,
    flicker,
    ambientVolume,
    roomLightOn,
    mouseLook,
    board2dVisible,
    board2dSize,
    scaresEnabled,
    seatZoomT,
  ])

  const value = {
    enabled,
    setEnabled,
    controlMode,
    setControlMode,
    touch: controlMode === 'auto' ? detectedTouch : controlMode === 'touch',
    // A paired keyboard or manual control override doesn't change GPU limits.
    mobile: detectedTouch,
    quality: detectedTouch ? 'low' : quality,
    setQuality,
    flicker,
    setFlicker,
    ambientVolume,
    setAmbientVolume: (v) => setAmbientVolume(Math.max(0, Math.min(100, v))),
    roomLightOn,
    setRoomLightOn,
    mouseLook,
    setMouseLook,
    board2dVisible,
    setBoard2dVisible,
    board2dSize,
    setBoard2dSize,
    scaresEnabled,
    setScaresEnabled,
    seatZoomT,
    setSeatZoomT,
  }

  return <RealismContext.Provider value={value}>{children}</RealismContext.Provider>
}

export function useRealism() {
  const ctx = useContext(RealismContext)
  if (!ctx) throw new Error('useRealism must be used within a RealismProvider')
  return ctx
}
