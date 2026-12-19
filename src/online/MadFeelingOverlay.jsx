import { useEffect, useRef, useState } from 'react'
import { clearMadFeeling, madIntensity } from './madFeeling'

// What a Mad Labs hit feels like, on your own screen only: people describe it
// as relaxed, happy and euphoric. So the room slowly sways, colours warm up and
// drift, light blooms softly, the edges go dreamy-blurry, and a calm label shows.
export function MadFeelingOverlay({ shellRef }) {
  const glow = useRef(null)
  const edges = useRef(null)
  const [label, setLabel] = useState(false)

  useEffect(() => {
    let frame = 0
    let shown = false
    function tick() {
      frame = requestAnimationFrame(tick)
      const now = performance.now()
      const k = madIntensity(now)
      const canvas = shellRef.current?.querySelector('canvas')
      const s = now / 1000
      if (canvas) {
        if (k > 0.001) {
          const sway = Math.sin(s * 0.55) * 0.9 * k
          const dx = Math.sin(s * 0.37) * 6 * k
          const dy = Math.cos(s * 0.29) * 4 * k
          canvas.style.transform = `translate(${dx}px, ${dy}px) rotate(${sway}deg) scale(${1 + 0.045 * k})`
          canvas.style.filter = `hue-rotate(${Math.sin(s * 0.21) * 28 * k}deg) saturate(${1 + 0.45 * k}) `
            + `brightness(${1 + 0.1 * k}) contrast(${1 - 0.06 * k}) sepia(${0.18 * k})`
        } else if (canvas.style.filter) {
          canvas.style.transform = ''
          canvas.style.filter = ''
        }
      }
      if (glow.current) glow.current.style.opacity = String(k * (0.8 + 0.2 * Math.sin(s * 0.9)))
      if (edges.current) edges.current.style.opacity = String(k)
      if ((k > 0.05) !== shown) setLabel((shown = k > 0.05))
    }
    tick()
    return () => {
      cancelAnimationFrame(frame)
      clearMadFeeling()
      const canvas = shellRef.current?.querySelector('canvas')
      if (canvas) canvas.style.transform = canvas.style.filter = ''
    }
  }, [shellRef])

  return (
    <>
      <div ref={edges} className="mad-feeling-edges" aria-hidden="true" />
      <div ref={glow} className="mad-feeling-glow" aria-hidden="true" />
      {label && <div className="mad-feeling-label" role="status">😌 feeling relaxed…</div>}
    </>
  )
}
