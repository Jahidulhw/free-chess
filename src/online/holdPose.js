import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { itemDurationMs } from './useInventory'
import { isVape, vapes } from './vapes'

// Start on the first use packet on each client. No clocks need to agree.
export function createItemMotion() {
  let start = null
  let previous
  return {
    lift: 0, size: 1, progress: 0,
    update(using, item, dt = 0) {
      if (item !== previous) {
        previous = item
        start = null
        this.lift = 0
        this.size = 1
      }
      if (item === 'mirror') {
        this.lift = MathUtils.damp(this.lift, using ? 1 : 0, 10, dt)
        return
      }
      const now = performance.now()
      start = using ? start ?? now : null
      const t = using ? Math.min(1, (now - start) / itemDurationMs(item)) : 0
      this.progress = t
      const step = (a, b) => MathUtils.smootherstep(t, a, b)
      if (item === 'weights') {
        this.lift = Math.sin(t * 2 * Math.PI) ** 2
        return
      }
      if (item === 'sneakers') {
        this.lift = step(0, .34) - step(.72, 1)
        return
      }
      if (item === 'spray' || item === 'cologne') {
        this.lift = step(0, .29) - step(.74, 1)
        return
      }
      if (isVape(item)) {
        // Up to the lips, hold for the pull, then down while breathing out
        this.lift = step(0, .25) - step(.55, .85)
        this.size = 1
        return
      }
      this.lift = step(0, .26) - .66 * step(.33, .53) + .66 * step(.53, .75) - step(.86, 1)
      // Two chomps, then it grows back whole on the way down: it never runs out
      this.size = 1 - .32 * step(.26, .36) - .36 * step(.76, .86) + .68 * step(.88, 1)
    },
  }
}

// Place the wrists against the prop while keeping the animated shoulders,
// torso and legs. Solve the elbow on a circle around the shoulder-to-wrist line.
function makeArm(avatar, side) {
  const prefix = side > 0 ? 'Left' : 'Right'
  const upper = avatar.getObjectByName(prefix + 'UpperArm')
  const lower = avatar.getObjectByName(prefix + 'LowerArm')
  const hand = avatar.getObjectByName(prefix + 'Hand')
  const a = lower.position.length()
  const b = hand.position.length()
  const axis = new Vector3(), elbow = new Vector3(), wrist = new Vector3()
  const shoulder = new Vector3(), rest = new Vector3(), dir = new Vector3()
  const rotation = new Quaternion(), target = new Quaternion(), angles = new Euler()
  const bones = [upper, lower, hand]
  const base = bones.map(() => new Quaternion())

  function aim(bone, child, from, to, rootRotation, weight) {
    bone.parent.getWorldQuaternion(rotation).invert().multiply(rootRotation)
    dir.subVectors(to, from).normalize().applyQuaternion(rotation)
    target.setFromUnitVectors(rest.copy(child.position).normalize(), dir)
    bone.quaternion.slerp(target, weight)
  }

  return {
    // The animation mixer skips unchanged tracks. Undo the last overlay first.
    restore() { bones.forEach((bone, i) => bone.quaternion.copy(base[i])) },
    apply(center, item, size, rootRotation, weight) {
      bones.forEach((bone, i) => base[i].copy(bone.quaternion))
      const oneHand = item === 'spray' || item === 'cologne' || item === 'mirror'
      if (oneHand && side > 0) return
      avatar.worldToLocal(upper.getWorldPosition(shoulder))
      if (oneHand) wrist.set(-.042, -.042, -.058)
      else if (item === 'sneakers') wrist.set(side * .143, -.04, -.112)
      else if (item === 'weights') wrist.set(side * WEIGHT_SPACING, -.04, -.06)
      else if (item === 'controller') wrist.set(side * .107, -.026, -.081)
      else wrist.set(side * (.048 + size * .059), -.032, -.095)
      wrist.add(center)
      axis.subVectors(wrist, shoulder)
      const distance = MathUtils.clamp(axis.length(), .02, a + b - .001)
      axis.normalize()
      const along = (a * a - b * b + distance * distance) / (2 * distance)
      elbow.set(side * .46, -1, -.45)
      elbow.addScaledVector(axis, -elbow.dot(axis)).setLength(Math.sqrt(Math.max(0, a * a - along * along)))
      elbow.addScaledVector(axis, along).add(shoulder)
      aim(upper, lower, shoulder, elbow, rootRotation, weight)
      aim(lower, hand, elbow, wrist, rootRotation, weight)
      lower.getWorldQuaternion(rotation).invert().multiply(rootRotation)
      target.setFromEuler(angles.set(-1.78, -side * .42, 0, 'YXZ')).premultiply(rotation)
      hand.quaternion.slerp(target, weight)
    },
  }
}

export const WEIGHT_SPACING = .215

export function createHoldPose(avatar) {
  const arms = [makeArm(avatar, 1), makeArm(avatar, -1)]
  const chest = avatar.getObjectByName('Chest')
  const center = new Vector3(), mouth = new Vector3()
  const motion = createItemMotion()
  let weight = 0
  let item
  return {
    motion,
    beforeMix(pose, dt) {
      if (weight) arms.forEach(arm => arm.restore())
      if (pose?.item) item = pose.item
      const holding = pose?.item && !(item === 'sneakers' && pose.sneakersOn && !pose.using)
      weight = MathUtils.clamp(weight + (holding ? 1 : -1) * dt * 6, 0, 1)
      motion.update(pose?.using, pose?.item, dt)
      return item === 'weights' ? 0 : motion.lift
    },
    apply(prop, head, rootRotation) {
      if (!weight) return
      const { lift, size } = motion
      const pad = item === 'controller'
      const vape = vapes[item]
      let tilt = pad ? .58 : vape ? -.09 + 1.25 * lift : -.09
      let turn = Math.PI
      avatar.worldToLocal(chest.getWorldPosition(center))
      center.y -= pad ? .067 : .015
      center.z += .326
      if (item === 'weights') {
        center.y += -.14 + .365 * lift
        center.z += -.06 + Math.sin(lift * Math.PI) * .125 - .055 * lift
        tilt = .7 - 1.1 * lift
      } else if (item === 'sneakers') {
        center.y -= .08 + .28 * lift
        center.z += .066 - .11 * lift
        turn = 0
        tilt = .16 + .34 * lift
      } else if (item === 'spray' || item === 'cologne' || item === 'mirror') {
        const mirror = item === 'mirror'
        center.x -= .185
        center.y -= .05
        const height = item === 'cologne' ? -.18 : mirror ? -.065 : -.085
        mouth.set(mirror ? -.025 : -.115, height, mirror ? .35 : .29)
        avatar.worldToLocal(head.localToWorld(mouth))
        center.lerp(mouth, lift)
        turn -= mirror ? .42 * (1 - lift) : .43
        tilt = mirror ? -.32 * (1 - lift) : -.18
      } else if (lift) {
        mouth.set(vape ? -vape.tipOffset : 0, vape ? -.005 : .023, vape ? .1 : .108 + .055 * size)
        avatar.worldToLocal(head.localToWorld(mouth))
        center.lerp(mouth, lift)
      }
      if (prop) {
        prop.position.copy(center)
        prop.rotation.set(tilt, turn, 0, 'YXZ')
        prop.scale.setScalar(size * weight)
      }
      // A vape is small: both hands close together around it
      arms.forEach(arm => arm.apply(center, item, vape ? -.4 : size, rootRotation, weight))
    },
  }
}
