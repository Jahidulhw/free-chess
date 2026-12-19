import { Component, Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useSceneModel, useSceneTexture } from './sceneAssets'
import { MeshPhysicalMaterial, SRGBColorSpace, Vector3 } from 'three'
import { woodTexture, noiseBumpTexture } from './textures'
import { disposePieceGeometries, pieceGeometries } from './pieceGeometry'

const textureCache = {}
function pieceTexture(dark) {
  const key = dark ? 'dark' : 'light'
  if (!textureCache[key]) textureCache[key] = woodTexture(256, dark)
  return textureCache[key]
}
let bumpCache = null
function pieceBump() {
  if (!bumpCache) bumpCache = noiseBumpTexture(128, 11, 1)
  return bumpCache
}

let accentCache = null
function accentColor() {
  if (accentCache) return accentCache
  if (typeof document === 'undefined') return '#2f7d4f'
  const v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  accentCache = v || '#2f7d4f'
  return accentCache
}

// Modeled pieces (packed by scripts/pack-piece-models.mjs): meters, Y up,
// origin at the center of the base, knights facing -Z. Geometry only; the
// two wood textures sit next to them and are shared by all pieces.
const PIECE_DIR = '/realism/models/pieces'
const PIECE_FILES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
const materialCache = new Map()
export function disposePieceResources() {
  for (const material of materialCache.values()) material.dispose()
  materialCache.clear()
  for (const key of Object.keys(textureCache)) {
    textureCache[key].dispose()
    delete textureCache[key]
  }
  bumpCache?.dispose()
  bumpCache = null
  disposePieceGeometries()
}

function woodMaterial(texture, quality) {
  const key = `${texture.uuid}:${quality}`
  if (!materialCache.has(key)) {
    // glTF UVs: no vertical flip. Configure the shared texture once.
    if (texture.flipY || texture.colorSpace !== SRGBColorSpace) {
      texture.flipY = false
      texture.colorSpace = SRGBColorSpace
      texture.anisotropy = 4
      texture.needsUpdate = true
    }
    materialCache.set(
      key,
      new MeshPhysicalMaterial({
        map: texture,
        roughness: 0.32,
        metalness: 0,
        clearcoat: quality === 'high' ? 0.75 : quality === 'low' ? 0 : 0.45,
        clearcoatRoughness: 0.25,
      }),
    )
  }
  return materialCache.get(key)
}

function PieceModel({ type, color, quality }) {
  const { scene } = useSceneModel(`${PIECE_DIR}/${PIECE_FILES[type]}.glb`)
  const wood = useSceneTexture(`${PIECE_DIR}/${color === 'b' ? 'dark' : 'light'}-wood.png`)
  const geometry = useMemo(() => {
    let found = null
    scene.traverse((o) => {
      if (!found && o.isMesh) found = o.geometry
    })
    return found
  }, [scene])
  const material = woodMaterial(wood, quality)
  if (!geometry) return null
  return <mesh geometry={geometry} material={material} castShadow={quality !== 'low'} />
}

// If a model or texture fails to load, keep the built-in turned-wood shape
// instead of losing the piece (or the scene).
class PieceModelBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error) {
    console.error('Chess piece model failed to load, using the built-in shape:', error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

const CROWN_POINTS = 6
const CROWN_RADIUS = 0.032

function PieceShape({ type, color, quality }) {
  const map = useMemo(() => pieceTexture(color === 'b'), [color])
  const bump = useMemo(() => pieceBump(), [])
  const geo = useMemo(() => pieceGeometries(), [])
  const castShadow = quality !== 'low'
  const material = (
    <meshPhysicalMaterial
      map={map}
      bumpMap={bump}
      bumpScale={0.0025}
      roughness={0.3}
      metalness={0.04}
      clearcoat={quality === 'high' ? 0.75 : 0.45}
      clearcoatRoughness={0.25}
    />
  )

  const bodies = {
    p: (
      <mesh geometry={geo.p} castShadow={castShadow}>
        {material}
      </mesh>
    ),
    r: (
      <>
        <mesh geometry={geo.rBody} castShadow={castShadow}>
          {material}
        </mesh>
        {[
          [0.028, 0],
          [0, 0.028],
          [-0.028, 0],
          [0, -0.028],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.07, z]} castShadow={castShadow}>
            <boxGeometry args={[0.016, 0.012, 0.016]} />
            {material}
          </mesh>
        ))}
      </>
    ),
    n: (
      <>
        <mesh geometry={geo.nBase} castShadow={castShadow}>
          {material}
        </mesh>
        <mesh position={[0, 0.07, 0.004]} rotation={[0.25, 0, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.028, 0.045, 0.024]} />
          {material}
        </mesh>
        <mesh position={[0, 0.095, -0.016]} rotation={[-0.45, 0, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.024, 0.032, 0.022]} />
          {material}
        </mesh>
        <mesh position={[0, 0.098, -0.034]} rotation={[-0.9, 0, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.018, 0.022, 0.014]} />
          {material}
        </mesh>
        <mesh position={[0.012, 0.085, -0.006]} rotation={[0, 0, 0.3]} castShadow={castShadow}>
          <coneGeometry args={[0.006, 0.02, 8]} />
          {material}
        </mesh>
      </>
    ),
    b: (
      <>
        <mesh geometry={geo.bBody} castShadow={castShadow}>
          {material}
        </mesh>
        <mesh position={[0, 0.128, 0]} rotation={[0, 0, Math.PI / 4]} castShadow={castShadow}>
          <boxGeometry args={[0.038, 0.004, 0.012]} />
          {material}
        </mesh>
        <mesh position={[0, 0.133, 0]} castShadow={castShadow}>
          <sphereGeometry args={[0.009, 12, 10]} />
          {material}
        </mesh>
      </>
    ),
    q: (
      <>
        <mesh geometry={geo.qBody} castShadow={castShadow}>
          {material}
        </mesh>
        {Array.from({ length: CROWN_POINTS }).map((_, i) => {
          const a = (i / CROWN_POINTS) * Math.PI * 2
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * CROWN_RADIUS, 0.122, Math.sin(a) * CROWN_RADIUS]}
              castShadow={castShadow}
            >
              <coneGeometry args={[0.008, 0.018, 8]} />
              {material}
            </mesh>
          )
        })}
        <mesh position={[0, 0.126, 0]} castShadow={castShadow}>
          <sphereGeometry args={[0.013, 12, 10]} />
          {material}
        </mesh>
      </>
    ),
    k: (
      <>
        <mesh geometry={geo.kBody} castShadow={castShadow}>
          {material}
        </mesh>
        <mesh position={[0, 0.157, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.032, 0.013, 0.013]} />
          {material}
        </mesh>
        <mesh position={[0, 0.162, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.013, 0.032, 0.013]} />
          {material}
        </mesh>
      </>
    ),
  }

  return bodies[type]
}

export function Piece3D({ id, type, color, position, animate, quality, selected, hovered, facingAway }) {
  const groupRef = useRef(null)
  const targetRef = useRef(new Vector3(...position))
  const startRef = useRef(new Vector3(...position))
  const totalDistRef = useRef(0)
  const initializedRef = useRef(false)

  useEffect(() => {
    const newTarget = new Vector3(...position)
    if (initializedRef.current && animate && groupRef.current) {
      startRef.current.copy(groupRef.current.position)
      totalDistRef.current = startRef.current.distanceTo(newTarget)
    } else {
      totalDistRef.current = 0
    }
    targetRef.current.copy(newTarget)
    if (!initializedRef.current && groupRef.current) {
      groupRef.current.position.copy(newTarget)
      initializedRef.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- position array identity changes every render; compare by value via join
  }, [position.join(','), animate])

  useFrame((_, delta) => {
    const g = groupRef.current
    if (!g) return
    const dist = g.position.distanceTo(targetRef.current)
    if (dist < 0.0008) {
      g.position.copy(targetRef.current)
      return
    }
    g.position.lerp(targetRef.current, Math.min(1, delta * 9))
    if (totalDistRef.current > 0.01) {
      const remaining = g.position.distanceTo(targetRef.current)
      const progress = Math.min(1, Math.max(0, 1 - remaining / totalDistRef.current))
      g.position.y = targetRef.current.y + Math.sin(progress * Math.PI) * 0.035
    }
  })

  return (
    <group ref={groupRef} userData={{ pieceId: id }}>
      {selected && (
        <mesh position={[0, 0.0012, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
          <ringGeometry args={[0.04, 0.05, 20]} />
          <meshBasicMaterial
            color="#ffd700"
            transparent
            opacity={0.8}
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>
      )}
      {hovered && !selected && (
        <mesh position={[0, 0.0012, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
          <ringGeometry args={[0.038, 0.046, 20]} />
          <meshBasicMaterial
            color={accentColor()}
            transparent
            opacity={0.75}
            toneMapped={false}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>
      )}
      {/* Each side's pieces face the opponent: knights are modeled facing -Z,
          away from the player's chair, so the opponent's pieces turn 180°. */}
      <group rotation={[0, facingAway ? 0 : Math.PI, 0]}>
        <PieceModelBoundary fallback={<PieceShape type={type} color={color} quality={quality} />}>
          <Suspense fallback={<PieceShape type={type} color={color} quality={quality} />}>
            <PieceModel type={type} color={color} quality={quality} />
          </Suspense>
        </PieceModelBoundary>
      </group>
    </group>
  )
}
