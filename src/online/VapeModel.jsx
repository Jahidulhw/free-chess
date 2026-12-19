import { useMemo } from 'react'
import { useSceneTexture } from '../realism/sceneAssets'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import face from './madFace.svg'

// Dimensions in the front photo, scaled to a 116 mm prop. Origin at the grip.
// Each row is the height from the top, left and right edges, and half depth.
// The neck is offset to the left, with a long sloping shoulder on its right.
const SCALE = .116 / 675
export const TIP_OFFSET = 41 * SCALE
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

// Softbox reflections stay visible even with the room light switched off.
const fragmentShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  uniform vec3 paint;
  uniform float gloss;
  uniform sampler2D artwork;
  void main() {
    vec3 n = normalize(vNormal);
    float diffuse = max(dot(n, normalize(vec3(-.45, .75, .7))), 0.);
    float edge = pow(1. - abs(n.z), 3.);
    float shine = pow(max(dot(n, normalize(vec3(-.35, .45, .8))), 0.), 85.);
    float strip = pow(max(dot(n, normalize(vec3(.7, .18, .65))), 0.), 48.);
    vec3 color = paint * (.44 + .78 * diffuse) + vec3(.19, .11, .10) * edge;
    color += gloss * (shine + .48 * strip);
    vec2 uv = vec2(vPosition.x / 306., (vPosition.y + 38.) / 370.) + .5;
    vec4 ink = sRGBTransferEOTF(texture2D(artwork, uv));
    if (vPosition.z > 67. && all(lessThan(abs(uv - .5), vec2(.5)))) {
      color = mix(color, ink.rgb, ink.a);
    }
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }`

function Shell({ profile, color, gloss, artwork }) {
  const geometry = useMemo(() => shellGeometry(profile), [profile])
  const uniforms = useMemo(() => ({
    paint: { value: new Color(color) }, gloss: { value: gloss }, artwork: { value: artwork },
  }), [color, gloss, artwork])
  return (
    <mesh geometry={geometry} castShadow>
      <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} />
    </mesh>
  )
}

export function VapeModel() {
  const artwork = useSceneTexture(face)
  return (
    <group name="MadLabsVape" scale={SCALE}>
      <Shell profile={body} color="#f69291" gloss={.32} artwork={artwork} />
      <Shell profile={cap} color="#e01522" gloss={1.15} artwork={artwork} />
      <Shell profile={tip} color="#ffc0b4" gloss={.16} artwork={artwork} />
    </group>
  )
}
