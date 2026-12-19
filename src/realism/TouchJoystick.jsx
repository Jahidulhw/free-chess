import { useEffect, useRef } from 'react'

// The walk controller samples the stick each frame. Keep the pointer and
// knob out of React state so a thumb movement doesn't rerender the scene.
export function TouchJoystick({ onMove }) {
  const stick = useRef(null)
  const pointer = useRef(null)

  useEffect(() => {
    const element = stick.current
    function reset(event) {
      if (event?.type === 'lostpointercapture' && event.pointerId !== pointer.current) return
      pointer.current = null
      onMove(0, 0)
      element.style.removeProperty('--x')
      element.style.removeProperty('--y')
    }
    window.addEventListener('blur', reset)
    window.addEventListener('resize', reset)
    document.addEventListener('visibilitychange', reset)
    element.addEventListener('lostpointercapture', reset)
    return () => {
      reset()
      window.removeEventListener('blur', reset)
      window.removeEventListener('resize', reset)
      document.removeEventListener('visibilitychange', reset)
      element.removeEventListener('lostpointercapture', reset)
    }
  }, [onMove])

  function move(event) {
    if (pointer.current !== event.pointerId) return
    const element = event.currentTarget
    const rect = element.getBoundingClientRect()
    const dx = event.clientX - rect.left - rect.width / 2
    const dy = event.clientY - rect.top - rect.height / 2
    const radius = rect.width * 0.32
    const length = Math.hypot(dx, dy)
    const scale = length < radius * 0.1 ? 0 : 1 / Math.max(radius, length)
    onMove(dx * scale, -dy * scale)
    element.style.setProperty('--x', dx * scale * radius + 'px')
    element.style.setProperty('--y', dy * scale * radius + 'px')
  }

  return (
    <div
      ref={stick}
      className="touch-joystick"
      role="group"
      aria-label="Drag to walk"
      onPointerDown={(event) => {
        if (pointer.current !== null) return
        pointer.current = event.pointerId
        event.currentTarget.setPointerCapture(event.pointerId)
        move(event)
      }}
      onPointerMove={move}
    />
  )
}
