import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PointerLockControls } from '@react-three/drei'
import { madIntensity } from '../online/madFeeling'
import { Euler, Vector3 } from 'three'
import { EYE_HEIGHT } from './sceneConstants'
import { stepWithCollision } from './collision'

const MOVE_SPEED = 1.7
const LOOK_SPEED = 0.0025
const DRAG_THRESHOLD = 4 // px of movement before a mousedown+up counts as a drag, not a click
const RETRY_DELAY_MS = 1200
const COOLDOWN_MS = 1000

// Same as controls.lock(), but Chromium's requestPointerLock returns a
// promise that rejects when the browser refuses (e.g. no user gesture). The
// refusal is already handled through the 'pointerlockerror' event below, so
// swallow the rejection instead of leaving it uncaught.
function requestLock(controls) {
  const el = controls?.domElement
  if (!el?.requestPointerLock) return
  const result = el.requestPointerLock()
  result?.catch?.(() => {})
}

export function RealismWalkController({
  onLockChange,
  lockRequestRef,
  mouseLook = 'locked',
  dragStateRef,
  onLockStateChange,
  onLockKeepsFailing,
  seated = false,
  down = false,
  speedMultiplier = 1,
  movement,
}) {
  const { camera, gl } = useThree()
  // Dev-only handle for automated tests (camera position checks).
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined
    window.__realismCamera = camera
    return () => {
      if (window.__realismCamera === camera) delete window.__realismCamera
    }
  }, [camera])
  const controlsRef = useRef(null)
  const keysRef = useRef({})
  const forwardRef = useRef(new Vector3())
  const rightRef = useRef(new Vector3())

  // Mirrored into a ref so callbacks that are only ever (re)bound once can
  // still see the current mode without going stale.
  const mouseLookRef = useRef(mouseLook)
  useEffect(() => {
    mouseLookRef.current = mouseLook
  }, [mouseLook])

  // 'idle' | 'pending' | 'locked' | 'cooldown' | 'error'
  const lockStateRef = useRef('idle')
  const failCountRef = useRef(0)
  const retryTimeoutRef = useRef(null)
  const cooldownTimeoutRef = useRef(null)

  // Locking is triggered only through lockRequestRef (wired to the "click to
  // walk in" overlay and the F-key fullscreen shortcut), never by the
  // library's own document-wide click listener — otherwise clicking the
  // settings gear or any other UI button would also re-request pointer lock.
  useEffect(() => {
    function attemptLock() {
      if (mouseLookRef.current !== 'locked') return
      if (lockStateRef.current === 'cooldown' || lockStateRef.current === 'pending') return
      lockStateRef.current = 'pending'
      requestLock(controlsRef.current)
    }
    if (lockRequestRef) lockRequestRef.current = attemptLock
    return () => {
      if (lockRequestRef) lockRequestRef.current = null
    }
  }, [lockRequestRef])

  useEffect(() => {
    if (mouseLook === 'locked') failCountRef.current = 0
  }, [mouseLook])

  // Pointer Lock can fail silently — Safari rejects requestPointerLock for a
  // beat right after Esc unlocks it. three-stdlib's controls only
  // console.error the 'pointerlockerror' event, they never surface it, so
  // listen for the real DOM event ourselves: retry once automatically, then
  // fall back to drag-to-look if it keeps happening.
  useEffect(() => {
    function handlePointerLockError() {
      if (mouseLookRef.current !== 'locked') return
      failCountRef.current += 1
      lockStateRef.current = 'error'
      onLockStateChange?.('error')
      if (failCountRef.current === 1) {
        clearTimeout(retryTimeoutRef.current)
        retryTimeoutRef.current = setTimeout(() => {
          if (lockStateRef.current === 'error' && mouseLookRef.current === 'locked') {
            lockStateRef.current = 'pending'
            requestLock(controlsRef.current)
          }
        }, RETRY_DELAY_MS)
      } else if (failCountRef.current >= 2) {
        onLockKeepsFailing?.()
      }
    }
    document.addEventListener('pointerlockerror', handlePointerLockError)
    return () => document.removeEventListener('pointerlockerror', handlePointerLockError)
  }, [onLockStateChange, onLockKeepsFailing])

  useEffect(
    () => () => {
      clearTimeout(retryTimeoutRef.current)
      clearTimeout(cooldownTimeoutRef.current)
    },
    [],
  )

  // Switching away from locked mode (e.g. in settings) drops any active lock
  // immediately instead of leaving it dangling.
  useEffect(() => {
    if (mouseLook !== 'locked' && document.pointerLockElement === gl.domElement) {
      document.exitPointerLock()
    }
  }, [mouseLook, gl])

  function handleLock() {
    failCountRef.current = 0
    lockStateRef.current = 'locked'
    clearTimeout(retryTimeoutRef.current)
    onLockChange?.(true)
    onLockStateChange?.('idle')
  }

  function handleUnlock() {
    onLockChange?.(false)
    // A short cooldown — Safari rejects a relock attempted too soon after
    // this, so the hint shows "…" and ignores clicks for a beat.
    lockStateRef.current = 'cooldown'
    onLockStateChange?.('cooldown')
    clearTimeout(cooldownTimeoutRef.current)
    cooldownTimeoutRef.current = setTimeout(() => {
      if (lockStateRef.current === 'cooldown') {
        lockStateRef.current = 'idle'
        onLockStateChange?.('idle')
      }
    }, COOLDOWN_MS)
  }

  // Shift can lock the canvas before the newly mounted controls subscribe
  // to pointerlockchange. Pick up that first lock from the browser.
  useEffect(() => {
    const controls = controlsRef.current
    if (controls && !controls.isLocked && document.pointerLockElement === gl.domElement) {
      controls.isLocked = true
      handleLock()
    }
  })

  // --- Drag-to-look fallback: no Pointer Lock API involved at all. Hold the
  // mouse button and drag to rotate the camera; WASD keeps working exactly
  // the same either way since it just reads the camera's current facing. ---
  const dragEulerRef = useRef(new Euler(0, 0, 0, 'YXZ'))
  const dragLastRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    if (mouseLook !== 'drag' || !dragStateRef) return undefined
    const dom = gl.domElement
    function handlePointerDown(e) {
      // A press on one of your pieces drags the piece, not the camera
      if (e.button !== 0 || dragStateRef.current.pieceDrag || dragStateRef.current.dragging) return
      dragStateRef.current.pointerId = e.pointerId
      dragStateRef.current.dragging = true
      dragStateRef.current.didDrag = false
      dragLastRef.current = { x: e.clientX, y: e.clientY }
      dom.setPointerCapture?.(e.pointerId)
    }
    function handlePointerMove(e) {
      if (down) return
      if (!dragStateRef.current.dragging || dragStateRef.current.pointerId !== e.pointerId) return
      const dx = e.clientX - dragLastRef.current.x
      const dy = e.clientY - dragLastRef.current.y
      // Measure the whole swipe, including slow drags with tiny event deltas.
      if (!dragStateRef.current.didDrag && Math.hypot(dx, dy) <= DRAG_THRESHOLD) return
      dragStateRef.current.didDrag = true
      dragLastRef.current = { x: e.clientX, y: e.clientY }
      const euler = dragEulerRef.current
      euler.setFromQuaternion(camera.quaternion, 'YXZ')
      const speed = e.pointerType === 'touch' ? 2.2 / Math.min(dom.clientWidth, dom.clientHeight) : LOOK_SPEED
      const look = speed * (1 - 0.35 * madIntensity())
      euler.y -= dx * look
      euler.x -= dy * look
      euler.x = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, euler.x))
      camera.quaternion.setFromEuler(euler)
    }
    function handlePointerUp(e) {
      if (dragStateRef.current.pointerId !== e.pointerId) return
      dragStateRef.current.dragging = false
      dragStateRef.current.pointerId = null
    }
    dom.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    dom.addEventListener('lostpointercapture', handlePointerUp)
    return () => {
      dom.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      dom.removeEventListener('lostpointercapture', handlePointerUp)
    }
  }, [mouseLook, camera, gl, dragStateRef, down])

  // Position/rotation at spawn are set declaratively via the Canvas `camera`
  // prop (RealismScene) — doing it there, instead of here, avoids a race
  // with PointerLockControls reading the camera's orientation on its own
  // mount.
  useEffect(() => {
    function handleKeyDown(e) {
      // Typing in a text box (e.g. the radio's link field) never walks
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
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
  }, [])

  useFrame(({ camera }, delta) => {
    // Mouse-look feels a bit slower and floaty during the Mad Labs feeling
    if (controlsRef.current) controlsRef.current.pointerSpeed = down ? 0 : 1 - 0.35 * madIntensity()
    // Seated: RealismSeatController owns camera position/rotation entirely
    // (including during the sit/stand transitions), so walking must not
    // fight it for the camera's position each frame.
    if (seated || down) return

    const keys = keysRef.current
    const forward = forwardRef.current
    const right = rightRef.current
    camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() > 0) forward.normalize()
    right.crossVectors(forward, camera.up).normalize()

    const stick = movement.current
    let moveX = forward.x * stick.forward + right.x * stick.x
    let moveZ = forward.z * stick.forward + right.z * stick.x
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
      const step = MOVE_SPEED * speedMultiplier * Math.min(delta, 0.1) * Math.min(1, len)
      // Shared room rules (walls, table, chairs) — same code for both
      // mouse-look modes, standing up, and the online avatar
      const next = stepWithCollision(
        camera.position.x,
        camera.position.z,
        camera.position.x + (moveX / len) * step,
        camera.position.z + (moveZ / len) * step,
      )
      camera.position.x = next.x
      camera.position.z = next.z
    }
    camera.position.y = EYE_HEIGHT
  })

  if (mouseLook !== 'locked') return null

  return (
    <PointerLockControls
      ref={controlsRef}
      domElement={gl.domElement}
      selector=".realism-no-such-element"
      onLock={handleLock}
      onUnlock={handleUnlock}
    />
  )
}
