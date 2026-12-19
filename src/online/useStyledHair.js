import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils } from 'three'

// Tahsan's fringe and face share a mesh. Lift the crown and sweep the tips
// above the hairline in bind space, before skinning moves the head.
function addVolume(mesh) {
  const source = mesh.geometry
  const geometry = source.clone()
  const position = geometry.attributes.position
  const swept = position.clone()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const hair = MathUtils.smoothstep(y, 1.617, 1.702)
    const tips = .5 + .5 * Math.sin(151 * x + 37 * z) * Math.cos(93 * z)
    swept.setXYZ(i, x * (1 + hair * .1) + .015 * hair, y + hair * (.022 + .022 * tips), z - hair * .023)
  }
  geometry.morphAttributes.position = [swept]
  mesh.geometry = geometry
  mesh.updateMorphTargets()
  return () => {
    mesh.geometry = source
    mesh.morphTargetInfluences = undefined
    mesh.morphTargetDictionary = undefined
    geometry.dispose()
  }
}

export function useStyledHair(avatar, styled) {
  const restore = useRef(null)
  const mesh = avatar.getObjectByName('Tahsan')
  useEffect(() => () => {
    restore.current?.()
    restore.current = null
  }, [mesh])
  useFrame((_, dt) => {
    if (!mesh?.isSkinnedMesh) return
    const active = typeof styled === 'function' ? styled() : styled
    if (!restore.current) {
      if (!active) return
      restore.current = addVolume(mesh)
    }
    const weights = mesh.morphTargetInfluences
    weights[0] = MathUtils.damp(weights[0], active ? 1 : 0, 6, dt)
  })
}
