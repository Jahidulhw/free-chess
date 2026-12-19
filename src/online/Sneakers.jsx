import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { useSceneNodes } from '../realism/sceneAssets'
import { createItemMotion } from './holdPose'
import { useEquipment } from './useEquipment'

const sides = [-1, 1]
const { lerp, smootherstep } = MathUtils

// The two soles land in time with the two taps in playEquipment.
function fit(side, worn, using, progress) {
  if (!using) return worn ? 1 : 0
  const start = side < 0 ? .03 : .35
  const t = smootherstep(progress, start, start + .34)
  return worn ? 1 - t : t
}

function LocalShoe({ side, motion, inventory, hand }) {
  const { model } = useEquipment('sneakers')
  const shoe = useRef(null)
  const palm = useRef(null)
  const cuff = useRef(null)
  useFrame(({ camera, clock }) => {
    const selected = inventory.item === 'sneakers'
    const t = fit(side, inventory.sneakersOn, selected && inventory.using, motion.progress)
    const arc = Math.sin(Math.PI * t)
    const bob = .003 * Math.sin(clock.elapsedTime * 2.3 + side * .4)
    const x = side * lerp(.122, .096, t)
    const y = -.157 + bob - .16 * arc - .04 * t
    const z = -Math.max(.625, .5 / camera.aspect) + .142 * t
    shoe.current.position.set(x, y, z)
    shoe.current.rotation.set(lerp(.26, 1, t), Math.PI / 2 - side * lerp(2.22, .15, t), -side * .07 * (1 - t))
    palm.current.position.set(side * .098, y + .009 - .21 * t, z + .049)
    palm.current.visible = t < .87
    cuff.current.position.set(x, y - .142, z + .153)
    cuff.current.visible = t > .82
  })
  return (
    <>
      <group ref={shoe} name="LocalSneaker">
        <primitive object={model} />
      </group>
      <mesh ref={palm} geometry={hand} scale={[side * .76, .88, .7]}>
        <meshMatcapMaterial vertexColors color="#9abcca" />
      </mesh>
      <mesh ref={cuff} rotation-x={-.44} visible={false}>
        <cylinderGeometry args={[.059, .081, .29, 24]} />
        <meshMatcapMaterial color="#664934" />
      </mesh>
    </>
  )
}

export function SneakerView({ inventory, grips }) {
  const { Sandwich } = useSceneNodes(grips)
  const view = useRef(null)
  const motion = useMemo(() => createItemMotion(), [])
  const direction = useMemo(() => new Vector3(), [])
  useFrame(({ camera }) => {
    const selected = inventory.item === 'sneakers'
    motion.update(selected && inventory.using, 'sneakers')
    // Slot 3 inspects the pair. Once stowed, they only come into view looking down.
    const look = selected ? 1 : smootherstep(-camera.getWorldDirection(direction).y, .83, 1)
    view.current.visible = look > 0
    view.current.position.copy(camera.position)
    view.current.quaternion.copy(camera.quaternion)
    view.current.translateY((look - 1) * .22)
  })
  return (
    <group ref={view} name="SneakerView" scale={.54}>
      {sides.map(side => (
        <LocalShoe key={side} side={side} motion={motion} inventory={inventory} hand={Sandwich.geometry} />
      ))}
    </group>
  )
}

function AvatarShoe({ avatar, side, prop, motion, pose }) {
  const { model } = useEquipment('sneakers')
  const shoe = useRef(null)
  const foot = useMemo(() => avatar.getObjectByName(side > 0 ? 'LeftFoot' : 'RightFoot'), [avatar, side])
  const target = useMemo(() => ({
    position: new Vector3(), rotation: new Quaternion(), inverse: new Quaternion(),
    turn: new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, 0)),
  }), [])
  useFrame(() => {
    const current = pose.current
    const held = current?.item === 'sneakers'
    const t = fit(side, current?.sneakersOn, held && current.using, motion.progress)
    const { position, rotation, inverse, turn } = target
    // Convert the animated ankle position back into the same space as the hand grip.
    foot.localToWorld(position.set(side * .011, -.09, .05))
    avatar.worldToLocal(position)
    avatar.getWorldQuaternion(inverse).invert()
    foot.getWorldQuaternion(rotation).premultiply(inverse).multiply(turn)
    const node = shoe.current
    if (held && prop.current && t < 1) {
      node.position.set(side * .099, -.078, 0).applyQuaternion(prop.current.quaternion)
        .add(prop.current.position).lerp(position, t)
      node.position.z += Math.sin(Math.PI * t) * .105
      node.quaternion.copy(prop.current.quaternion).multiply(turn).slerp(rotation, t)
    } else {
      node.position.copy(position)
      node.quaternion.copy(rotation)
    }
  })
  return <group ref={shoe} name="WornSneaker"><primitive object={model} /></group>
}

export function AvatarSneakers({ avatar, prop, motion, pose, worn }) {
  // The original dress shoes are part of Fahim's skinned mesh. Keep the
  // trousers and swap only the triangles below the hem on this instance.
  useLayoutEffect(() => {
    if (!worn) return
    const body = avatar.getObjectByName('Fahim')
    const original = body.geometry
    const geometry = original.clone()
    const { position } = geometry.attributes
    const triangles = geometry.index.array
    const keep = []
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i], b = triangles[i + 1], c = triangles[i + 2]
      if (Math.max(position.getY(a), position.getY(b), position.getY(c)) > .093) keep.push(a, b, c)
    }
    geometry.setIndex(keep)
    body.geometry = geometry
    return () => {
      body.geometry = original
      geometry.dispose()
    }
  }, [avatar, worn])
  return sides.map(side => (
    <AvatarShoe key={side} avatar={avatar} side={side} prop={prop} motion={motion} pose={pose} />
  ))
}
