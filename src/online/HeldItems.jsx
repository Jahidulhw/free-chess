import { Suspense, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useSceneModel, useSceneNodes } from '../realism/sceneAssets'
import { BotAvatarBoundary as ItemBoundary } from '../realism/BotAvatarBoundary'
import { useRealism } from '../realism/RealismContext'
import { createItemMotion } from './holdPose'
import { EquipmentItem, EquipmentView } from './EquipmentItems'
import { useEquipment } from './useEquipment'
import { SneakerView } from './Sneakers'
import { VapeModel } from './VapeModel'
import { isVape, vapes } from './vapes'
import { GasCloud } from './GasCloud'
import { MadMonsters } from './MadMonsters'

const base = '/realism/models/items/'
const assets = { sandwich: base + 'chicken-sandwich.glb', controller: base + 'controller.glb' }
const grips = base + 'grips.glb'

function Model({ item, motion }) {
  if (isVape(item)) return <VapeModel item={item} motion={motion} />
  if (item === 'hot-chicken') return <HotChicken />
  if (assets[item]) return <GltfModel item={item} />
  return <EquipmentItem item={item} motion={motion} />
}

function HotChicken() {
  const { model } = useEquipment('hot-chicken')
  return <primitive object={model} name="HotChicken" rotation={[.12, -.08, .18]} />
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
        <Model item={item} motion={motion} />
      </Suspense>
    </ItemBoundary>
  )
}

function ViewModel({ item, using, down }) {
  const nodes = useSceneNodes(grips)
  const view = useRef(null)
  const grip = useRef(null)
  const prop = useRef(null)
  const motion = useMemo(() => createItemMotion(), [])
  const pad = item === 'controller'
  const vape = vapes[item]
  const hot = item === 'hot-chicken'
  const hands = pad ? nodes.Gamepad : nodes.Sandwich

  useFrame(({ camera, clock }, dt) => {
    motion.update(using, item)
    const { lift, size } = motion
    const bob = .002 * Math.sin(clock.elapsedTime * 2.3)
    view.current.position.copy(camera.position)
    view.current.quaternion.copy(camera.quaternion)
    // The hands sink out of view as Talha loses his balance.
    const lower = down && !using ? -.22 : 0
    prop.current.position.y += (lower - prop.current.position.y) * (1 - Math.exp(-dt * 6))
    if (vape) {
      // Up to the lips with the mouthpiece tipped toward you
      const x = Math.min(.063, .1 * camera.aspect) * (1 - lift) + vape.tipOffset * lift
      grip.current.position.set(x, -.087 + bob, -.305 + .13 * lift)
      grip.current.rotation.set(.16 + 1.09 * lift, vape.yaw * (1 - lift), -.045 * (1 - lift))
    } else if (hot) {
      grip.current.position.set(-.012 * (1 - lift), -.088 + bob + .042 * lift, -.39 + .211 * lift)
    } else {
      grip.current.position.set(.035 * (1 - lift), -.128 + bob + .092 * lift, -.394 + .257 * lift)
      grip.current.rotation.x = pad ? .56 : .04 + .09 * lift
    }
    prop.current.scale.setScalar(size)
    const pinch = vape ? vape.pinch : (1 - size) * .032 - (hot ? .009 * size : 0)
    const height = vape ? prop.current.position.y - .031 : hot ? -.025 * size : 0
    for (const hand of grip.current.children) {
      if (hand !== prop.current) hand.position.set(-Math.sign(hand.scale.x) * pinch, height, 0)
    }
  })

  // Work in camera space, close enough to keep the hands in front of the board.
  return (
    <group ref={view} scale={.54}>
      <group ref={grip}>
        <group ref={prop} name="LocalHeldItem"><Model item={item} motion={motion} /></group>
        {[-1, 1].map(side => vape ? (
          <mesh key={side} geometry={hands.geometry} scale={[side * .75, .86, .39]}>
            <meshMatcapMaterial vertexColors color={item === 'vape' ? '#c39b9c' : '#7d8386'} />
          </mesh>
        ) : hot ? (
          <mesh key={side} geometry={hands.geometry} scale={[side, 1, 1]}>
            <meshMatcapMaterial vertexColors color="#9abcca" />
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

export function FirstPersonItem({ inventory, seated }) {
  const { scaresEnabled, ambientVolume } = useRealism()
  const { item, using, hasVape } = inventory
  return (
    <>
      {hasVape && <LocalExhale hitting={using && isVape(item)} />}
      {hasVape && scaresEnabled && (
        <ItemBoundary>
          <Suspense fallback={null}>
            <MadMonsters volume={ambientVolume / 100} />
          </Suspense>
        </ItemBoundary>
      )}
      {(item === 'sneakers' || (!item && !seated && inventory.sneakersOn)) && (
        <ItemBoundary>
          <Suspense fallback={null}><SneakerView inventory={inventory} grips={grips} /></Suspense>
        </ItemBoundary>
      )}
      {item && item !== 'sneakers' && (
        <ItemBoundary key={item}>
          <Suspense fallback={null}>
            {isVape(item) || assets[item] || item === 'hot-chicken'
              ? <ViewModel item={item} using={using} down={inventory.down} />
              : <EquipmentView inventory={inventory} grips={grips} />}
          </Suspense>
        </ItemBoundary>
      )}
    </>
  )
}
