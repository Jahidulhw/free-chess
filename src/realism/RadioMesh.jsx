import { useEffect, useMemo, useRef } from 'react'
import { extend, useFrame } from '@react-three/fiber'
import { CylinderGeometry, Shape, SRGBColorSpace } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import radioPhoto from './radio.jpg'
import mobilePhoto from './radio-mobile.jpg'
import { useSceneTexture } from './sceneAssets'
import { rusticWoodTextures } from './textures'
import { RADIO_POSITION, RADIO_CRATE_HEIGHT } from './sceneConstants'

extend({ RoundedBoxGeometry })

// An old tabletop valve radio on a wooden crate. Built facing +Z, then
// turned to face into the room from the left wall. The dial glows amber
// and the needle drifts while music is playing.

// Model the front in photo pixels, with the crate surface at y = 1800.
const SCALE = 0.44 / 1860
const DIAL_ON = '#ffb347'

// Project the same detail onto each raised part so the wear lines up at its base.
function Relief({ map, x, y, width, height, radius, depth, z = 0, dialMat }) {
  const geometry = useMemo(() => {
    const shape = width
      ? new RoundedBoxGeometry(width, height, depth, 5, radius)
      : new CylinderGeometry(radius * 0.92, radius, depth, 40).rotateX(Math.PI / 2)
    const { position, uv } = shape.attributes
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, (x + position.getX(i)) / 2940, 1 - (y - position.getY(i)) / 1960)
    }
    return shape
  }, [x, y, width, height, radius, depth])

  return (
    <mesh geometry={geometry} position={[x - 1470, 1800 - y, z + depth / 2]}>
      <meshStandardMaterial
        ref={dialMat}
        map={map}
        bumpMap={map}
        bumpScale={0.002}
        roughness={dialMat ? 0.28 : 0.68}
        emissive={dialMat ? DIAL_ON : '#000000'}
        emissiveIntensity={0.15}
        toneMapped={!dialMat}
      />
    </mesh>
  )
}

const strap = new Shape()
strap.moveTo(-450, 0)
strap.quadraticCurveTo(0, 70, 450, 0)
strap.lineTo(450, 38)
strap.quadraticCurveTo(0, 108, -450, 38)
strap.closePath()

export function RadioMesh({ isPlaying, castShadows }) {
  const source = useSceneTexture(castShadows ? radioPhoto : mobilePhoto)
  const photo = useMemo(() => {
    const texture = source.clone()
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    return texture
  }, [source])
  const crateTex = useMemo(() => rusticWoodTextures({ width: 512, height: 128, seed: 401 }), [])
  const cabinetTex = useMemo(() => rusticWoodTextures({ width: 512, height: 256, seed: 433 }), [])
  useEffect(
    () => () => {
      photo.dispose()
      for (const t of [crateTex, cabinetTex]) {
        t.map.dispose()
        t.bumpMap.dispose()
      }
    },
    [crateTex, cabinetTex, photo],
  )
  const dialMat = useRef(null)
  const needle = useRef(null)
  const glow = useRef(null)
  const level = useRef(isPlaying ? 1 : 0)

  useFrame((state, dt) => {
    level.current += ((isPlaying ? 1 : 0) - level.current) * Math.min(1, dt * 3)
    const l = level.current
    const t = state.clock.elapsedTime
    if (dialMat.current) dialMat.current.emissiveIntensity = 0.15 + l * (1.6 + Math.sin(t * 9) * 0.08)
    if (glow.current) glow.current.intensity = l * 0.6
    if (needle.current) needle.current.position.x = -320 + l * (320 + Math.sin(t * 0.3) * 210)
  })

  const crate = (
    <meshStandardMaterial map={crateTex.map} bumpMap={crateTex.bumpMap} bumpScale={0.004} roughness={0.9} color="#a89080" />
  )
  const cabinet = (
    <meshStandardMaterial map={cabinetTex.map} bumpMap={cabinetTex.bumpMap} bumpScale={0.003} roughness={0.55} color="#a05333" />
  )
  const top = RADIO_CRATE_HEIGHT

  return (
    <group position={RADIO_POSITION} rotation={[0, Math.PI / 2, 0]}>
      {/* Overhanging top and a recessed apron above the open shelves. */}
      <mesh position={[0, top - 0.018, 0]} castShadow={castShadows} receiveShadow={castShadows}>
        <roundedBoxGeometry args={[0.54, 0.036, 0.44, 2, 0.006]} />
        {crate}
      </mesh>
      <mesh position={[0, top - 0.062, 0]} castShadow={castShadows}>
        <roundedBoxGeometry args={[0.468, 0.052, 0.356, 2, 0.003]} />
        <meshStandardMaterial map={crateTex.map} color="#795442" roughness={0.85} />
      </mesh>
      {[-0.224, 0.224].map(x => [-0.17, 0.17].map(z => (
        <mesh key={x + ',' + z} position={[x, (top - 0.036) / 2, z]}
          rotation={[0, 0, Math.PI / 2]} castShadow={castShadows} receiveShadow={castShadows}>
          <roundedBoxGeometry args={[top - 0.036, 0.046, 0.046, 2, 0.004]} />
          {crate}
        </mesh>
      )))}
      {[0.078, top / 2].map(y => (
        <group key={y} position={[0, y, 0]}>
          <mesh castShadow={castShadows} receiveShadow={castShadows}>
            <roundedBoxGeometry args={[0.49, 0.026, 0.38, 2, 0.003]} />
            {crate}
          </mesh>
          <mesh position={[0, 0.028, -0.175]} castShadow={castShadows}>
            <roundedBoxGeometry args={[0.412, 0.052, 0.022, 2, 0.003]} />
            {crate}
          </mesh>
        </group>
      ))}

      <group position={[0, top, 0.12]} scale={SCALE}>
        <mesh position={[0, 594, -420]} castShadow={castShadows} receiveShadow={castShadows}>
          <roundedBoxGeometry args={[1860, 1040, 800, 5, 110]} />
          {cabinet}
        </mesh>
        <Relief map={photo} x={1470} y={1206} width={1850} height={1020} radius={105} depth={220} z={-220} />
        <Relief map={photo} x={1470} y={1075} width={894} height={406} depth={26} radius={10} />
        <Relief map={photo} x={1460} y={1458} width={696} height={128} depth={10} radius={4} dialMat={dialMat} />
        <group position={[-10, 342, 14]}>
          <mesh ref={needle}>
            <boxGeometry args={[10, 116, 5]} />
            <meshStandardMaterial color="#6b1010" />
          </mesh>
        </group>
        <Relief map={photo} x={820} y={1080} radius={120} depth={48} />
        <Relief map={photo} x={820} y={1080} radius={29} depth={38} z={48} />
        <Relief map={photo} x={826} y={1453} radius={164} depth={52} />
        <Relief map={photo} x={822} y={1464} radius={132} depth={60} z={52} />
        <Relief map={photo} x={2120} y={1112} radius={119} depth={40} />
        <Relief map={photo} x={2120} y={1112} radius={87} depth={66} z={40} />
        <Relief map={photo} x={2120} y={1460} radius={155} depth={48} />
        <Relief map={photo} x={2120} y={1460} radius={130} depth={55} z={48} />

        <group position={[36, 1115, -385]}>
          <mesh position={[0, 0, -50]} castShadow={castShadows}>
            <extrudeGeometry args={[strap, { depth: 100, bevelSize: 6, bevelThickness: 6 }]} />
            <meshStandardMaterial color="#55331e" roughness={0.65} />
          </mesh>
          {[-450, 450].map(x => (
            <group key={x} position={[x, 0, 0]}>
              <mesh position={[0, 21, 0]}>
                <cylinderGeometry args={[64, 76, 52, 24]} />
                <meshStandardMaterial color="#322219" />
              </mesh>
              <mesh position={[0, 138, 0]} castShadow={castShadows}>
                <sphereGeometry args={[114, 32, 24]} />
                <meshStandardMaterial color="#9f522b" roughness={0.36} />
              </mesh>
            </group>
          ))}
        </group>
        {[-668, 668].map(x => [-650, -160].map(z => (
          <mesh key={x + ',' + z} position={[x, 45, z]} scale={[1, 0.46, 1]} castShadow={castShadows}>
            <sphereGeometry args={[100, 24, 12]} />
            <meshStandardMaterial color="#231911" />
          </mesh>
        )))}
        <mesh position={[-938, 814, -212]}>
          <boxGeometry args={[38, 124, 90]} />
          <meshStandardMaterial color="#251a12" />
        </mesh>
      </group>
      <pointLight ref={glow} position={[0, top + 342 * SCALE, 0.2]} color={DIAL_ON} intensity={0} distance={1.2} decay={2} />
    </group>
  )
}
