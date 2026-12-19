import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { useEquipment } from './useEquipment'

const sides = [-1, 1]

// The two soles land in time with the two taps in playEquipment.
function fit(side, worn, using, progress) {
  if (!using) return worn ? 1 : 0
  const start = side < 0 ? .03 : .35
  const t = MathUtils.smootherstep(progress, start, start + .34)
  return worn ? 1 - t : t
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
