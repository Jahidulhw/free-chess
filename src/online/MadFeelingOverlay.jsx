import { useEffect, useRef } from 'react'
import { useRealism } from '../realism/RealismContext'
import { clearMadFeeling, madHaunt, madIntensity, madPulse } from './madFeeling'

// Only move the rendered image. The board controls and the pose sent to the
// other player stay independent of the sway and the sudden push on exhale.
export function MadFeelingOverlay({ shellRef }) {
  const glow = useRef(null)
  const edges = useRef(null)
  const shadow = useRef(null)
  const { scaresEnabled } = useRealism()

  useEffect(() => clearMadFeeling, [])
  useEffect(() => {
    let frame = 0
    let canvas
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    function reset() {
      if (!canvas) return
      canvas.style.transform = canvas.style.filter = ''
      canvas = null
      for (const layer of [glow, edges, shadow]) {
        if (layer.current) layer.current.style.opacity = ''
      }
    }
    function tick() {
      frame = requestAnimationFrame(tick)
      const now = performance.now()
      const k = madIntensity(now)
      if (!k) return reset()
      if (!canvas?.isConnected) canvas = shellRef.current?.querySelector('canvas')
      if (!canvas) return

      const s = now / 1000
      const pulse = madPulse(now) * k
      const haunt = scaresEnabled && madHaunt(now)
      const dread = haunt ? haunt.dread * k : 0
      const impact = haunt && haunt.jumpAge >= 0 ? Math.max(0, 1 - haunt.jumpAge / 620) : 0
      const wave = Math.sin(s * (1 + k))
      const sway = wave * 2.6 * k + Math.sin(s * 31) * impact * 2
      const dx = Math.sin(s * .83) * 1.4 * k + impact * Math.cos(s * 47)
      const dy = Math.cos(s * 1.17) * k
      const zoom = 1 + .12 * k + .13 * pulse + .06 * impact + .025 * wave * k
      canvas.style.transform = reduced.matches ? '' : `translate(${dx}%, ${dy}%) rotate(${sway}deg) scale(${zoom})`
      const hue = (Math.sin(s * .78) * 60 * k + pulse * 65) * (1 - dread)
      canvas.style.filter = `hue-rotate(${hue}deg) saturate(${1 + k + pulse}) `
        + `brightness(${1 + .12 * k + .24 * pulse - .24 * dread}) contrast(${1 + .28 * dread})`

      glow.current.style.opacity = String((k * .78 + .5 * pulse) * (1 - dread))
      edges.current.style.opacity = String(.8 * k + .22 * pulse)
      shadow.current.style.opacity = String(dread * (.82 + .12 * wave) + .3 * impact)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      reset()
    }
  }, [shellRef, scaresEnabled])

  return (
    <div className="mad-feeling" aria-hidden="true">
      <div ref={edges} className="mad-feeling-edges" />
      <div ref={glow} className="mad-feeling-glow" />
      <div ref={shadow} className="mad-feeling-shadow" />
    </div>
  )
}
