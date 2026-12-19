import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AnimationClip, AnimationMixer, DirectionalLight, Euler, HemisphereLight,
  MathUtils, PerspectiveCamera, Scene, Vector3, WebGLRenderTarget,
} from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { useSceneModel } from '../realism/sceneAssets'
import { useRealism } from '../realism/RealismContext'
import { useStyledHair } from './useStyledHair'
import { useEquipment } from './useEquipment'

function createMirror(scene, animations, resolution) {
  // In first person the room has no local body. Draw the player's rig over
  // the reflected room, using the same target and a tighter portrait lens.
  const avatar = clone(scene)
  const head = avatar.getObjectByName('Head')
  const mixer = new AnimationMixer(avatar)
  mixer.clipAction(AnimationClip.findByName(animations, 'Idle')).play()
  const portrait = new Scene()
  const key = new DirectionalLight('#fff2db', 2)
  key.position.set(-1, 1.8, 2)
  const rim = new DirectionalLight('#b7e3ff', 3)
  rim.position.set(1, 1, -1)
  portrait.add(avatar, key, rim, new HemisphereLight('#d8efff', '#9e806d', 1.05))

  const target = new WebGLRenderTarget(resolution, resolution)
  target.texture.repeat.x = -1
  target.texture.offset.x = 1
  return {
    target, avatar, head, mixer, portrait, key,
    lens: new PerspectiveCamera(40, 1, .03, 2),
    roomCamera: new PerspectiveCamera(58, 1, .05, 20),
    center: new Vector3(), normal: new Vector3(), ray: new Vector3(),
    angles: new Euler(), focus: new Vector3(), lastYaw: null, turn: 0, elapsed: 0,
  }
}

function capture(gl, scene, view, glass, mirror) {
  const { target, center, normal, ray, roomCamera, portrait, lens } = mirror
  glass.getWorldPosition(center)
  glass.getWorldDirection(normal)
  // Reflect the eye-to-glass ray about the actual surface, including the
  // handle's tilt and bob. A wide field of view leaves room around the face.
  const distance = ray.subVectors(center, view.position).length()
  ray.normalize().reflect(normal)
  roomCamera.position.copy(center).addScaledVector(ray, -distance)
  roomCamera.up.setFromMatrixColumn(glass.matrixWorld, 1).normalize()
  roomCamera.lookAt(center)
  roomCamera.near = Math.max(.02, distance)
  roomCamera.updateProjectionMatrix()

  const previous = gl.getRenderTarget()
  const { autoClear } = gl
  const shadows = gl.shadowMap.autoUpdate
  const visible = view.visible
  try {
    view.visible = false
    gl.shadowMap.autoUpdate = false
    gl.setRenderTarget(target)
    gl.autoClear = true
    gl.render(scene, roomCamera)
    gl.autoClear = false
    gl.clearDepth()
    gl.render(portrait, lens)
  } finally {
    view.visible = visible
    gl.autoClear = autoClear
    gl.shadowMap.autoUpdate = shadows
    gl.setRenderTarget(previous)
  }
}

function Reflection({ inventory, motion, view }) {
  const { scene, animations } = useSceneModel(inventory.character.model)
  const { mobile, roomLightOn } = useRealism()
  const glass = useRef(null)
  const mirror = useMemo(() => createMirror(scene, animations, mobile ? 320 : 512), [scene, animations, mobile])
  useStyledHair(mirror.avatar, inventory.styled)
  useEffect(() => () => {
    mirror.target.dispose()
    mirror.avatar.traverse(node => { if (node.isSkinnedMesh) node.skeleton.dispose() })
  }, [mirror])

  useFrame(({ camera, gl, scene: room }, dt) => {
    if (!view.current || !glass.current) return
    const { lens, head, angles, focus, mixer } = mirror
    mirror.elapsed += dt
    if (mirror.lastYaw !== null && mirror.elapsed < 1 / (mobile ? 20 : 30)) return
    const delta = Math.min(mirror.elapsed, .1)
    mirror.elapsed = 0
    mixer.update(delta)
    angles.setFromQuaternion(camera.quaternion, 'YXZ')
    const yaw = angles.y - (mirror.lastYaw ?? angles.y)
    mirror.lastYaw = angles.y
    mirror.turn = MathUtils.damp(MathUtils.clamp(mirror.turn + Math.sin(yaw), -.5, .5), 0, 4, delta)
    head.rotation.set(.035 + MathUtils.clamp(-angles.x * .25, -.2, .24), mirror.turn, 0, 'YXZ')
    head.getWorldPosition(focus)
    focus.y += .078 + (inventory.styled ? .014 : 0)
    lens.position.copy(focus)
    lens.position.x += .07 * (1 - motion.lift)
    lens.position.z += .81 - .135 * motion.lift
    lens.lookAt(focus)
    mirror.key.intensity = roomLightOn ? 2.5 : 1.45
    capture(gl, room, view.current, glass.current, mirror)
  })

  return (
    <mesh ref={glass}>
      <circleGeometry args={[.0716, 72]} />
      <meshBasicMaterial map={mirror.target.texture} toneMapped={false} />
    </mesh>
  )
}

export function PocketMirror({ inventory, motion, view }) {
  const { model, studio } = useEquipment('mirror')
  return (
    <group name="PocketMirror">
      <primitive object={model} />
      <group position={[0, .131, .0047]}>
        {inventory && <Reflection inventory={inventory} motion={motion} view={view} />}
        <mesh position-z={.0002}>
          <circleGeometry args={[.0716, 72]} />
          <meshStandardMaterial color="#dae8ee" metalness={.96} roughness={.08}
            envMap={studio}
            transparent={!!inventory} opacity={inventory ? .055 : 1} depthWrite={!inventory} />
        </mesh>
      </group>
    </group>
  )
}
