import { Suspense, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useSceneModel, useSceneNodes } from '../realism/sceneAssets'
import { BotAvatarBoundary as ItemBoundary } from '../realism/BotAvatarBoundary'
import { useRealism } from '../realism/RealismContext'
import { createItemMotion } from './holdPose'
import { TahsanItem, TahsanView } from './TahsanItems'
import { TIP_OFFSET, VapeModel } from './VapeModel'
import { GasCloud } from './GasCloud'
import { MadMonsters } from './MadMonsters'

const base = '/realism/models/items/'
const assets = { sandwich: base + 'chicken-sandwich.glb', controller: base + 'controller.glb' }
const grips = base + 'grips.glb'

function Model({ item }) {
  return item === 'vape' ? <VapeModel /> : <GltfModel item={item} />
}

function GltfModel({ item }) {
  const { scene } = useSceneModel(assets[item])
  // Each player can equip the same prop. Only share the GPU resources.
  const instance = useMemo(() => scene.clone(), [scene])
  return <primitive object={instance} />
}

export function HeldItem({ item, motion }) {
  return (
    <ItemBoundary key={item}>
      <Suspense fallback={null}>
        {item === 'vape' || assets[item]
          ? <Model item={item} />
          : <TahsanItem item={item} motion={motion} />}
      </Suspense>
    </ItemBoundary>
  )
}

function ViewModel({ item, eating }) {
  const nodes = useSceneNodes(grips)
  const view = useRef(null)
  const grip = useRef(null)
  const prop = useRef(null)
  const bite = useMemo(createItemMotion, [])
  const pad = item === 'controller'
  const vape = item === 'vape'
  const hands = pad ? nodes.Gamepad : nodes.Sandwich

  useFrame(({ camera, clock }) => {
    bite.update(eating, item)
    const { lift, size } = bite
    const bob = .002 * Math.sin(clock.elapsedTime * 2.3)
    view.current.position.copy(camera.position)
    view.current.quaternion.copy(camera.quaternion)
    if (vape) {
      // Up to the lips with the mouthpiece tipped toward you
      grip.current.position.set(.063 * (1 - lift) + TIP_OFFSET * lift, -.087 + bob, -.305 + .13 * lift)
      grip.current.rotation.set(.16 + 1.09 * lift, -.16 * (1 - lift), -.045 * (1 - lift))
    } else {
      grip.current.position.set(.035 * (1 - lift), -.128 + bob + .092 * lift, -.394 + .257 * lift)
      grip.current.rotation.x = pad ? .56 : .04 + .09 * lift
    }
    prop.current.scale.setScalar(size)
    const pinch = vape ? .004 : (1 - size) * .032
    for (const hand of grip.current.children) {
      if (hand !== prop.current) hand.position.set(-Math.sign(hand.scale.x) * pinch, vape ? -.031 : 0, 0)
    }
  })

  // Work in camera space, close enough to keep the hands in front of the board.
  return (
    <group ref={view} scale={.54}>
      <group ref={grip}>
        <group ref={prop} name="LocalHeldItem"><Model item={item} /></group>
        {[-1, 1].map(side => vape ? (
          <mesh key={side} geometry={hands.geometry} scale={[side * .75, .86, .39]}>
            <meshMatcapMaterial vertexColors color="#c39b9c" />
          </mesh>
        ) : (
          <mesh key={side} geometry={hands.geometry} material={hands.material}
            scale={[side, 1, 1]} dispose={null} />
        ))}
      </group>
    </group>
  )
}

// Breath leaves just below and ahead of the eyes, heading the way you look
function localMouth(camera) {
  return (pos, dir) => {
    camera.getWorldDirection(dir)
    pos.copy(camera.position).addScaledVector(dir, .14)
    pos.y -= .06
    dir.y += .12
    dir.normalize()
    return true
  }
}

function LocalExhale({ hitting }) {
  const camera = useThree((s) => s.camera)
  const source = useMemo(() => localMouth(camera), [camera])
  return <GasCloud hitting={hitting} source={source} local />
}

export function FirstPersonItem({ inventory }) {
  const { scaresEnabled, ambientVolume } = useRealism()
  const hitting = inventory.item === 'vape' && inventory.using
  const rohan = inventory.items.includes('vape')
  return (
    <>
      {rohan && <LocalExhale hitting={hitting} />}
      {rohan && scaresEnabled && (
        <ItemBoundary>
          <Suspense fallback={null}>
            <MadMonsters volume={ambientVolume / 100} />
          </Suspense>
        </ItemBoundary>
      )}
      {inventory.item && (
        <ItemBoundary key={inventory.item}>
          <Suspense fallback={null}>
            {rohan
              ? <ViewModel item={inventory.item} eating={inventory.using} />
              : <TahsanView inventory={inventory} grips={grips} />}
          </Suspense>
        </ItemBoundary>
      )}
    </>
  )
}
