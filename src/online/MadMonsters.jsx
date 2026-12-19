import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useSceneNodes } from '../realism/sceneAssets'
import { MathUtils } from 'three'
import { madHaunt } from './madFeeling'
import { playMadScare } from './nomSound'

// Use the room creature's vertex colours and pivot each apparition around the
// skull. Separate materials leave the actual opponent and its lighting alone.
function Apparition({ nodes, side, volume }) {
  const root = useRef(null)
  const skin = useRef(null)
  const eyes = useRef([])
  const teeth = useRef(null)
  const sound = useRef(null)
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), [])

  useEffect(() => () => {
    sound.current?.stop?.()
    sound.current = null
  }, [volume])

  useFrame(({ camera }) => {
    const group = root.current
    const now = performance.now()
    const haunt = madHaunt(now)
    group.visible = !!haunt && (side === haunt.side || haunt.stage >= 4)
    if (!group.visible) {
      sound.current?.stop?.()
      sound.current = null
      return
    }

    const { phase, stage, jumpAge, dread } = haunt
    const lead = side === haunt.side
    const jump = lead && jumpAge >= 0 && jumpAge < 890
    const kind = jump ? 'snarl' : lead && phase < 800 ? 'heartbeat' : null
    if (kind && kind !== sound.current?.kind && !document.hidden) {
      sound.current?.stop?.()
      const stop = playMadScare(volume * (reduced.matches ? .45 : 1), kind === 'heartbeat')
      sound.current = { kind, stop }
    }

    const t = now / 1000
    const rush = jump ? MathUtils.smoothstep(jumpAge, 0, 155) * (1 - MathUtils.smoothstep(jumpAge, 520, 890)) : 0
    const motion = reduced.matches ? 0 : 1
    const lunge = rush * motion
    const drift = Math.sin(t * 2.2 + side) * motion
    const distance = .82 - .5 * lunge
    const halfHeight = distance * Math.tan(camera.fov * Math.PI / 360)
    const x = side * (.87 + .06 * drift + .34 * (1 - dread)) * (1 - lunge)
    const y = (.2 + .16 * drift - (lead ? 0 : .44)) * (1 - lunge)

    group.position.set(x * halfHeight * camera.aspect, y * halfHeight, -distance)
    group.position.multiplyScalar(.45).applyQuaternion(camera.quaternion).add(camera.position)
    group.rotation.set(-.16, -side * .53 * (1 - lunge), .37 + side * (.32 + .1 * drift) + .09 * lunge * Math.sin(t * 34), 'YXZ')
    group.quaternion.premultiply(camera.quaternion)
    const light = (lead ? .56 : .35) + (stage - 3) * .12 + rush * .86
    skin.current.color.setRGB(light * 1.3, light * .77, light * .74)
    for (const eye of eyes.current) {
      eye.color.setRGB(2.8, .09 + rush * .24, .06 + rush * .1)
      eye.opacity = dread
    }
    teeth.current.color.setRGB(light, light * .8, light * .72)
    skin.current.opacity = teeth.current.opacity = dread
  })

  return (
    <group ref={root} name="MadApparition" scale={.45} visible={false}>
      <group position={[-.03, -.86, -.3]}>
        <mesh geometry={nodes.monster_body.geometry} renderOrder={8}>
          <meshBasicMaterial ref={skin} vertexColors transparent fog={false} />
        </mesh>
        <mesh geometry={nodes.monster_teeth.geometry} renderOrder={9}>
          <meshBasicMaterial ref={teeth} vertexColors transparent fog={false} />
        </mesh>
        {['monster_eye_0', 'monster_eye_1'].map((name, i) => (
          <mesh key={name} geometry={nodes[name].geometry} renderOrder={9}>
            <meshBasicMaterial vertexColors transparent fog={false} ref={el => { eyes.current[i] = el }} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

export function MadMonsters({ volume }) {
  const nodes = useSceneNodes('/realism/models/monster-v2.glb')
  return [-1, 1].map(side => <Apparition key={side} side={side} nodes={nodes} volume={volume} />)
}
