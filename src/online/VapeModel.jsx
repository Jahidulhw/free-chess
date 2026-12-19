import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useSceneTexture } from '../realism/sceneAssets'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import face from './madFace.svg'
import { VAPE_SCALE } from './vapes'

// Dimensions in the front photo, scaled to a 116 mm prop. Origin at the grip.
// Each row is the height from the top, left and right edges, and half depth.
// The neck is offset to the left, with a long sloping shoulder on its right.
const body = [
  [197, 4, 352, 78], [199, 1, 355, 81], [203, 1, 355, 82],
  [385, 2, 354, 82], [599, 4, 352, 81], [626, 7, 349, 79],
  [643, 12, 344, 75], [657, 21, 335, 68], [666, 34, 322, 57],
  [672, 51, 305, 44], [675, 80, 276, 28],
]
const cap = [
  [73, 75, 194, 52], [85, 61, 203, 56], [95, 52, 213, 62],
  [101, 45, 229, 67], [105, 40, 263, 71], [109, 35, 299, 74],
  [115, 28, 318, 77], [125, 18, 333, 79], [138, 9, 345, 81],
  [151, 4, 351, 82], [169, 1, 355, 83], [193, 0, 356, 83],
  [196, 1, 355, 81], [198, 5, 351, 78],
]
const tip = [
  [0, 87, 187, 33], [2, 74, 199, 41], [6, 68, 206, 46],
  [14, 64, 210, 49], [60, 58, 216, 54], [77, 52, 222, 57],
  [81, 52, 222, 56], [86, 67, 207, 51],
]

// The Horchata has a continuous gold dome and a narrower, rounded base.
const muhaCap = [
  [0, 151, 205, 13], [4, 137, 219, 21], [13, 119, 237, 29],
  [27, 103, 253, 38], [49, 85, 271, 46], [77, 74, 282, 51],
  [106, 71, 285, 53], [147, 70, 286, 53],
]
const muhaBody = [
  [143, 69, 287, 54], [146, 66, 290, 56], [151, 65, 291, 57],
  [577, 65, 291, 57], [600, 68, 288, 56], [623, 77, 279, 52],
  [642, 90, 266, 46], [658, 108, 248, 39], [669, 129, 227, 29],
  [675, 152, 204, 16],
]
const geekTip = [
  [21, 100, 180, 30], [24, 90, 190, 36], [31, 86, 194, 40],
  [96, 79, 201, 45], [109, 73, 207, 49], [122, 59, 221, 56],
]
const geekBody = [
  [115, 70, 282, 54], [118, 58, 296, 64], [126, 45, 309, 76],
  [137, 38, 317, 81], [158, 35, 321, 83], [573, 35, 321, 83],
  [592, 39, 317, 81], [605, 46, 310, 75], [613, 58, 298, 67],
  [617, 76, 280, 55],
]

// Join rounded rectangular cross sections. Keep the central front flat for the print.
function shellGeometry(profile) {
  const vertices = [], indices = []
  const steps = 8
  const ring = 4 * (steps + 1)
  for (const [y, left, right, depth] of profile) {
    const radius = Math.min(40, depth * .76)
    for (let corner = 0; corner < 4; corner++) {
      const x = corner === 0 || corner === 3 ? right - radius : left + radius
      const z = (corner < 2 ? 1 : -1) * (depth - radius)
      for (let i = 0; i <= steps; i++) {
        const angle = (corner + i / steps) * Math.PI / 2
        vertices.push(x - 178 + radius * Math.cos(angle), 400 - y, z + radius * Math.sin(angle))
      }
    }
  }
  const end = (profile.length - 1) * ring
  for (let i = 0; i < ring; i++) {
    const j = (i + 1) % ring
    for (let row = 0; row < end; row += ring) {
      const a = row + i, b = row + j
      indices.push(a, b, a + ring, b, b + ring, a + ring)
    }
    if (i > 0 && j > 0) indices.push(0, j, i, end, end + i, end + j)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const vertexShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vNormal = normalMatrix * normal;
    vPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`

const madLabs = `
    vec2 uv = vec2(vPosition.x / 306., (vPosition.y + 38.) / 370.) + .5;
    vec4 ink = sRGBTransferEOTF(texture2D(artwork, uv));
    if (vPosition.z > 67. && all(lessThan(abs(uv - .5), vec2(.5)))) {
      color = mix(color, ink.rgb, ink.a);
    }`

// Project the supplied product photos onto the curved cases. Keep the
// reflections in view space so they move as the player turns the device.
const horchata = `
    float y = 400. - vPosition.y;
    vec2 px = vec2(1187. - y * .016 + 1.36 * vPosition.x, 499. + 1.385 * y);
    vec3 printColor = photo(px / 1600.);
    float screen = 1. - smoothstep(86., 95., distance(px, vec2(1179., 1275.)));
    float oil = 1. - smoothstep(53., 73., distance(px, vec2(1187., 699.)));
    printColor *= .87 + power * (screen * 2.8 + oil * .65);
    color = mix(color, printColor, smoothstep(29., 53., vPosition.z));`

const pulse = `
    // Remove the perspective tilt from the front and wrap the LCD onto the right edge.
    vec3 p = vPosition;
    float y = 156. - .30 * (p.y - 34.);
    vec3 label = photo(vec2(223. + .26 * p.x, y + .049 * p.x) / 474.);
    vec3 side = photo(vec2(278.5 - .193 * p.z, y + 3.) / 474.);
    vec3 blue = mix(vec3(.002, .17, .44), paint, smoothstep(-120., 218., p.y));
    color = mix(blue * (.65 + diffuse * .48), label, smoothstep(43., 81., p.z));
    color = mix(color, side * (1. + power * 2.5), smoothstep(115., 140., p.x));
    color = mix(color, vec3(.025, .032, .055), smoothstep(207., 213., -p.y));`

// Softbox reflections stay visible even with the room light switched off.
const fragmentShader = print => `
  varying vec3 vNormal;
  varying vec3 vPosition;
  uniform vec3 paint;
  uniform float gloss;
  uniform float power;
  uniform sampler2D artwork;
  vec3 photo(vec2 uv) {
    return sRGBTransferEOTF(texture2D(artwork, vec2(uv.x, 1. - uv.y))).rgb;
  }
  void main() {
    vec3 n = normalize(vNormal);
    float diffuse = max(dot(n, normalize(vec3(-.45, .75, .7))), 0.);
    float edge = pow(1. - abs(n.z), 3.);
    float shine = pow(max(dot(n, normalize(vec3(-.35, .45, .8))), 0.), 85.);
    float strip = pow(max(dot(n, normalize(vec3(.7, .18, .65))), 0.), 48.);
    vec3 color = paint * (.44 + .78 * diffuse) + vec3(.19, .11, .10) * edge;
    ${print}
    color += gloss * (shine + .48 * strip);
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }`

function Shell({ profile, color, gloss, artwork, print = madLabs, materialRef }) {
  const geometry = useMemo(() => shellGeometry(profile), [profile])
  const uniforms = useMemo(() => ({
    paint: { value: new Color(color) }, gloss: { value: gloss }, artwork: { value: artwork }, power: { value: 0 },
  }), [color, gloss, artwork])
  return (
    <mesh geometry={geometry} castShadow>
      <shaderMaterial ref={materialRef} uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader(print)} />
    </mesh>
  )
}

function TalhaVape({ item, motion, artwork }) {
  const display = useRef(null)
  const muha = item === 'muha'
  useFrame(() => { display.current.uniforms.power.value = motion.lift })
  return (
    <group name={muha ? 'MuhaHorchata' : 'GeekBarPulse'} scale={VAPE_SCALE}>
      {muha ? (
        <>
          <Shell profile={muhaCap} color="#e4b22c" gloss={1.25} artwork={artwork} print={horchata} />
          <Shell profile={muhaBody} color="#202024" gloss={.08} artwork={artwork} print={horchata} materialRef={display} />
        </>
      ) : (
        <>
          <Shell profile={geekTip} color="#434881" gloss={.82} print="" />
          <Shell profile={geekBody} color="#55508f" gloss={.38} artwork={artwork} print={pulse} materialRef={display} />
        </>
      )}
      <mesh position={muha ? [0, 400, 0] : [-38, 379, 0]} scale={[23, 2, 10]}>
        <sphereGeometry args={[1, 16, 8]} />
        <meshBasicMaterial color="#140f16" />
      </mesh>
    </group>
  )
}

export function VapeModel({ item, motion }) {
  const artwork = useSceneTexture(item === 'vape' ? face : `/realism/models/items/${item}.webp`)
  if (item !== 'vape') return <TalhaVape item={item} motion={motion} artwork={artwork} />
  return (
    <group name="MadLabsVape" scale={VAPE_SCALE}>
      <Shell profile={body} color="#f69291" gloss={.32} artwork={artwork} />
      <Shell profile={cap} color="#e01522" gloss={1.15} artwork={artwork} />
      <Shell profile={tip} color="#ffc0b4" gloss={.16} artwork={artwork} />
    </group>
  )
}
