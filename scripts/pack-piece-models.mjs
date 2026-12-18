// One-off packing of the chess piece models (king/queen/rook/bishop/knight/
// pawn .glb) for the realism 3D board.
//
// Each input file embedded the same two 512x512 wood textures (~540 KB per
// file, ~4.7 MB for the set). This writes:
//   public/realism/models/pieces/<piece>.glb   geometry only, indexed
//   public/realism/models/pieces/light-wood.png
//   public/realism/models/pieces/dark-wood.png
// Both steps are lossless: the textures are copied byte for byte, and
// indexing only merges vertices whose position, normal and UV are exactly
// equal. src/realism/Piece3D.jsx loads the textures once and builds the
// light/dark materials itself (roughness 0.32, metalness 0, as in the
// source materials).
//
// Usage: node scripts/pack-piece-models.mjs <input-dir> [output-dir]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const PIECES = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']
const inDir = resolve(process.argv[2] ?? 'public/realism/models/pieces')
const outDir = resolve(process.argv[3] ?? 'public/realism/models/pieces')

function readGlb(path) {
  const buf = readFileSync(path)
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not a GLB`)
  const jsonLen = buf.readUInt32LE(12)
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const binStart = 20 + jsonLen
  const binLen = buf.readUInt32LE(binStart)
  return { json, bin: buf.subarray(binStart + 8, binStart + 8 + binLen) }
}

function viewBytes(glb, viewIndex) {
  const v = glb.json.bufferViews[viewIndex]
  const start = v.byteOffset ?? 0
  return glb.bin.subarray(start, start + v.byteLength)
}

function readFloats(glb, accessorIndex, components) {
  const a = glb.json.accessors[accessorIndex]
  if (a.componentType !== 5126) throw new Error('expected float attributes')
  const v = glb.json.bufferViews[a.bufferView]
  if (v.byteStride && v.byteStride !== components * 4) throw new Error('interleaved attributes not supported')
  const bytes = viewBytes(glb, a.bufferView).subarray(a.byteOffset ?? 0)
  const out = new Float32Array(a.count * components)
  for (let i = 0; i < out.length; i++) out[i] = bytes.readFloatLE(i * 4)
  return out
}

const pad4 = (n) => (n + 3) & ~3

function writeGlb(path, json, chunks) {
  // Lay out the binary chunk with every view 4-byte aligned.
  let offset = 0
  const parts = []
  json.bufferViews = chunks.map(({ data, target }) => {
    const view = { buffer: 0, byteOffset: offset, byteLength: data.byteLength }
    if (target) view.target = target
    parts.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength))
    const padded = pad4(data.byteLength)
    if (padded > data.byteLength) parts.push(Buffer.alloc(padded - data.byteLength))
    offset += padded
    return view
  })
  json.buffers = [{ byteLength: offset }]
  const bin = Buffer.concat(parts)
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8')
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(pad4(jsonBuf.length) - jsonBuf.length, 0x20)])
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8)
  const chunkHeader = (len, type) => {
    const h = Buffer.alloc(8)
    h.writeUInt32LE(len, 0)
    h.writeUInt32LE(type, 4)
    return h
  }
  writeFileSync(
    path,
    Buffer.concat([header, chunkHeader(jsonBuf.length, 0x4e4f534a), jsonBuf, chunkHeader(bin.length, 0x004e4942), bin]),
  )
}

mkdirSync(outDir, { recursive: true })
// Read everything first: input and output may be the same folder.
const inputs = PIECES.map((name) => ({ name, glb: readGlb(join(inDir, `${name}.glb`)) }))

// The two textures, checked to be identical in every file.
const textureNames = { 'light-wood': null, 'dark-wood': null }
for (const { name, glb } of inputs) {
  for (const mat of glb.json.materials) {
    const tex = glb.json.textures[mat.pbrMetallicRoughness.baseColorTexture.index]
    const bytes = viewBytes(glb, glb.json.images[tex.source].bufferView)
    if (!(mat.name in textureNames)) throw new Error(`${name}: unexpected material ${mat.name}`)
    if (textureNames[mat.name] && !textureNames[mat.name].equals(bytes)) {
      throw new Error(`${name}: ${mat.name} texture differs from the other files`)
    }
    textureNames[mat.name] = Buffer.from(bytes)
  }
}
for (const [texName, bytes] of Object.entries(textureNames)) {
  writeFileSync(join(outDir, `${texName}.png`), bytes)
  console.log(`${texName}.png  ${bytes.length} bytes`)
}

for (const { name, glb } of inputs) {
  const prims = glb.json.meshes.flatMap((m) => m.primitives)
  if (prims.length !== 1) throw new Error(`${name}: expected one primitive`)
  const prim = prims[0]
  const pos = readFloats(glb, prim.attributes.POSITION, 3)
  const nrm = readFloats(glb, prim.attributes.NORMAL, 3)
  const uv = readFloats(glb, prim.attributes.TEXCOORD_0, 2)
  const count = pos.length / 3
  if (prim.indices != null) throw new Error(`${name}: already indexed`)

  // Merge exactly equal vertices.
  const keyOf = (i) =>
    [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]].join(',')
  const map = new Map()
  const remap = new Uint32Array(count)
  const keep = []
  for (let i = 0; i < count; i++) {
    const k = keyOf(i)
    let idx = map.get(k)
    if (idx === undefined) {
      idx = keep.length
      map.set(k, idx)
      keep.push(i)
    }
    remap[i] = idx
  }
  const n = keep.length
  const outPos = new Float32Array(n * 3)
  const outNrm = new Float32Array(n * 3)
  const outUv = new Float32Array(n * 2)
  keep.forEach((src, dst) => {
    outPos.set(pos.subarray(src * 3, src * 3 + 3), dst * 3)
    outNrm.set(nrm.subarray(src * 3, src * 3 + 3), dst * 3)
    outUv.set(uv.subarray(src * 2, src * 2 + 2), dst * 2)
  })
  const indices = n < 65536 ? Uint16Array.from(remap) : remap
  const min = [0, 1, 2].map((c) => Math.min(...Array.from({ length: n }, (_, i) => outPos[i * 3 + c])))
  const max = [0, 1, 2].map((c) => Math.max(...Array.from({ length: n }, (_, i) => outPos[i * 3 + c])))

  const json = {
    asset: { version: '2.0', generator: 'free-chess scripts/pack-piece-models.mjs' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [
      {
        name,
        primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }],
      },
    ],
    // Textures live next to the file and are applied in Piece3D.jsx.
    materials: [{ name: 'wood', pbrMetallicRoughness: { roughnessFactor: 0.32, metallicFactor: 0 } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: n, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: n, type: 'VEC2' },
      { bufferView: 3, componentType: indices instanceof Uint16Array ? 5123 : 5125, count: indices.length, type: 'SCALAR' },
    ],
  }
  writeGlb(join(outDir, `${name}.glb`), json, [
    { data: outPos, target: 34962 },
    { data: outNrm, target: 34962 },
    { data: outUv, target: 34962 },
    { data: indices, target: 34963 },
  ])
  console.log(`${name}.glb  ${count} -> ${n} vertices, ${indices.length / 3} triangles`)
}
