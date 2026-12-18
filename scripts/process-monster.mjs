// One-off preprocessing: loads the raw 284-mesh/284-node monster.glb
// (no skeleton, every mesh's geometry already baked in world space, so
// each named part is effectively "frozen" in its original standing pose),
// rebuilds a crude joint hierarchy from the part names + bounding-box
// adjacency, bends that hierarchy into a seated/hunched pose, bakes the
// result, then merges geometry by material into two movable groups
// (head, body) so the live scene only pays for a handful of draw calls.
// Also produces a decimated Low-quality variant via SimplifyModifier.
//
// Run with: node scripts/process-monster.mjs
import { readFile, writeFile } from 'node:fs/promises'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js'

// GLTFExporter's binary path uses the browser FileReader API to turn its
// merged Blob into an ArrayBuffer — polyfill the one method it needs.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf
      this.onloadend?.()
    })
  }
}

const SRC = new URL('./source/monster.glb', import.meta.url)
const OUT_HIGH = new URL('../public/realism/models/monster-optimized.glb', import.meta.url)
const OUT_LOW = new URL('../public/realism/models/monster-optimized-low.glb', import.meta.url)

const buf = await readFile(SRC)
const loader = new GLTFLoader()
const gltf = await new Promise((resolve, reject) => {
  loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', resolve, reject)
})

const byName = new Map()
gltf.scene.traverse((o) => {
  if (o.isMesh) byName.set(o.name, o)
})
function mesh(name) {
  const m = byName.get(name)
  if (!m) throw new Error(`missing mesh: ${name}`)
  return m
}
function has(name) {
  return byName.has(name)
}

// The source asset's Head_skull mesh is off-centre relative to every other
// head part: its bbox spans local x [0.02, 0.70] (centred ~0.36), while
// Brow/Nose/Eyeball/Cheek/Jaw are all properly centred about x=0. Visually
// this means the skull "shell" doesn't line up with the face features it's
// supposed to house — the left side of the face sits where the skull has
// no geometry at all, so from most angles/distances the small, fragmented
// face parts are invisible next to the one big, blank skull dome, and the
// head reads as a featureless sphere. Recentre just this mesh's geometry
// in x (not y/z, which already line up) so its own bbox is centred on the
// same x=0 the face parts use — an approximation (we don't know the
// "correct" offset), but far closer than leaving it as-is.
{
  const skull = mesh('Head_skull')
  skull.geometry.computeBoundingBox()
  const b = skull.geometry.boundingBox
  const dx = -(b.min.x + b.max.x) / 2
  skull.geometry.translate(dx, 0, 0)
  console.log('recentred Head_skull by dx =', dx.toFixed(4))
}

// --- Build a pivot hierarchy on top of the flat, pre-baked mesh list ---
// Every mesh currently sits directly under `world` with an identity local
// transform (its geometry already encodes its world-space position). To
// pose rigid groups of meshes together we create our own Object3D pivots
// at estimated joint locations and `attach()` the relevant meshes/pivots
// under them — attach() preserves each child's world transform while
// recomputing its local matrix relative to the new parent, so nothing
// jumps when we reparent.
const root = new THREE.Group()
root.name = 'monster-root'

function pivotAt(x, y, z, name) {
  const g = new THREE.Group()
  g.name = name
  g.position.set(x, y, z)
  root.add(g) // placed directly, in root's (still-identity) frame = world coords
  return g
}

// Reparent while preserving world transform — required any time we move a
// pivot or a baked mesh (whose own local transform is identity, world
// position baked straight into its geometry) into a new parent that isn't
// at the origin, or the child would jump to sit at the new parent's
// position instead of staying where its geometry actually is.
function attachAll(parent, ...objects) {
  for (const o of objects) parent.attach(o)
  return parent
}

// Joint estimates (world Y) read off the raw mesh bounding boxes — see
// scripts/inspect-monster.mjs. Left (-1) / right (1) share the same Y and
// mirror in X.
const Y = {
  hip: 0.84,
  knee: 0.62,
  ankle: 0.23,
  abdomen: 0.72, // pelvis/abdomen boundary — the main "hunch" hinge
  chest: 1.1, // abdomen/ribcage boundary — a second, smaller hunch hinge
  neckBase: 1.53,
  shoulder: 1.6,
  elbow: 1.31,
  wrist: 0.97,
}

function centerXZ(...names) {
  const box = new THREE.Box3()
  for (const n of names) {
    const geo = mesh(n).geometry
    geo.computeBoundingBox()
    box.union(geo.boundingBox)
  }
  const c = box.getCenter(new THREE.Vector3())
  return [c.x, c.z]
}

// Pelvis is our fixed reference — it stays at the scene origin and
// everything else is built as pivots relative to it, then the whole
// root is recentred/rescaled at the end.
const pelvis = mesh('Pelvis')

// Spine chain: abdomen hinge -> chest hinge -> neck -> head.
const [aX, aZ] = centerXZ('Abdomen')
const abdomenPivot = pivotAt(aX, Y.abdomen, aZ, 'abdomenPivot')
const [cX, cZ] = centerXZ('Ribcage', 'Shoulder_mass')
const chestPivot = pivotAt(cX, Y.chest, cZ, 'chestPivot')
const [nX, nZ] = centerXZ('Neck')
const neckPivot = pivotAt(nX, Y.neckBase, nZ, 'neckPivot')
const [hX, hZ] = centerXZ('Head_skull')
const headPivot = pivotAt(hX, Y.neckBase + 0.1, hZ, 'headPivot')

abdomenPivot.attach(mesh('Abdomen'))
if (has('Abdominal_crease_-1_seg0')) attachChain(abdomenPivot, 'Abdominal_crease_-1')
if (has('Abdominal_crease_1_seg0')) attachChain(abdomenPivot, 'Abdominal_crease_1')
attachAll(chestPivot, mesh('Ribcage'), mesh('Shoulder_mass'))
attachAll(neckPivot, mesh('Neck'), mesh('Neck_fold'))
const HEAD_PARTS_PREFIXES = [
  'Head_skull',
  'Jaw',
  'Brow_-1',
  'Brow_1',
  'Cheek_-1',
  'Cheek_1',
  'Eyeball_-1',
  'Eyeball_1',
  'Iris_-1',
  'Iris_1',
  'Pupil_-1',
  'Pupil_1',
  'Eye_glint_-1',
  'Eye_glint_1',
  'Nose_bridge',
  'Nose_tip',
  'Nostril_-1',
  'Nostril_1',
  'Mouth_open_cavity',
]
for (const n of HEAD_PARTS_PREFIXES) headPivot.attach(mesh(n))
attachChain(headPivot, 'Lid_-1_True')
attachChain(headPivot, 'Lid_-1_False')
attachChain(headPivot, 'Lid_1_True')
attachChain(headPivot, 'Lid_1_False')
attachChain(headPivot, 'Upper_lip')
attachChain(headPivot, 'Lower_lip')
for (let i = 0; i <= 2; i++) attachChain(headPivot, `Forehead_wrinkle_${i}`)
attachChain(headPivot, 'Nasolabial_fold_-1')
attachChain(headPivot, 'Nasolabial_fold_1')
for (let i = 0; i <= 10; i++) {
  if (has(`top_tooth_${i}`)) headPivot.attach(mesh(`top_tooth_${i}`))
  if (has(`bottom_tooth_${i}`)) headPivot.attach(mesh(`bottom_tooth_${i}`))
}

function attachChain(parent, prefix) {
  let i = 0
  while (true) {
    const segName = `${prefix}_seg${i}`
    const jointName = `${prefix}_joint${i}`
    let found = false
    if (has(segName)) {
      parent.attach(mesh(segName))
      found = true
    }
    if (has(jointName)) {
      parent.attach(mesh(jointName))
      found = true
    }
    if (!found) break
    i++
  }
  if (has(`${prefix}_end`)) parent.attach(mesh(`${prefix}_end`))
}

// Arms, mirrored left/right.
for (const side of [-1, 1]) {
  const [, sZ] = centerXZ(`Shoulder_mass`)
  const shoulderPivot = pivotAt(side * 0.42, Y.shoulder, sZ + 0.18, `shoulderPivot_${side}`)
  attachAll(chestPivot, shoulderPivot)
  attachAll(shoulderPivot, mesh(`Shoulder_${side}`))

  const [uX, uZ] = centerXZ(`Upper_arm_${side}`)
  const upperArmPivot = pivotAt(uX, Y.shoulder, uZ, `upperArmPivot_${side}`)
  attachAll(shoulderPivot, upperArmPivot)
  attachAll(upperArmPivot, mesh(`Upper_arm_${side}`))
  attachChain(upperArmPivot, `Arm_vein_${side}`)

  const [eX, eZ] = centerXZ(`Forearm_${side}`)
  const elbowPivot = pivotAt(eX, Y.elbow, eZ, `elbowPivot_${side}`)
  attachAll(upperArmPivot, elbowPivot)
  attachAll(elbowPivot, mesh(`Elbow_${side}`), mesh(`Forearm_${side}`))

  const [wX, wZ] = centerXZ(`Hand_${side}`)
  const wristPivot = pivotAt(wX, Y.wrist, wZ, `wristPivot_${side}`)
  attachAll(elbowPivot, wristPivot)
  attachAll(wristPivot, mesh(`Hand_${side}`))
  for (let f = 0; f <= 3; f++) {
    attachAll(wristPivot, mesh(`Finger_${side}_${f}_a`), mesh(`Finger_${side}_${f}_b`))
  }
  attachAll(wristPivot, mesh(`Thumb_${side}_a`), mesh(`Thumb_${side}_b`))
}

// Legs, mirrored left/right.
for (const side of [-1, 1]) {
  const [tX, tZ] = centerXZ(`Thigh_${side}`)
  const hipPivot = pivotAt(tX, Y.hip, tZ, `hipPivot_${side}`)
  attachAll(hipPivot, mesh(`Hip_${side}`), mesh(`Thigh_${side}`))

  const [shX, shZ] = centerXZ(`Shin_${side}`)
  const kneePivot = pivotAt(shX, Y.knee, shZ, `kneePivot_${side}`)
  attachAll(hipPivot, kneePivot)
  attachAll(kneePivot, mesh(`Knee_${side}`), mesh(`Shin_${side}`))

  const [fX, fZ] = centerXZ(`Foot_${side}`)
  const anklePivot = pivotAt(fX, Y.ankle, fZ, `anklePivot_${side}`)
  attachAll(kneePivot, anklePivot)
  attachAll(anklePivot, mesh(`Foot_${side}`), mesh(`Toe_${side}_0`), mesh(`Toe_${side}_1`), mesh(`Toe_${side}_2`))
}

attachAll(root, pelvis)
attachAll(abdomenPivot, chestPivot)
attachAll(chestPivot, neckPivot)
attachAll(neckPivot, headPivot)

// --- Bend everything into a seated, hunched, table-reaching pose ---
// Rotation sign convention verified empirically (see scripts/pose-check
// output during development): positive X rotation tips the top of a
// pivot's children toward +Z (forward, toward the table).
const DEG = Math.PI / 180
abdomenPivot.rotation.x = 26 * DEG // hunch forward at the waist
chestPivot.rotation.x = 16 * DEG // hunch more through the upper back
neckPivot.rotation.x = 10 * DEG // head leans forward with the hunch
neckPivot.rotation.z = 0 // no lateral tilt here — that's on the head pivot
// The spine chain above (abdomen+chest+neck) already tips forward by
// ~52° combined — left alone, the head would be pitched ~58° total,
// aiming the face almost straight down at the board from every angle,
// which would also defeat the runtime head-tracking (BotAvatar.jsx only
// yaws the head to follow the player; it can't fix a pitch this steep).
// Counter-rotate here so the face ends up tipped forward/down only
// moderately — still reads as "hunched, looking down at the board,"
// but actually visible and trackable from a seated/standing player view.
headPivot.rotation.x = -24 * DEG
headPivot.rotation.z = 16 * DEG // "head tilted to one side" — base resting tilt

// Limb segments hang DOWN from their pivot in the raw standing pose (the
// opposite of the spine's up-pointing segments above), so swinging them
// forward takes the opposite-sign rotation from the spine chain.
for (const side of [-1, 1]) {
  root.getObjectByName(`hipPivot_${side}`).rotation.x = -92 * DEG // thighs forward, under the table
  root.getObjectByName(`kneePivot_${side}`).rotation.x = 98 * DEG // shins back down toward the floor
  root.getObjectByName(`anklePivot_${side}`).rotation.x = -8 * DEG // feet roughly flat

  const shoulderPivot = root.getObjectByName(`shoulderPivot_${side}`)
  shoulderPivot.rotation.x = -90 * DEG // upper arm swings forward, nearly reaching for the table
  shoulderPivot.rotation.z = side * -6 * DEG
  root.getObjectByName(`upperArmPivot_${side}`).rotation.x = 2 * DEG
  root.getObjectByName(`elbowPivot_${side}`).rotation.x = 8 * DEG // only a slight bend — arm stays close to extended
  root.getObjectByName(`wristPivot_${side}`).rotation.x = 2 * DEG // hand roughly flat, resting near the board
}

root.updateMatrixWorld(true)

// --- Bake world transforms into geometry, split into head vs. body ---
const HEAD_NAMES = new Set()
headPivot.traverse((o) => {
  if (o.isMesh) HEAD_NAMES.add(o.name)
})

function bakeAndGroup(predicateIsHead) {
  const byMaterial = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    const isHead = HEAD_NAMES.has(o.name)
    if (isHead !== predicateIsHead) return
    const geo = o.geometry.clone()
    // The source asset ships with no normal attribute on any of its 284
    // meshes at all — compute them here, before applyMatrix4, so the
    // normal gets carried through the same world-space bake (and rotated
    // correctly by applyMatrix4's normal matrix) as the position data.
    if (!geo.attributes.normal) geo.computeVertexNormals()
    geo.applyMatrix4(o.matrixWorld)
    // Strip attributes GLTFLoader may add that mergeGeometries won't need
    // uniformly (uv2, etc.) — keep position/normal/uv only.
    for (const key of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv'].includes(key)) geo.deleteAttribute(key)
    }
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2))
    }
    const matName = o.material.name || 'base_skin'
    if (!byMaterial.has(matName)) byMaterial.set(matName, { geometries: [], material: o.material, color: o.material.color?.getHex() })
    byMaterial.get(matName).geometries.push(geo)
  })
  return byMaterial
}

const bodyGroups = bakeAndGroup(false)
const headGroups = bakeAndGroup(true)

console.log('body materials:', [...bodyGroups.keys()])
console.log('head materials:', [...headGroups.keys()])

// --- Figure out scale + recentre so BotAvatar.jsx can drop this straight
// into BOT_POSITION the same way the old primitive bot did. ---
const headWorldPos = new THREE.Vector3()
headPivot.getWorldPosition(headWorldPos)
// Recentre on the pelvis, not the head: the pelvis is the seat reference
// (and its bbox is confirmed symmetric about x=0, z=0 in the source
// asset), whereas Head_skull's own bbox turned out to be lopsided
// (centred around x≈0.36, not 0) — recentring on it would offset the
// whole figure sideways by that same lopsidedness.
const seatBox = new THREE.Box3().setFromObject(pelvis)
const seatY = seatBox.min.y
const seatCenter = seatBox.getCenter(new THREE.Vector3())

const DESIRED_HEAD_Y = 1.3 // roughly matches the old primitive bot's seated head height
const DESIRED_SEAT_Y = 0.46 // roughly matches CHAIR_SEAT_HEIGHT
// Scale is calibrated off the *un-posed* neck/head joint height (Y.neckBase),
// not the post-hunch headWorldPos.y — otherwise tweaking the hunch angle
// would also rescale the whole figure, since more hunch pulls the head
// pivot down and would otherwise inflate the compensating scale.
const scale = (DESIRED_HEAD_Y - DESIRED_SEAT_Y) / (Y.neckBase + 0.1 - seatY)

console.log('raw head Y (posed)', headWorldPos.y, 'raw seat Y', seatY, '-> scale', scale)

// Final-space check: where do the hands/head actually land once exported,
// in the same local frame BotAvatar.jsx will receive (X/Z centred under
// the head, Y zeroed at the seat + DESIRED_SEAT_Y)?
function toFinalSpace(worldPos) {
  return new THREE.Vector3(
    (worldPos.x - seatCenter.x) * scale,
    (worldPos.y - seatY) * scale + DESIRED_SEAT_Y,
    (worldPos.z - seatCenter.z) * scale,
  )
}
for (const side of [-1, 1]) {
  const p = new THREE.Vector3()
  root.getObjectByName(`wristPivot_${side}`).getWorldPosition(p)
  const f = toFinalSpace(p)
  console.log(`final wrist_${side}`, f.x.toFixed(2), f.y.toFixed(2), f.z.toFixed(2))
}
{
  const f = toFinalSpace(headWorldPos)
  console.log('final head', f.x.toFixed(2), f.y.toFixed(2), f.z.toFixed(2))
}

// Simplification runs per original part, BEFORE merging — each named part
// (an eyelid tube segment, a single finger bone, ...) is its own small
// coherent shape; feeding SimplifyModifier the post-merge soup of 127
// unrelated "Deep creases" islands glued into one buffer made its
// edge-collapse heuristic collapse almost everything to nothing.
const simplifier = new SimplifyModifier()
// SimplifyModifier's `count` argument is a number of VERTICES to remove
// (each edge-collapse removes one vertex and, for a closed manifold
// patch, roughly two triangles) — not a triangle count. Driving it with a
// triangle-sized count way overshoots the vertex budget and collapses the
// mesh to nothing once count approaches the total vertex count.
async function simplifyGeometry(geo, keepRatio) {
  const vertexCount = geo.attributes.position.count
  const targetVertices = Math.max(4, Math.round(vertexCount * keepRatio))
  // Leave a safety margin — SimplifyModifier degenerates when asked to
  // remove nearly all of a mesh's vertices in one pass.
  const removeCount = Math.min(Math.floor(vertexCount * 0.92), Math.max(0, vertexCount - targetVertices))
  if (removeCount <= 0 || vertexCount < 12) return geo
  try {
    const simplified = await simplifier.modify(geo, removeCount)
    if (!simplified.attributes.position || simplified.attributes.position.count < 3) return geo
    return simplified
  } catch (err) {
    console.warn('simplify failed, verts', vertexCount, 'remove', removeCount, '->', err.message)
    return geo
  }
}

function totalTriangles(groupsMap) {
  let t = 0
  for (const { geometries } of groupsMap.values()) {
    for (const g of geometries) t += (g.index ? g.index.count : g.attributes.position.count) / 3
  }
  return t
}
const rawTotal = totalTriangles(bodyGroups) + totalTriangles(headGroups)
const TARGET_LOW_TOTAL = 40000
const keepRatio = Math.min(1, TARGET_LOW_TOTAL / rawTotal)
console.log('raw total tris', Math.round(rawTotal), '-> keep ratio', keepRatio.toFixed(3))

async function buildExportScene(byMaterial, label, { simplify = false } = {}) {
  const group = new THREE.Group()
  group.name = label
  for (const [name, { geometries, color }] of byMaterial) {
    let geosToMerge = geometries
    if (simplify) {
      geosToMerge = []
      for (const g of geometries) geosToMerge.push(await simplifyGeometry(g, keepRatio))
    }
    const merged = mergeGeometries(geosToMerge, false)
    // Recompute once more across the merged, possibly-simplified result —
    // belt and suspenders against any seams between originally-separate
    // parts, and against SimplifyModifier output.
    merged.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({
      name,
      color: color ?? 0xcdbfae,
      roughness: name.toLowerCase().includes('eyeball') || name.toLowerCase().includes('tooth') || name.toLowerCase().includes('teeth')
        ? 0.2
        : 0.9,
      metalness: 0,
    })
    const m = new THREE.Mesh(merged, mat)
    m.name = name.replace(/\s+/g, '_')
    group.add(m)
  }
  // Recentre: shift so the pelvis/seat sits at local (0, 0, 0), then apply
  // the seat-height offset + scale.
  group.position.set(-seatCenter.x, -seatY, -seatCenter.z)
  const wrapper = new THREE.Group()
  wrapper.name = `${label}_wrapper`
  wrapper.add(group)
  wrapper.scale.setScalar(scale)
  wrapper.position.y = DESIRED_SEAT_Y
  return wrapper
}

async function exportGLB(object, url) {
  const exporter = new GLTFExporter()
  const arrayBuffer = await new Promise((resolve, reject) => {
    exporter.parse(object, resolve, reject, { binary: true })
  })
  await writeFile(url, Buffer.from(arrayBuffer))
  console.log('wrote', url.pathname, (arrayBuffer.byteLength / 1024).toFixed(0) + ' KB')
}

// High/medium: full detail, just posed + merged.
const bodyScene = await buildExportScene(bodyGroups, 'monster_body')
const headScene = await buildExportScene(headGroups, 'monster_head')
const highExport = new THREE.Group()
highExport.add(bodyScene, headScene)
await exportGLB(highExport, OUT_HIGH)

// Low: each part simplified toward a combined ~40k triangles, then merged.
const bodySceneLow = await buildExportScene(bodyGroups, 'monster_body', { simplify: true })
const headSceneLow = await buildExportScene(headGroups, 'monster_head', { simplify: true })
const lowExport = new THREE.Group()
lowExport.add(bodySceneLow, headSceneLow)
await exportGLB(lowExport, OUT_LOW)

console.log('done')
