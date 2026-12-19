import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Euler, Quaternion, Vector3 } from 'three'
import {
  CHAIR_NEAR_POSITION,
  SEAT_PROXIMITY,
  SEAT_YAW,
  SEAT_YAW_RANGE,
  SEAT_PITCH_DOWN_RANGE,
  SEAT_PITCH_UP_RANGE,
  SEAT_ZOOM_DEFAULT,
  SEAT_ZOOM_SENSITIVITY,
  SEAT_ZOOM_SNAP_SECONDS,
  EYE_HEIGHT,
  TABLE_CENTER_Z,
  SIT_TRANSITION_SECONDS,
  seatPoseForZoom,
} from './sceneConstants'
import { resolvePosition } from './collision'

const ZOOM_COMMIT_DEBOUNCE_MS = 500

// Owns the sit/stand state machine and, while not in free-walk mode, drives
// the camera directly — mutually exclusive with RealismWalkController
// (which is told to stand down via the `seated` prop it's given whenever
// mode !== 'walk'). Also owns the seated scroll-to-zoom (natural <-> near
// top-down) and its V-key snap.
export function RealismSeatController({
  touch,
  sitRequestRef,
  zoomSnapRequestRef,
  onNearSeatChange,
  onModeChange,
  initialZoomT = SEAT_ZOOM_DEFAULT,
  onZoomCommit,
}) {
  const { camera, gl } = useThree()
  const walkPos = useRef(new Vector3())
  const walkQuat = useRef(new Quaternion())
  const modeRef = useRef('walk') // 'walk' | 'sitting-in' | 'seated' | 'standing-up'
  const nearSeatRef = useRef(false)
  const timerRef = useRef(0)
  const fromPosRef = useRef(new Vector3())
  const fromQuatRef = useRef(new Quaternion())
  const scratchQuat = useRef(new Quaternion()).current
  const scratchEuler = useRef(new Euler(0, 0, 0, 'YXZ')).current
  const scratchPos = useRef(new Vector3()).current

  // Zoom: a live value driven by wheel/V, independent of React state so
  // scrolling doesn't trigger a render on every tick; committed to the
  // parent (for persistence) on a trailing debounce.
  const zoomTRef = useRef(initialZoomT)
  const zoomAnimRef = useRef(null) // { from, to, timer } while V-snapping, else null
  const zoomCommitTimeoutRef = useRef(null)

  function commitZoomSoon() {
    clearTimeout(zoomCommitTimeoutRef.current)
    zoomCommitTimeoutRef.current = setTimeout(() => {
      onZoomCommit?.(zoomTRef.current)
    }, ZOOM_COMMIT_DEBOUNCE_MS)
  }

  function setMode(next) {
    if (modeRef.current === next) return
    modeRef.current = next
    onModeChange?.(next)
  }

  useEffect(() => {
    function toggle() {
      if (modeRef.current === 'walk') {
        if (!nearSeatRef.current) return
        walkPos.current.copy(camera.position)
        walkQuat.current.copy(camera.quaternion)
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

  useEffect(() => {
    function snap() {
      if (modeRef.current !== 'seated') return
      const to = zoomTRef.current > 0.5 ? 0 : 1
      zoomAnimRef.current = { from: zoomTRef.current, to, timer: 0 }
    }
    if (zoomSnapRequestRef) zoomSnapRequestRef.current = snap
    return () => {
      if (zoomSnapRequestRef) zoomSnapRequestRef.current = null
    }
  }, [zoomSnapRequestRef])

  useEffect(() => {
    function handleWheel(e) {
      if (modeRef.current !== 'seated') return
      e.preventDefault()
      zoomAnimRef.current = null
      zoomTRef.current = Math.max(0, Math.min(1, zoomTRef.current + e.deltaY * SEAT_ZOOM_SENSITIVITY))
      commitZoomSoon()
    }
    const dom = gl.domElement
    dom.addEventListener('wheel', handleWheel, { passive: false })
    return () => dom.removeEventListener('wheel', handleWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onZoomCommit is read via commitZoomSoon's closure, stable enough for a debounce
  }, [gl])

  useEffect(
    () => () => {
      clearTimeout(zoomCommitTimeoutRef.current)
    },
    [],
  )

  useFrame(({ camera }, delta) => {
    const mode = modeRef.current
    const snapping = Boolean(zoomAnimRef.current)
    // Fit all eight files on the shorter axis, even after mid-game rotation.
    const halfSpan = mode === 'seated' ? 0.6 - 0.09 * zoomTRef.current : 0.6
    const fov = touch ? 360 / Math.PI * Math.atan(halfSpan / Math.min(1, camera.aspect)) : 62
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }

    if (zoomAnimRef.current) {
      const anim = zoomAnimRef.current
      anim.timer += delta
      const p = Math.min(1, anim.timer / SEAT_ZOOM_SNAP_SECONDS)
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
      zoomTRef.current = anim.from + (anim.to - anim.from) * eased
      if (p >= 1) {
        zoomAnimRef.current = null
        commitZoomSoon()
      }
    }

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

    // Lean further over the board so the far ranks are big enough to tap.
    const pose = seatPoseForZoom(zoomTRef.current, touch ? TABLE_CENTER_Z + 0.15 : undefined)

    if (mode === 'sitting-in' || mode === 'standing-up') {
      timerRef.current += delta
      const p = Math.min(1, timerRef.current / SIT_TRANSITION_SECONDS)
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
      if (mode === 'sitting-in') {
        scratchPos.set(0, pose.height, pose.z)
        camera.position.lerpVectors(fromPosRef.current, scratchPos, eased)
        scratchEuler.set(pose.pitch, SEAT_YAW, 0)
        scratchQuat.setFromEuler(scratchEuler)
        camera.quaternion.copy(fromQuatRef.current).slerp(scratchQuat, eased)
      } else if (touch) {
        // Return from the overhead view to the player's previous walking pose.
        camera.position.lerpVectors(fromPosRef.current, walkPos.current, eased)
        camera.quaternion.copy(fromQuatRef.current).slerp(walkQuat.current, eased)
      } else {
        // Standing up keeps whatever look direction the player had while
        // seated — only position animates back up, from the current
        // (possibly zoomed-in) seat spot to standing height there.
        const spot = resolvePosition(0, pose.z)
        scratchPos.set(spot.x, EYE_HEIGHT, spot.z)
        camera.position.lerpVectors(fromPosRef.current, scratchPos, eased)
      }
      if (p >= 1) {
        nearSeatRef.current = true
        setMode(mode === 'sitting-in' ? 'seated' : 'walk')
      }
      return
    }

    if (mode === 'seated') {
      // Limited look range instead of a free spin — clamp yaw/pitch around
      // the current zoom's forward direction every frame, after any
      // pointer-lock or drag-look update has already been applied this
      // frame.
      scratchEuler.setFromQuaternion(camera.quaternion, 'YXZ')
      if (touch && snapping) scratchEuler.set(pose.pitch, SEAT_YAW, 0)
      scratchEuler.y = Math.max(SEAT_YAW - SEAT_YAW_RANGE, Math.min(SEAT_YAW + SEAT_YAW_RANGE, scratchEuler.y))
      scratchEuler.x = Math.max(
        pose.pitch - SEAT_PITCH_DOWN_RANGE,
        Math.min(pose.pitch + SEAT_PITCH_UP_RANGE, scratchEuler.x),
      )
      camera.quaternion.setFromEuler(scratchEuler)
      camera.position.set(0, pose.height, pose.z)
    }
  })

  return null
}
