import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { itemDurationMs } from './useInventory'
import { TIP_OFFSET } from './VapeModel'

// Two bites (or one vape hit), timed from the first eating packet on each client.
// No clocks need to agree.
export function createBite() {
  let start = null
  return {
    lift: 0, size: 1,
    update(eating, item) {
      const now = performance.now()
      start = eating ? start ?? now : null
      const t = eating ? (now - start) / itemDurationMs(item) : 0
      const step = (a, b) => MathUtils.smootherstep(t, a, b)
      if (item === 'vape') {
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

// Place Rohan's wrists against the prop while keeping the animated shoulders,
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
    apply(center, pad, size, rootRotation, weight) {
      bones.forEach((bone, i) => base[i].copy(bone.quaternion))
      avatar.worldToLocal(upper.getWorldPosition(shoulder))
      wrist.set(side * (pad ? .107 : .048 + size * .059), pad ? -.026 : -.032, pad ? -.081 : -.095).add(center)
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

export function createHoldPose(avatar) {
  const arms = [makeArm(avatar, 1), makeArm(avatar, -1)]
  const chest = avatar.getObjectByName('Chest')
  const center = new Vector3(), mouth = new Vector3()
  const bite = createBite()
  let weight = 0
  let pad = false
  let vape = false
  return {
    beforeMix(pose, dt) {
      if (weight) arms.forEach(arm => arm.restore())
      if (pose?.item) { pad = pose.item === 'controller'; vape = pose.item === 'vape' }
      weight = MathUtils.clamp(weight + (pose?.item ? 1 : -1) * dt * 6, 0, 1)
      bite.update(pose?.eating, pose?.item)
      return bite.lift
    },
    apply(prop, head, rootRotation) {
      if (!weight) return
      avatar.worldToLocal(chest.getWorldPosition(center))
      center.y -= pad ? .067 : .015
      center.z += .326
      if (bite.lift) {
        mouth.set(vape ? -TIP_OFFSET : 0, vape ? -.005 : .023, vape ? .1 : .108 + .055 * bite.size)
        avatar.worldToLocal(head.localToWorld(mouth))
        center.lerp(mouth, bite.lift)
      }
      if (prop) {
        prop.position.copy(center)
        prop.rotation.set(pad ? .58 : vape ? -.09 + 1.25 * bite.lift : -.09, Math.PI, 0, 'YXZ')
        prop.scale.setScalar(bite.size * weight)
      }
      // A vape is small: both hands close together around it
      arms.forEach(arm => arm.apply(center, pad, vape ? -.4 : bite.size, rootRotation, weight))
    },
  }
}
