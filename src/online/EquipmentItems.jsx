import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BufferAttribute, BufferGeometry, MathUtils } from 'three'
import { useSceneNodes } from '../realism/sceneAssets'
import { createItemMotion, WEIGHT_SPACING } from './holdPose'
import { PocketMirror } from './PocketMirror'
import { useEquipment } from './useEquipment'

function Dumbbell({ side, motion, local }) {
  const { model } = useEquipment('weights')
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
      <primitive object={model} />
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
    float diameter = mix(.008 + .052*t, .002, drop);
    gl_PointSize = clamp(.5 * height * diameter * projectionMatrix[1][1] * length(modelViewMatrix[0].xyz) / max(.05, -mv.z), 1., 90.);
    gl_Position = projectionMatrix * mv;
    alpha = sin(t * 3.14159) * mix(.11, .75, drop);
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

function SprayBottle({ item, motion }) {
  const { model } = useEquipment(item)
  const cologne = item === 'cologne'
  const pump = model.getObjectByName('Pump')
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
    pump.position.y = -.006 * (press(.30) + press(.54))
    mist.current.position.y = (cologne ? .106 : .132) + pump.position.y
    mist.current.visible = t > .3 && t < .9
    // Fiber copies the initial uniforms onto the material.
    mist.current.material.uniforms.progress.value = t
    mist.current.material.uniforms.height.value = gl.domElement.height
  })
  return (
    <group name={cologne ? 'LeMaleInBlue' : 'BasedSantal'}>
      <primitive object={model} />
      <points ref={mist} geometry={drops} position={[0, .132, .012]} frustumCulled={false}>
        <shaderMaterial vertexShader={mistVertex} fragmentShader={mistFragment} uniforms={uniforms}
          transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
    </group>
  )
}

export function EquipmentItem({ item, motion, inventory, view }) {
  if (item === 'mirror') return <PocketMirror inventory={inventory} motion={motion} view={view} />
  if (item === 'spray' || item === 'cologne') return <SprayBottle item={item} motion={motion} />
  return [-1, 1].map(side => <Dumbbell key={side} side={side} local={!!inventory} motion={motion} />)
}

export function EquipmentView({ inventory, grips }) {
  const { item, using } = inventory
  const { Gamepad, Sandwich } = useSceneNodes(grips)
  const view = useRef(null)
  const grip = useRef(null)
  const motion = useMemo(() => createItemMotion(), [])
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
      position.set(x, -.158 + .041 * lift + bob, -Math.max(.44 - .196 * lift, (x + .092) / (.58 * camera.aspect)))
      rotation.set(-.06 * (1 - lift), -.27 * (1 - lift), .07 * (1 - lift), 'YXZ')
    } else {
      const x = Math.min(.112, .13 * camera.aspect)
      const cologne = item === 'cologne'
      position.set(x, (cologne ? -.116 : -.146) + .057 * lift + bob, -.408 + .084 * lift)
      rotation.set((cologne ? .08 : -.18) * lift, -.13 - .37 * lift, .12 * (1 - lift), 'YXZ')
    }
  })

  return (
    <group ref={view} scale={.54}>
      <group ref={grip}>
        <group name="LocalHeldItem"><EquipmentItem item={item} inventory={inventory} motion={motion} view={view} /></group>
        {weights ? [-1, 1].map(side => (
          <mesh key={side} geometry={Gamepad.geometry} position={[side * .08, .004, 0]}
            rotation-x={.72} scale={[side, 1, 1]}>
            <meshMatcapMaterial vertexColors color="#7d8386" />
          </mesh>
        )) : (
          <mesh geometry={Sandwich.geometry} position={mirror ? [-.043, .023, .003] : [-.043, -.027, -.01]}
            scale={mirror ? [.75, .92, .65] : item === 'cologne' ? [.96, .88, .65] : [.98, .91, .92]}>
            <meshMatcapMaterial vertexColors color={item === 'cologne' ? '#9abcca' : '#7d8386'} />
          </mesh>
        )}
      </group>
    </group>
  )
}
