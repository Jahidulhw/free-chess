import { useMemo } from 'react'
import { CanvasTexture, DoubleSide } from 'three'
import { Piece3D } from './Piece3D'
import { useAnimatedPieces } from './useAnimatedPieces'
import {
  SQUARE_SIZE,
  BOARD_SIZE,
  BOARD_THICKNESS,
  BOARD_BASE_THICKNESS,
  squareLocalPosition,
  squareFromRowCol,
} from './boardGeometry'

function imageTextureFromDataUrl(dataUrl) {
  const img = new Image()
  img.src = dataUrl
  const texture = new CanvasTexture(img)
  img.onload = () => {
    texture.needsUpdate = true
  }
  return texture
}

export function RealismBoardMesh({
  fen,
  checkedKingSquare,
  boardOrientation,
  quality,
  theme,
  selection,
}) {
  const { selectedSquare, legalMoves } = selection
  const pieces = useAnimatedPieces(fen, boardOrientation)

  const imageTexture = useMemo(() => {
    if (theme?.kind === 'custom' && theme?.mode === 'image' && theme.image) {
      return imageTextureFromDataUrl(theme.image)
    }
    return null
  }, [theme])

  const legalTargets = useMemo(() => new Set(legalMoves.map((m) => m.to)), [legalMoves])
  const legalCaptures = useMemo(
    () => new Set(legalMoves.filter((m) => m.captured).map((m) => m.to)),
    [legalMoves],
  )
  const castShadows = quality !== 'low'
  // The board is built upward from its group origin, which sits exactly on
  // the table's play surface (no coincident faces with the table itself).
  const squaresCenterY = BOARD_BASE_THICKNESS + BOARD_THICKNESS / 2
  const surfaceY = BOARD_BASE_THICKNESS + BOARD_THICKNESS
  const decalY = surfaceY + 0.0012

  const squares = []
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const square = squareFromRowCol(row, col)
      const isLight = (row + col) % 2 === 0
      const [x, , z] = squareLocalPosition(square, boardOrientation)
      const isSelected = square === selectedSquare
      const isCheck = square === checkedKingSquare
      const isLegal = legalTargets.has(square)
      const isCapture = legalCaptures.has(square)

      let color = isLight ? theme?.light ?? '#eeeed2' : theme?.dark ?? '#769656'
      let emissive = '#000000'
      let emissiveIntensity = 0
      if (isCheck) {
        emissive = '#ff3030'
        emissiveIntensity = 0.9
      } else if (isSelected) {
        emissive = '#ffd700'
        emissiveIntensity = 0.5
      }

      squares.push(
        <group key={square}>
          <mesh position={[x, squaresCenterY, z]} receiveShadow={castShadows}>
            <boxGeometry args={[SQUARE_SIZE * 0.98, BOARD_THICKNESS, SQUARE_SIZE * 0.98]} />
            <meshStandardMaterial
              color={color}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
              roughness={0.7}
            />
          </mesh>
          {isLegal && !isCapture && (
            <mesh position={[x, decalY, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[SQUARE_SIZE * 0.16, 16]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.55}
                toneMapped={false}
                polygonOffset
                polygonOffsetFactor={-1}
                polygonOffsetUnits={-1}
              />
            </mesh>
          )}
          {isCapture && (
            <mesh position={[x, decalY, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[SQUARE_SIZE * 0.38, SQUARE_SIZE * 0.46, 20]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.7}
                toneMapped={false}
                polygonOffset
                polygonOffsetFactor={-1}
                polygonOffsetUnits={-1}
              />
            </mesh>
          )}
        </group>,
      )
    }
  }

  return (
    <group>
      {/* Base board slab the squares sit on — a separate layer, not coplanar with them */}
      <mesh position={[0, BOARD_BASE_THICKNESS / 2, 0]} receiveShadow={castShadows}>
        <boxGeometry args={[BOARD_SIZE + 0.03, BOARD_BASE_THICKNESS, BOARD_SIZE + 0.03]} />
        <meshStandardMaterial color="#2a1c12" roughness={0.8} />
      </mesh>
      {squares}
      {imageTexture && (
        <mesh position={[0, decalY + 0.0003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
          <meshBasicMaterial
            map={imageTexture}
            transparent
            opacity={Math.max(0, Math.min(100, theme.opacity ?? 60)) / 100}
            toneMapped={false}
            side={DoubleSide}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>
      )}
      {pieces.map((p) => (
        <Piece3D
          key={p.id}
          id={p.id}
          type={p.type}
          color={p.color}
          position={[p.position[0], surfaceY, p.position[2]]}
          animate={p.animate}
          quality={quality}
          selected={p.square === selectedSquare}
        />
      ))}
    </group>
  )
}
