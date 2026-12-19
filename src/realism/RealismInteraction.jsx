import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Box3, Plane, Raycaster, Vector2, Vector3 } from 'three'
import { SQUARE_SIZE, BOARD_SIZE, BOARD_BASE_THICKNESS, BOARD_THICKNESS, squareFromRowCol } from './boardGeometry'
import {
  TABLE_CENTER_X,
  TABLE_CENTER_Z,
  TABLE_PLAY_SURFACE_Y,
  LIGHT_SWITCH_X,
  LIGHT_SWITCH_Y,
  LIGHT_SWITCH_Z,
  LIGHT_SWITCH_HALF_HEIGHT,
  LIGHT_SWITCH_HALF_DEPTH,
  RADIO_POSITION,
  RADIO_CRATE_HEIGHT,
} from './sceneConstants'

const CENTER = new Vector2(0, 0)
// Clickable area around the radio and its crate (it faces +X from the left wall)
const RADIO_BOX = new Box3(
  new Vector3(RADIO_POSITION[0] - 0.22, 0, RADIO_POSITION[2] - 0.27),
  new Vector3(RADIO_POSITION[0] + 0.22, RADIO_CRATE_HEIGHT + 0.5, RADIO_POSITION[2] + 0.27),
)
// Aim at the tops of the squares, including at a shallow seated angle.
const SQUARE_Y = TABLE_PLAY_SURFACE_Y + BOARD_BASE_THICKNESS + BOARD_THICKNESS
const TABLE_CENTER = new Vector3(TABLE_CENTER_X, TABLE_PLAY_SURFACE_Y, TABLE_CENTER_Z)

// With the pointer locked for look-around, there's no cursor position to
// raycast from — clicks are resolved from screen center (the crosshair)
// against a plane, then mapped back to either a board square or the switch.
// In 'drag' mode (the pointer-lock fallback) the real cursor is visible, so
// clicks raycast from wherever it actually is instead.
function resolveBoardSquare(raycaster, planeRef, scratch, boardOrientation) {
  if (!raycaster.ray.intersectPlane(planeRef.current, scratch)) return null
  const local = scratch.sub(TABLE_CENTER)
  if (Math.abs(local.x) > BOARD_SIZE / 2 || Math.abs(local.z) > BOARD_SIZE / 2) return null
  const sign = boardOrientation === 'white' ? 1 : -1
  const col = Math.floor(local.x / sign / SQUARE_SIZE + 4)
  const row = Math.floor(local.z / sign / SQUARE_SIZE + 4)
  if (col < 0 || col > 7 || row < 0 || row > 7) return null
  return squareFromRowCol(row, col)
}

export function RealismInteraction({
  boardOrientation,
  canMove,
  onSquareClick,
  onToggleLight,
  onRadioClick,
  mouseLook = 'locked',
  dragStateRef,
  board,
  turn,
  selectedSquare,
  legalMoves,
  onHoverChange,
  onPieceGrab,
  onPieceDrop,
}) {
  const { camera, gl } = useThree()
  const raycasterRef = useRef(new Raycaster())
  const ndcRef = useRef(new Vector2())
  const planeRef = useRef(new Plane(new Vector3(0, 1, 0), -SQUARE_Y))
  const switchPlaneRef = useRef(new Plane(new Vector3(1, 0, 0), -LIGHT_SWITCH_X))
  const pointerNdcRef = useRef(null)
  const hoverScratchRef = useRef(new Vector3())
  const lastHoverRef = useRef({ status: 'none', square: null })

  const legalTargets = useMemo(() => new Set((legalMoves ?? []).map((m) => m.to)), [legalMoves])

  // Tracks the real cursor in drag mode so the hover raycast (and the
  // click handler) know where to look without needing a click event.
  useEffect(() => {
    if (mouseLook !== 'drag') {
      pointerNdcRef.current = null
      return undefined
    }
    function handleMove(e) {
      const rect = gl.domElement.getBoundingClientRect()
      pointerNdcRef.current = new Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
    }
    function handleLeave() {
      pointerNdcRef.current = null
    }
    gl.domElement.addEventListener('pointermove', handleMove)
    gl.domElement.addEventListener('pointerleave', handleLeave)
    return () => {
      gl.domElement.removeEventListener('pointermove', handleMove)
      gl.domElement.removeEventListener('pointerleave', handleLeave)
    }
  }, [mouseLook, gl])

  useFrame(() => {
    if (!onHoverChange) return
    const report = (status, square) => {
      const last = lastHoverRef.current
      if (last.status === status && last.square === square) return
      lastHoverRef.current = { status, square }
      onHoverChange(status, square)
    }
    if (!canMove) {
      report('none', null)
      return
    }
    let ndc = null
    if (mouseLook === 'drag') {
      ndc = pointerNdcRef.current
    } else if (document.pointerLockElement === gl.domElement) {
      ndc = CENTER
    }
    if (!ndc) {
      report('none', null)
      return
    }
    const raycaster = raycasterRef.current
    raycaster.setFromCamera(ndc, camera)
    hoverScratchRef.current.set(0, 0, 0)
    const square = resolveBoardSquare(raycaster, planeRef, hoverScratchRef.current, boardOrientation)
    if (!square) {
      report('none', null)
      return
    }
    if (selectedSquare && legalTargets.has(square)) {
      report('target', square)
      return
    }
    const piece = board?.[square]
    if (piece && turn && piece.color === turn) {
      report('piece', square)
      return
    }
    report('none', null)
  })

  // Drag-to-move on the table (free cursor only): press on one of your
  // pieces, drag, release on the target square. The camera doesn't turn
  // during a piece drag (RealismWalkController checks pieceDrag).
  const latest = useRef({})
  useLayoutEffect(() => {
    latest.current = { board, turn, canMove, selectedSquare, legalTargets, boardOrientation, onPieceGrab, onPieceDrop }
  })
  useEffect(() => {
    if (mouseLook !== 'drag' || !dragStateRef) return undefined
    const dom = gl.domElement
    const ray = new Raycaster()
    const ndc = new Vector2()
    const scratch = new Vector3()
    function squareAt(e) {
      const rect = dom.getBoundingClientRect()
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      return resolveBoardSquare(ray, planeRef, scratch.set(0, 0, 0), latest.current.boardOrientation)
    }
    function handleDown(e) {
      const l = latest.current
      if (e.button !== 0 || !l.canMove || !l.onPieceGrab || dragStateRef.current.dragging || dragStateRef.current.pieceDrag) return
      const square = squareAt(e)
      const piece = square && l.board?.[square]
      // Pressing the already-selected piece is left to the click (deselect)
      if (!piece || piece.color !== l.turn || square === l.selectedSquare) return
      dragStateRef.current.pieceDrag = square
      dragStateRef.current.piecePointerId = e.pointerId
      dom.setPointerCapture(e.pointerId)
      l.onPieceGrab(square)
    }
    function handleUp(e) {
      const from = dragStateRef.current.pieceDrag
      if (!from || e.pointerId !== dragStateRef.current.piecePointerId) return
      dragStateRef.current.pieceDrag = null
      if (e.type !== 'pointerup') return
      // Swallow the click that follows so it doesn't undo the selection
      if (e.target === dom) dragStateRef.current.didDrag = true
      const to = squareAt(e)
      if (to && to !== from) latest.current.onPieceDrop(from, to)
    }
    dom.addEventListener('pointerdown', handleDown, true)
    window.addEventListener('pointerup', handleUp, true)
    dom.addEventListener('lostpointercapture', handleUp)
    return () => {
      dom.removeEventListener('pointerdown', handleDown, true)
      window.removeEventListener('pointerup', handleUp, true)
      dom.removeEventListener('lostpointercapture', handleUp)
    }
  }, [mouseLook, dragStateRef, gl, camera])

  useEffect(() => {
    function handleClick(e) {
      if (mouseLook === 'drag') {
        // A drag-released click shouldn't also select whatever's under the
        // cursor — it was a look, not a click.
        if (dragStateRef?.current.didDrag) {
          dragStateRef.current.didDrag = false
          return
        }
      } else if (document.pointerLockElement !== gl.domElement) {
        return
      }

      const raycaster = raycasterRef.current
      let ndc = CENTER
      if (mouseLook === 'drag') {
        const rect = gl.domElement.getBoundingClientRect()
        ndc = ndcRef.current.set(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1,
        )
      }
      raycaster.setFromCamera(ndc, camera)

      // Radio: checked first, independent of whose turn it is.
      if (onRadioClick && raycaster.ray.intersectsBox(RADIO_BOX)) {
        onRadioClick()
        return
      }

      // Light switch: also independent of whose turn it is.
      const switchHit = new Vector3()
      if (raycaster.ray.intersectPlane(switchPlaneRef.current, switchHit)) {
        const dy = switchHit.y - LIGHT_SWITCH_Y
        const dz = switchHit.z - LIGHT_SWITCH_Z
        if (Math.abs(dy) < LIGHT_SWITCH_HALF_HEIGHT && Math.abs(dz) < LIGHT_SWITCH_HALF_DEPTH) {
          onToggleLight?.()
          return
        }
      }

      if (!canMove) return
      const square = resolveBoardSquare(raycaster, planeRef, new Vector3(), boardOrientation)
      if (square) onSquareClick(square)
    }
    gl.domElement.addEventListener('click', handleClick)
    return () => gl.domElement.removeEventListener('click', handleClick)
  }, [camera, gl, boardOrientation, canMove, onSquareClick, onToggleLight, onRadioClick, mouseLook, dragStateRef])

  return null
}
