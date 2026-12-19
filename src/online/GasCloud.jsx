import { useMemo, useRef } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { BufferAttribute, BufferGeometry, Color, ShaderMaterial, Vector3 } from 'three'
import { EXHALE_AT, HIT_MS } from './useInventory'
import { madLevel } from './madFeeling'

// A ghostly pale-green cloud breathed out after each vape hit. It lives in the
// scene's world space so it hangs in the air where it was exhaled, rising,
// spreading and fading. `source(position, direction)` writes the mouth's
// world position and the way it faces.
const COUNT = 160
const EXHALE_MS = 1700
const LIFE = 3.2

const vertexShader = `
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(-mv.z, .05);
    gl_Position = projectionMatrix * mv;
    vAlpha = aAlpha;
  }`
const fragmentShader = `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - .5;
    float d = length(c);
    float wisp = .75 + .25 * sin(atan(c.y, c.x) * 3.0 + d * 14.0);
    float a = smoothstep(.5, .05, d) * wisp * vAlpha;
    if (a < .004) discard;
    gl_FragColor = vec4(uColor, a);
  }`

// `hitting` may be a boolean or a function read every frame.
export function GasCloud({ hitting: hittingProp, source, local = false }) {
  const scene = useThree((s) => s.scene)
  const points = useRef(null)
  const tmp = useMemo(() => ({ pos: new Vector3(), dir: new Vector3() }), [])
  const cloud = useMemo(() => {
    const geometry = new BufferGeometry()
    const position = new BufferAttribute(new Float32Array(COUNT * 3), 3)
    const size = new BufferAttribute(new Float32Array(COUNT), 1)
    const alpha = new BufferAttribute(new Float32Array(COUNT), 1)
    geometry.setAttribute('position', position)
    geometry.setAttribute('aSize', size)
    geometry.setAttribute('aAlpha', alpha)
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 400 }, uColor: { value: new Color('#b9e6c4') } },
    })
    return { geometry, material }
  }, [])
  const state = useRef(null)

  useFrame(({ camera, size }, rawDt) => {
    if (!points.current) return
    const dt = Math.min(rawDt, .1)
    const s = state.current ??= {
      start: null, was: false, emitted: 0, next: 0,
      vel: new Float32Array(COUNT * 3), age: new Float32Array(COUNT).fill(LIFE), grow: new Float32Array(COUNT),
    }
    const now = performance.now()
    const hitting = typeof hittingProp === 'function' ? hittingProp() : hittingProp
    const { position, aSize, aAlpha } = points.current.geometry.attributes
    points.current.material.uniforms.uScale.value = size.height / 2 / Math.tan((camera.fov * Math.PI) / 360)

    // Breathe out from EXHALE_AT of the way through the hit, for EXHALE_MS
    if (hitting && !s.was) s.start = now
    s.was = hitting
    if (s.start !== null) {
      const t = now - s.start - HIT_MS * EXHALE_AT
      if (t > EXHALE_MS) s.start = null
      else if (t >= 0 && source(tmp.pos, tmp.dir)) {
        const strength = 1 - t / EXHALE_MS
        const extra = local ? Math.max(0, madLevel(now) - 1) : 0
        s.next += dt * (37 + extra * 6) * (.35 + strength)
        while (s.next >= 1) {
          s.next -= 1
          const i = s.emitted++ % COUNT
          const speed = .35 + .45 * strength
          position.setXYZ(i, tmp.pos.x, tmp.pos.y, tmp.pos.z)
          s.vel[i * 3] = tmp.dir.x * speed + (Math.random() - .5) * .12
          s.vel[i * 3 + 1] = tmp.dir.y * speed + .05 + Math.random() * .06
          s.vel[i * 3 + 2] = tmp.dir.z * speed + (Math.random() - .5) * .12
          s.age[i] = 0
          s.grow[i] = .78 + Math.random() * .6 + extra * .11
        }
      }
    } else s.next = 0

    const p = position.array
    const drag = Math.exp(-dt * 1.6)
    for (let i = 0; i < COUNT; i += 1) {
      if (s.age[i] >= LIFE) { aAlpha.array[i] = 0; continue }
      const age = (s.age[i] += dt)
      s.vel[i * 3] *= drag
      s.vel[i * 3 + 2] *= drag
      s.vel[i * 3 + 1] = s.vel[i * 3 + 1] * drag + dt * .09 // warm gas rises
      p[i * 3] += (s.vel[i * 3] + Math.sin(age * 2.1 + i) * .24) * dt
      p[i * 3 + 1] += s.vel[i * 3 + 1] * dt
      p[i * 3 + 2] += (s.vel[i * 3 + 2] + Math.cos(age * 1.7 + i) * .24) * dt
      const k = age / LIFE
      aSize.array[i] = (.05 + .5 * Math.sqrt(k)) * s.grow[i]
      aAlpha.array[i] = Math.min(age * 6, 1) * (1 - k) * (1 - k) * .2
    }
    position.needsUpdate = aSize.needsUpdate = aAlpha.needsUpdate = true
  })

  return createPortal(
    <points ref={points} geometry={cloud.geometry} material={cloud.material} frustumCulled={false} renderOrder={5} />,
    scene,
  )
}
