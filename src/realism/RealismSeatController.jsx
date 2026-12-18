import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Euler, Quaternion, Vector3 } from 'three'
import {
  CHAIR_NEAR_POSITION,
  SEAT_POSITION,
  SEAT_PROXIMITY,
  SEAT_YAW,
  SEAT_PITCH,
  SEAT_YAW_RANGE,
  SEAT_PITCH_MIN,
  SEAT_PITCH_MAX,
  EYE_HEIGHT,
  SIT_TRANSITION_SECONDS,
} from './sceneConstants'

const SEAT_POS_VEC = new Vector3(...SEAT_POSITION)
const STAND_POS_VEC = new Vector3(SEAT_POSITION[0], EYE_HEIGHT, SEAT_POSITION[2])
const SEAT_QUAT = new Quaternion().setFromEuler(new Euler(SEAT_PITCH, SEAT_YAW, 0, 'YXZ'))

// Owns the sit/stand state machine and, while not in free-walk mode, drives
// the camera directly — mutually exclusive with RealismWalkController
// (which is told to stand down via the `seated` prop it's given whenever
// mode !== 'walk').
export function RealismSeatController({ sitRequestRef, onNearSeatChange, onModeChange }) {
  const { camera } = useThree()
  const modeRef = useRef('walk') // 'walk' | 'sitting-in' | 'seated' | 'standing-up'
  const nearSeatRef = useRef(false)
  const timerRef = useRef(0)
  const fromPosRef = useRef(new Vector3())
  const fromQuatRef = useRef(new Quaternion())
  const scratchQuat = useRef(new Quaternion()).current
  const scratchEuler = useRef(new Euler(0, 0, 0, 'YXZ')).current

  function setMode(next) {
    if (modeRef.current === next) return
    modeRef.current = next
    onModeChange?.(next)
  }

  useEffect(() => {
    function toggle() {
      if (modeRef.current === 'walk') {
        if (!nearSeatRef.current) return
        fromPosRef.current.copy(camera.position)
        fromQuatRef.current.copy(camera.quaternion)
        timerRef.current = 0
        setMode('sitting-in')
      } else if (modeRef.current === 'seated') {
        fromPosRef.current.copy(camera.position)
        fromQuatRef.current.copy(camera.quaternion)
        timerRef.current = 0
        setMode('standing-up')
      }
    }
    if (sitRequestRef) sitRequestRef.current = toggle
    return () => {
      if (sitRequestRef) sitRequestRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- camera is stable from useThree
  }, [sitRequestRef])

  useFrame((_, delta) => {
    const mode = modeRef.current

    if (mode === 'walk') {
      const dx = camera.position.x - CHAIR_NEAR_POSITION[0]
      const dz = camera.position.z - CHAIR_NEAR_POSITION[2]
      const near = Math.hypot(dx, dz) < SEAT_PROXIMITY
      if (near !== nearSeatRef.current) {
        nearSeatRef.current = near
        onNearSeatChange?.(near)
      }
      return
    }

    if (mode === 'sitting-in' || mode === 'standing-up') {
      timerRef.current += delta
      const p = Math.min(1, timerRef.current / SIT_TRANSITION_SECONDS)
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
      const targetPos = mode === 'sitting-in' ? SEAT_POS_VEC : STAND_POS_VEC
      const targetQuat = mode === 'sitting-in' ? SEAT_QUAT : fromQuatRef.current
      camera.position.lerpVectors(fromPosRef.current, targetPos, eased)
      if (mode === 'sitting-in') {
        scratchQuat.slerpQuaternions(fromQuatRef.current, targetQuat, eased)
        camera.quaternion.copy(scratchQuat)
      }
      // Standing up keeps whatever look direction the player had while
      // seated — only position animates back up.
      if (p >= 1) {
        if (mode === 'sitting-in') {
          nearSeatRef.current = true
          setMode('seated')
        } else {
          nearSeatRef.current = true
          setMode('walk')
        }
      }
      return
    }

    if (mode === 'seated') {
      // Limited look range instead of a free spin — clamp yaw/pitch around
      // the seat's forward direction every frame, after any pointer-lock or
      // drag-look update has already been applied this frame.
      scratchEuler.setFromQuaternion(camera.quaternion, 'YXZ')
      scratchEuler.y = Math.max(SEAT_YAW - SEAT_YAW_RANGE, Math.min(SEAT_YAW + SEAT_YAW_RANGE, scratchEuler.y))
      scratchEuler.x = Math.max(SEAT_PITCH_MIN, Math.min(SEAT_PITCH_MAX, scratchEuler.x))
      camera.quaternion.setFromEuler(scratchEuler)
      camera.position.copy(SEAT_POS_VEC)
    }
  })

  return null
}
