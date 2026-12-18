import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import { SQUARE_SIZE, BOARD_SIZE, squareFromRowCol } from './boardGeometry'
import { TABLE_CENTER_X, TABLE_CENTER_Z, TABLE_TOP_Y } from './sceneConstants'

const CENTER = new Vector2(0, 0)
const TABLE_CENTER = new Vector3(TABLE_CENTER_X, TABLE_TOP_Y, TABLE_CENTER_Z)

// With the pointer locked for look-around, there's no cursor position to
// raycast from — clicks are resolved from screen center (the crosshair)
// against the board's plane, then mapped back to a square.
export function RealismInteraction({ boardOrientation, canMove, onSquareClick }) {
  const { camera, gl } = useThree()
  const raycasterRef = useRef(new Raycaster())
  const planeRef = useRef(new Plane(new Vector3(0, 1, 0), -TABLE_TOP_Y))

  useEffect(() => {
    function handleClick() {
      if (!canMove) return
      if (document.pointerLockElement !== gl.domElement) return
      const raycaster = raycasterRef.current
      raycaster.setFromCamera(CENTER, camera)
      const hit = new Vector3()
      if (!raycaster.ray.intersectPlane(planeRef.current, hit)) return
      const local = hit.sub(TABLE_CENTER)
      if (Math.abs(local.x) > BOARD_SIZE / 2 || Math.abs(local.z) > BOARD_SIZE / 2) return
      const sign = boardOrientation === 'white' ? 1 : -1
      const col = Math.floor(local.x / sign / SQUARE_SIZE + 4)
      const row = Math.floor(local.z / sign / SQUARE_SIZE + 4)
      if (col < 0 || col > 7 || row < 0 || row > 7) return
      onSquareClick(squareFromRowCol(row, col))
    }
    gl.domElement.addEventListener('click', handleClick)
    return () => gl.domElement.removeEventListener('click', handleClick)
  }, [camera, gl, boardOrientation, canMove, onSquareClick])

  return null
}
