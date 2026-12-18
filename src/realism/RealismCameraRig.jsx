import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

// Seated first-person view. Board-local coordinates already mirror for the
// player's color (see boardGeometry.squareLocalPosition), so the seat itself
// never has to move — "my" side of the table is always the near, +z side.
const BASE_X = 0
const BASE_Y = 1.15
const BASE_Z = 1.25
const LOOK_X = 0
const LOOK_Y = 0.82
const LOOK_Z = -0.6
const MAX_YAW = 0.22
const MAX_PITCH = 0.12
const MIN_DOLLY = -0.3
const MAX_DOLLY = 0.3

export function RealismCameraRig() {
  const { camera, gl } = useThree()
  const pointerRef = useRef({ x: 0, y: 0 })
  const dollyRef = useRef(0)
  const targetDollyRef = useRef(0)

  useEffect(() => {
    const el = gl.domElement
    function handlePointerMove(e) {
      const rect = el.getBoundingClientRect()
      pointerRef.current = {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: ((e.clientY - rect.top) / rect.height) * 2 - 1,
      }
    }
    function handleWheel(e) {
      e.preventDefault()
      targetDollyRef.current = Math.max(MIN_DOLLY, Math.min(MAX_DOLLY, targetDollyRef.current - e.deltaY * 0.0008))
    }
    el.addEventListener('pointermove', handlePointerMove)
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      el.removeEventListener('pointermove', handlePointerMove)
      el.removeEventListener('wheel', handleWheel)
    }
  }, [gl])

  useFrame(() => {
    dollyRef.current += (targetDollyRef.current - dollyRef.current) * 0.08
    const { x, y } = pointerRef.current
    const yaw = -x * MAX_YAW
    const pitch = -y * MAX_PITCH

    const targetPosX = BASE_X + Math.sin(yaw) * 0.12
    const targetPosY = BASE_Y + pitch * 0.25
    const targetPosZ = BASE_Z + dollyRef.current

    camera.position.x += (targetPosX - camera.position.x) * 0.12
    camera.position.y += (targetPosY - camera.position.y) * 0.12
    camera.position.z += (targetPosZ - camera.position.z) * 0.1

    const lookX = LOOK_X + Math.sin(yaw) * 1.1
    const lookY = LOOK_Y + pitch * 0.6
    camera.lookAt(lookX, lookY, LOOK_Z)
  })

  return null
}
