import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AnimationClip, AnimationMixer, DirectionalLight, Euler, HemisphereLight,
  MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGLRenderTarget,
} from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { useSceneModel, useSceneTexture } from '../realism/sceneAssets'
import { useRealism } from '../realism/RealismContext'
import { useStyledHair } from './useStyledHair'
import polish from './polish.svg'

// The local camera has hands but no visible body. Render the player's own
// rig from across the glass, on the room's WebGL context, only while equipped.
function Reflection({ inventory, motion }) {
  const { scene, animations } = useSceneModel(inventory.character.model)
  const concrete = useSceneTexture('/realism/textures/wall/diff_1k.jpg')
  const { mobile, roomLightOn } = useRealism()
  const mirror = useMemo(() => {
    const avatar = clone(scene)
    const head = avatar.getObjectByName('Head')
    const mixer = new AnimationMixer(avatar)
    mixer.clipAction(AnimationClip.findByName(animations, 'Idle')).play()
    const stage = new Scene()
    const wall = new Mesh(new PlaneGeometry(1.5, 1.5), new MeshBasicMaterial({ map: concrete }))
    wall.position.set(0, 1.5, -.8)
    stage.add(wall)
    const key = new DirectionalLight('#fff2db', 2)
    key.position.set(-1, 1.8, 2)
    const rim = new DirectionalLight('#b7e3ff', 3)
    rim.position.set(1, 1, -1)
    stage.add(avatar, key, rim, new HemisphereLight('#d8efff', '#9e806d', 1.05))
    const lens = new PerspectiveCamera(40, 1, .03, 2)
    const res = mobile ? 256 : 384
    const target = new WebGLRenderTarget(res, res)
    target.texture.repeat.x = -1
    target.texture.offset.x = 1
    return {
      avatar, head, mixer, stage, lens, key, target, wall,
      angles: new Euler(), focus: new Vector3(), lastYaw: null, turn: 0, elapsed: 0,
    }
  }, [scene, animations, mobile, concrete])
  useStyledHair(mirror.avatar, inventory.styled)
  useEffect(() => () => {
    mirror.target.dispose()
    mirror.wall.geometry.dispose()
    mirror.wall.material.dispose()
    mirror.avatar.traverse(node => { if (node.isSkinnedMesh) node.skeleton.dispose() })
  }, [mirror])

  useFrame(({ camera, gl }, dt) => {
    const { stage, key, lens, head, angles, focus, mixer, target } = mirror
    mirror.elapsed += dt
    if (mirror.lastYaw !== null && mirror.elapsed < 1 / (mobile ? 24 : 40)) return
    const delta = Math.min(mirror.elapsed, .1)
    mirror.elapsed = 0
    mixer.update(delta)
    angles.setFromQuaternion(camera.quaternion, 'YXZ')
    // A little lag as the player turns gives the reflection parallax.
    const yaw = angles.y - (mirror.lastYaw ?? angles.y)
    mirror.lastYaw = angles.y
    mirror.turn = MathUtils.damp(MathUtils.clamp(mirror.turn + Math.sin(yaw), -.5, .5), 0, 4, delta)
    head.rotation.set(.035 + MathUtils.clamp(-angles.x * .25, -.2, .24), mirror.turn, 0, 'YXZ')
    head.getWorldPosition(focus)
    focus.y += .078 + (inventory.styled ? .014 : 0)
    lens.position.copy(focus)
    lens.position.x += .07 * (1 - motion.lift)
    lens.position.z += .76 - .125 * motion.lift
    lens.lookAt(focus)
    key.intensity = roomLightOn ? 2.5 : 1.45
    mirror.wall.position.x = -.17 * mirror.turn
    mirror.wall.material.color.set(roomLightOn ? '#647975' : '#293935')

    const previous = gl.getRenderTarget()
    try {
      gl.setRenderTarget(target)
      gl.clear()
      gl.render(stage, lens)
    } finally {
      gl.setRenderTarget(previous)
    }
  })

  return <meshBasicMaterial map={mirror.target.texture} toneMapped={false} />
}

export function PocketMirror({ inventory, motion }) {
  const metal = useSceneTexture(polish)
  return (
    <group name="PocketMirror">
      <mesh position-y={-.006}>
        <capsuleGeometry args={[.013, .135, 6, 16]} />
        <meshMatcapMaterial color="#e7ad62" matcap={metal} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[.014, .014, .092, 20]} />
        <meshMatcapMaterial color="#194846" />
      </mesh>
      <group position-y={.131}>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[.078, .074, .012, 56]} />
          <meshMatcapMaterial color="#c79550" matcap={metal} />
        </mesh>
        <mesh position-z={-.0065} rotation-y={Math.PI}>
          <circleGeometry args={[.069, 56]} />
          <meshMatcapMaterial color="#17423f" />
        </mesh>
        <mesh position-z={.006}>
          <torusGeometry args={[.075, .004, 10, 64]} />
          <meshMatcapMaterial color="#ffca80" matcap={metal} />
        </mesh>
        <mesh position-z={.0065}>
          <circleGeometry args={[.072, 56]} />
          {inventory
            ? <Reflection inventory={inventory} motion={motion} />
            : <meshMatcapMaterial matcap={metal} />}
        </mesh>
        <mesh position-z={.0068}>
          <circleGeometry args={[.072, 56]} />
          <meshBasicMaterial map={metal} transparent opacity={.045} depthWrite={false} />
        </mesh>
      </group>
    </group>
  )
}
