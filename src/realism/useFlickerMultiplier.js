import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'

// A single shared flicker schedule — used to drive both the room's tube/area
// lights and the bot's eyes, so they flicker from the exact same random
// events instead of two unsynced timers. Must be called from a component
// rendered inside <Canvas> (it uses useFrame). Pass `externalRef` to have it
// drive a ref created by an ancestor outside the Canvas tree, instead of
// returning one of its own.
export function useFlickerMultiplier(flicker, onFlickerSound, externalRef) {
  const ownRef = useRef(1)
  const multiplierRef = externalRef ?? ownRef
  const flickeringRef = useRef(false)
  const nextFlickerAt = useRef(2 + Math.random() * 4)

  function runFlickerSequence() {
    const steps = [0.02, 1, 0.3, 1, 0.01, 1]
    let i = 0
    const tick = () => {
      if (i >= steps.length) {
        flickeringRef.current = false
        return
      }
      multiplierRef.current = steps[i]
      i += 1
      setTimeout(tick, 55 + Math.random() * 70)
    }
    tick()
  }

  useFrame((state) => {
    if (!flicker) {
      multiplierRef.current = 1
      return
    }
    const t = state.clock.elapsedTime
    if (!flickeringRef.current && t > nextFlickerAt.current) {
      flickeringRef.current = true
      nextFlickerAt.current = t + 4 + Math.random() * 7
      onFlickerSound?.()
      runFlickerSequence()
    }
  })

  return multiplierRef
}
