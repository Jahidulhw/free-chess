import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { BotAvatarBoundary as ItemBoundary } from '../realism/BotAvatarBoundary'
import { createBite } from './holdPose'

const base = '/realism/models/items/'
const assets = { sandwich: base + 'chicken-sandwich.glb', controller: base + 'controller.glb' }
const grips = base + 'grips.glb'

function Model({ item }) {
  const { scene } = useGLTF(assets[item])
  // Each player can equip the same prop. Only share the GPU resources.
  const instance = useMemo(() => scene.clone(), [scene])
  return <primitive object={instance} />
}

export function HeldItem({ item }) {
  return (
    <ItemBoundary key={item}>
      <Suspense fallback={null}>
        <Model item={item} />
      </Suspense>
    </ItemBoundary>
  )
}

function ViewModel({ item, eating }) {
  const { nodes } = useGLTF(grips)
  const view = useRef(null)
  const grip = useRef(null)
  const prop = useRef(null)
  const bite = useMemo(() => createBite(), [])
  const pad = item === 'controller'
  const hands = pad ? nodes.Gamepad : nodes.Sandwich

  useFrame(({ camera, clock }) => {
    bite.update(eating)
    const { lift, size } = bite
    const bob = .002 * Math.sin(clock.elapsedTime * 2.3)
    view.current.position.copy(camera.position)
    view.current.quaternion.copy(camera.quaternion)
    grip.current.position.set(.035 * (1 - lift), -.128 + bob + .092 * lift, -.394 + .257 * lift)
    grip.current.rotation.x = pad ? .56 : .04 + .09 * lift
    prop.current.scale.setScalar(size)
    for (const hand of grip.current.children) {
      if (hand !== prop.current) hand.position.x = -Math.sign(hand.scale.x) * (1 - size) * .032
    }
  })

  // Work in camera space, close enough to keep the hands in front of the board.
  return (
    <group ref={view} scale={.54}>
      <group ref={grip}>
        <group ref={prop} name="LocalHeldItem"><Model item={item} /></group>
        {[-1, 1].map(side => (
          <mesh key={side} geometry={hands.geometry} material={hands.material}
            scale={[side, 1, 1]} dispose={null} />
        ))}
      </group>
    </group>
  )
}

export function FirstPersonItem({ inventory }) {
  useEffect(() => {
    for (const url of [grips, ...Object.values(assets)]) useGLTF.preload(url)
  }, [])
  if (!inventory.item) return null
  return (
    <ItemBoundary key={inventory.item}>
      <Suspense fallback={null}>
        <ViewModel item={inventory.item} eating={inventory.eating} />
      </Suspense>
    </ItemBoundary>
  )
}
