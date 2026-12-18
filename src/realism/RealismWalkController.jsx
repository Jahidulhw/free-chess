import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PointerLockControls } from '@react-three/drei'
import { Vector3 } from 'three'
import {
  ROOM_WIDTH,
  ROOM_DEPTH,
  TABLE_CENTER_X,
  TABLE_CENTER_Z,
  TABLE_COLLISION_HALF,
  EYE_HEIGHT,
  WALK_MARGIN,
} from './sceneConstants'

const MOVE_SPEED = 1.7

export function RealismWalkController({ onLockChange, lockRequestRef }) {
  const { camera } = useThree()
  const controlsRef = useRef(null)
  const keysRef = useRef({})
  const forwardRef = useRef(new Vector3())
  const rightRef = useRef(new Vector3())

  // Locking is triggered only through lockRequestRef (wired to the "click to
  // walk in" overlay in RealismGameShell), never by the library's own
  // document-wide click listener — otherwise clicking the settings gear or
  // any other UI button would also re-request pointer lock.
  useEffect(() => {
    if (lockRequestRef) lockRequestRef.current = () => controlsRef.current?.lock()
    return () => {
      if (lockRequestRef) lockRequestRef.current = null
    }
  }, [lockRequestRef])

  // Position/rotation at spawn are set declaratively via the Canvas `camera`
  // prop (RealismScene) — doing it there, instead of here, avoids a race
  // with PointerLockControls reading the camera's orientation on its own
  // mount.
  useEffect(() => {
    function handleKeyDown(e) {
      keysRef.current[e.code] = true
    }
    function handleKeyUp(e) {
      keysRef.current[e.code] = false
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set the start pose once on mount
  }, [])

  useFrame((_, delta) => {
    const keys = keysRef.current
    const forward = forwardRef.current
    const right = rightRef.current
    camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() > 0) forward.normalize()
    right.crossVectors(forward, camera.up).normalize()

    let moveX = 0
    let moveZ = 0
    if (keys.KeyW || keys.ArrowUp) {
      moveX += forward.x
      moveZ += forward.z
    }
    if (keys.KeyS || keys.ArrowDown) {
      moveX -= forward.x
      moveZ -= forward.z
    }
    if (keys.KeyD || keys.ArrowRight) {
      moveX += right.x
      moveZ += right.z
    }
    if (keys.KeyA || keys.ArrowLeft) {
      moveX -= right.x
      moveZ -= right.z
    }

    const len = Math.hypot(moveX, moveZ)
    if (len > 0.0001) {
      const step = MOVE_SPEED * delta
      let nextX = camera.position.x + (moveX / len) * step
      let nextZ = camera.position.z + (moveZ / len) * step

      const halfW = ROOM_WIDTH / 2 - WALK_MARGIN
      const halfD = ROOM_DEPTH / 2 - WALK_MARGIN
      nextX = Math.max(-halfW, Math.min(halfW, nextX))
      nextZ = Math.max(-halfD, Math.min(halfD, nextZ))

      // Resolve the table's bounding box one axis at a time, so you slide
      // along it instead of just stopping dead.
      const curX = camera.position.x
      const curZ = camera.position.z
      const insideX = Math.abs(nextX - TABLE_CENTER_X) < TABLE_COLLISION_HALF
      const insideZ = Math.abs(nextZ - TABLE_CENTER_Z) < TABLE_COLLISION_HALF
      if (insideX && Math.abs(curZ - TABLE_CENTER_Z) < TABLE_COLLISION_HALF) nextX = curX
      if (insideZ && Math.abs(nextX - TABLE_CENTER_X) < TABLE_COLLISION_HALF) nextZ = curZ

      camera.position.x = nextX
      camera.position.z = nextZ
    }
    camera.position.y = EYE_HEIGHT
  })

  return (
    <PointerLockControls
      ref={controlsRef}
      selector=".realism-no-such-element"
      onLock={() => onLockChange?.(true)}
      onUnlock={() => onLockChange?.(false)}
    />
  )
}
