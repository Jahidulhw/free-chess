import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BufferAttribute, BufferGeometry, MathUtils, Vector2 } from 'three'
import { useSceneNodes, useSceneTexture } from '../realism/sceneAssets'
import { createItemMotion, WEIGHT_SPACING } from './holdPose'
import { PocketMirror } from './PocketMirror'
import based from './based.svg'
import polish from './polish.svg'

// Lathed profiles in millimetres, from the bottom to the top of each part.
const profile = pairs => pairs.map(([r, y]) => new Vector2(r / 1000, y / 1000))
const plate = profile([[0, 56], [58, 56], [72, 67], [72, 109], [60, 121], [0, 121]])
const bottle = profile([[0, -48], [31, -48], [35, -46], [36, -42], [36, 74],
  [35, 81], [33, 86], [28, 91], [21, 95], [14, 97], [0, 97]])
const nozzle = profile([[0, 0], [10, 0], [10, 23], [9, 25], [0, 25]])

function Dumbbell({ side, motion, local }) {
  const metal = useSceneTexture(polish)
  const pulse = useRef(null)
  const weight = useRef(null)
  useFrame(() => {
    const { lift, progress } = motion
    const t = (progress * 2 % 1 - .46) / .45
    weight.current.rotation.y = side * ((local ? .37 : .08) + lift * .19)
    weight.current.rotation.z = side * (.08 - lift * .19)
    pulse.current.visible = t > 0 && t < 1
    if (pulse.current.visible) {
      pulse.current.scale.setScalar(1 + t * .89)
      pulse.current.material.opacity = .85 * (1 - t) ** 2
    }
  })
  return (
    <group ref={weight} position-x={side * (local ? .153 : WEIGHT_SPACING)}>
      <mesh rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[.015, .015, .15, 16]} />
        <meshMatcapMaterial matcap={metal} />
      </mesh>
      {[-1, 1].map(end => (
        <group key={end} rotation-z={-end * Math.PI / 2}>
          <mesh castShadow>
            <latheGeometry args={[plate, 8]} />
            <meshMatcapMaterial flatShading color="#353b42" />
          </mesh>
          <mesh position-y={.089}>
            <cylinderGeometry args={[.0725, .0725, .009, 8, 1, true]} />
            <meshMatcapMaterial color="#ff901d" toneMapped={false} />
          </mesh>
          <mesh position-y={.122}>
            <cylinderGeometry args={[.035, .035, .005, 32]} />
            <meshMatcapMaterial color="#d7dfe2" matcap={metal} />
          </mesh>
          <mesh position-y={.126}>
            <cylinderGeometry args={[.017, .017, .006, 6]} />
            <meshMatcapMaterial color="#17191a" />
          </mesh>
        </group>
      ))}
      <mesh ref={pulse} visible={false}>
        <torusGeometry args={[.112, .003, 6, 48]} />
        <meshBasicMaterial color="#ffb445" transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>
  )
}

// A pair of overlapping cones. The head of each pulse breaks into fine
// droplets while the larger particles make a soft cloud behind it.
const mistVertex = `
  uniform float progress;
  uniform float height;
  varying float alpha;
  varying float drop;
  void main() {
    float age = (progress - position.z) / .27;
    float t = clamp(age, 0., 1.);
    drop = step(.55, fract(position.z * 1391.));
    float z = (.21 + .06 * drop) * t;
    vec3 p = vec3(position.xy * (.003 + .085 * t), z);
    p.y += .037 * t * t;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    float diameter = mix(.012 + .07*t, .003, drop);
    gl_PointSize = clamp(.5 * height * diameter * projectionMatrix[1][1] * length(modelViewMatrix[0].xyz) / max(.05, -mv.z), 1., 90.);
    gl_Position = projectionMatrix * mv;
    alpha = sin(t * 3.14159) * mix(.21, .92, drop);
  }`
const mistFragment = `
  varying float alpha;
  varying float drop;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    float falloff = max(0., 1. - dot(p,p));
    gl_FragColor = vec4(mix(vec3(.54,.83,.91),vec3(1.,.87,.58),drop),alpha * falloff * falloff);
    #include <colorspace_fragment>
  }`

function SprayHead({ motion }) {
  const pump = useRef(null)
  const mist = useRef(null)
  const drops = useMemo(() => {
    const seeds = new BufferAttribute(new Float32Array(240 * 3), 3)
    for (let i = 0; i < seeds.count; i++) {
      const r = Math.sqrt((i % 120) / 120)
      const a = i * 2.4
      seeds.setXYZ(i, Math.sin(a) * r, Math.cos(a) * r, (i < 120 ? .30 : .54) + (i * .037 % .09))
    }
    return new BufferGeometry().setAttribute('position', seeds)
  }, [])
  useEffect(() => () => drops.dispose(), [drops])
  const uniforms = useMemo(() => ({ progress: { value: 0 }, height: { value: 0 } }), [])
  useFrame(({ gl }) => {
    const t = motion.progress
    const press = start => MathUtils.smoothstep(t, start - .04, start) - MathUtils.smoothstep(t, start + .05, start + .1)
    pump.current.position.y = .117 - .006 * (press(.30) + press(.54))
    mist.current.visible = t > .3 && t < .9
    // Fiber copies the initial uniforms onto the material.
    mist.current.material.uniforms.progress.value = t
    mist.current.material.uniforms.height.value = gl.domElement.height
  })
  return (
    <group ref={pump}>
      <mesh><latheGeometry args={[nozzle, 24]} /><meshMatcapMaterial color="#252529" /></mesh>
      <mesh position={[0, .015, .01]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[.0033, .0033, .002, 16]} />
        <meshMatcapMaterial color="#e7d7b9" />
      </mesh>
      <points ref={mist} geometry={drops} position={[0, .015, .012]} frustumCulled={false}>
        <shaderMaterial vertexShader={mistVertex} fragmentShader={mistFragment} uniforms={uniforms}
          transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
    </group>
  )
}

function SeaSaltSpray({ motion }) {
  const logo = useSceneTexture(based)
  const metal = useSceneTexture(polish)
  return (
    <group name="BasedSantal">
      <mesh castShadow>
        <latheGeometry args={[bottle, 40]} />
        <meshMatcapMaterial color="#454043" />
      </mesh>
      <mesh position-y={.018}>
        <cylinderGeometry args={[.03625, .03625, .105, 28, 1, true, -.93, 1.86]} />
        <meshBasicMaterial map={logo} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position-y={.106}>
        <cylinderGeometry args={[.015, .016, .022, 32]} />
        <meshMatcapMaterial color="#403c3c" matcap={metal} />
      </mesh>
      <SprayHead motion={motion} />
    </group>
  )
}

export function TahsanItem({ item, motion, inventory }) {
  if (item === 'mirror') return <PocketMirror inventory={inventory} motion={motion} />
  if (item === 'spray') return <SeaSaltSpray motion={motion} />
  return [-1, 1].map(side => <Dumbbell key={side} side={side} local={!!inventory} motion={motion} />)
}

export function TahsanView({ inventory, grips }) {
  const { item, using } = inventory
  const { Gamepad, Sandwich } = useSceneNodes(grips)
  const view = useRef(null)
  const grip = useRef(null)
  const motion = useMemo(createItemMotion, [])
  const weights = item === 'weights'
  const mirror = item === 'mirror'

  useFrame(({ camera, clock }, dt) => {
    motion.update(using, item, dt)
    const { lift } = motion
    const bob = .0025 * Math.sin(clock.elapsedTime * 2.3)
    view.current.position.copy(camera.position)
    view.current.quaternion.copy(camera.quaternion)
    const { position, rotation } = grip.current
    // Move back only as far as needed to fit a portrait viewport.
    if (weights) {
      const arc = Math.sin(Math.PI * lift)
      position.set(0, -.156 + .181 * lift + bob, -Math.max(.55 + .06 * arc - .124 * lift, .52 / camera.aspect))
      rotation.x = .12 - .45 * lift
    } else if (mirror) {
      const x = .108 * (1 - lift)
      position.set(x, -.17 + .034 * lift + bob, -Math.max(.44 - .196 * lift, (x + .092) / (.58 * camera.aspect)))
      rotation.set(-.06 * (1 - lift), -.27 * (1 - lift), .07 * (1 - lift), 'YXZ')
    } else {
      const x = Math.min(.112, .13 * camera.aspect)
      position.set(x, -.146 + .057 * lift + bob, -.408 + .084 * lift)
      rotation.set(-.18 * lift, -.13 - .37 * lift, .12 * (1 - lift), 'YXZ')
    }
  })

  return (
    <group ref={view} scale={.54}>
      <group ref={grip}>
        <group name="LocalHeldItem"><TahsanItem item={item} inventory={inventory} motion={motion} /></group>
        {weights ? [-1, 1].map(side => (
          <mesh key={side} geometry={Gamepad.geometry} position={[side * .08, .004, 0]}
            rotation-x={.72} scale={[side, 1, 1]}>
            <meshMatcapMaterial vertexColors color="#7d8386" />
          </mesh>
        )) : (
          <mesh geometry={Sandwich.geometry} position={[-.043, mirror ? -.008 : -.027, -.01]}
            scale={mirror ? [.76, .92, .6] : [.98, .91, .92]}>
            <meshMatcapMaterial vertexColors color="#7d8386" />
          </mesh>
        )}
      </group>
    </group>
  )
}
