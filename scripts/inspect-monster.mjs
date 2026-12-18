import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import * as THREE from 'three'

const buf = await readFile(new URL('./source/monster.glb', import.meta.url))
const loader = new GLTFLoader()

const gltf = await new Promise((resolve, reject) => {
  loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', resolve, reject)
})

const box = new THREE.Box3().setFromObject(gltf.scene)
const size = box.getSize(new THREE.Vector3())
const center = box.getCenter(new THREE.Vector3())
console.log('bbox size', size, 'center', center)

const materials = new Map()
let meshCount = 0
let triCount = 0

gltf.scene.traverse((obj) => {
  if (!obj.isMesh) return
  meshCount++
  const geo = obj.geometry
  const tris = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3
  triCount += tris
  const mat = obj.material
  const key = mat.uuid
  if (!materials.has(key)) materials.set(key, { name: mat.name, count: 0, tris: 0, color: mat.color?.getHexString?.() })
  const m = materials.get(key)
  m.count++
  m.tris += tris
})

console.log('mesh count', meshCount, 'tri count', Math.round(triCount))
console.log('material groups:', materials.size)
for (const [uuid, m] of materials) {
  console.log(' -', m.name, '| meshes:', m.count, '| tris:', Math.round(m.tris), '| color:', m.color, '| uuid', uuid.slice(0, 8))
}

console.log('\n--- node hierarchy (first 400 names) ---')
let i = 0
gltf.scene.traverse((obj) => {
  if (i++ > 400) return
  if (obj.isMesh) console.log(`${'  '.repeat(getDepth(obj))}${obj.name || '(unnamed)'} [mesh, mat=${obj.material.name}]`)
  else console.log(`${'  '.repeat(getDepth(obj))}${obj.name || '(unnamed)'} [${obj.type}]`)
})

function getDepth(obj) {
  let d = 0
  let p = obj.parent
  while (p) {
    d++
    p = p.parent
  }
  return d
}
