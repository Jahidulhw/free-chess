import { useLayoutEffect, useMemo, useRef } from 'react'
import { addAfterEffect, useFrame } from '@react-three/fiber'
import { MathUtils } from 'three'
import { resolvePosition } from '../realism/collision'
import { SEAT_POSITION } from '../realism/sceneConstants'
import { RECOVERY_MS } from './useInventory'

// Pick the clearer side once, so turning toward a wall can't flip the fall.
function landing({ x, z, yaw, seated }) {
  if (seated) return { x: 1.45, z: SEAT_POSITION[2], side: 1 }
  function reach(side) {
    let spot = { x, z, side, distance: 0 }
    for (let i = 1; i <= 7; i++) {
      const distance = i * .2
      const tx = x + side * Math.cos(yaw) * distance
      const tz = z - side * Math.sin(yaw) * distance
      const safe = resolvePosition(tx, tz)
      if (safe.x !== tx || safe.z !== tz) break
      spot = { x: tx, z: tz, side, distance }
    }
    return spot
  }
  const right = reach(1), left = reach(-1)
  return right.distance >= left.distance ? right : left
}

export function DizzyView({ dizzy, poseOutRef }) {
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), [])
  const snapshot = useRef(null)

  // Only tilt the rendered frame. Walking, seat zoom and the next mouse event
  // must start from the original pose, even if the item has been stowed.
  useLayoutEffect(() => {
    function restore() {
      const base = snapshot.current
      if (!base?.active) return
      const { camera } = base
      camera.position.copy(base.position)
      camera.quaternion.copy(base.rotation)
      camera.updateMatrixWorld()
      base.active = false
    }
    const unsubscribe = addAfterEffect(restore)
    return () => { unsubscribe(); restore() }
  }, [])

  useFrame(({ camera }) => {
    const pose = poseOutRef.current
    if (!dizzy || !pose) return
    const age = performance.now() - dizzy.since
    const step = (a, b) => MathUtils.smoothstep(age, a, b)
    const down = dizzy.level === 3
    const fall = down ? step(950, 1850) - step(3200, RECOVERY_MS) : 0
    const strength = step(0, 460) * (1 - step(1700, down ? RECOVERY_MS : 7300)) * (1 - fall)
    if (!strength && !fall) return
    if (!snapshot.current) {
      snapshot.current = { camera, position: camera.position.clone(), rotation: camera.quaternion.clone() }
    }
    const base = snapshot.current
    if (down && base.since !== dizzy.since) {
      base.since = dizzy.since
      base.target = landing(pose)
    }
    base.position.copy(camera.position)
    base.rotation.copy(camera.quaternion)
    base.active = true
    const wave = Math.sin(age * .0035) * .075 * dizzy.level * strength
    const side = down ? base.target.side : 1
    pose.lean = wave + side * fall * Math.PI / 2
    if (fall) {
      // Clear the tabletop first, including when starting in the phone's overhead view.
      const slide = Math.sqrt(fall)
      camera.position.x += (base.target.x - pose.x) * slide
      camera.position.z += (base.target.z - pose.z) * slide
      camera.position.y = MathUtils.lerp(base.position.y, .17, fall * fall)
    }
    const roll = reduced.matches ? -.12 * side * fall : -pose.lean * .93
    const pitch = MathUtils.lerp(pose.pitch, -.065, fall)
    const drift = reduced.matches ? 0 : .035 * dizzy.level * strength
    camera.rotation.set(pitch + drift * Math.sin(age * .005), pose.yaw + drift * Math.cos(age * .0035), roll, 'YXZ')
  })
  return null
}
