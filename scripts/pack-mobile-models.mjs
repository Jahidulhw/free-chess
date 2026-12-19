// One-off asset build, run from the repo root. The runtime uses the packed
// files directly. Build tools: @gltf-transform/core and @gltf-transform/functions
// 4.5.1, meshoptimizer 1.3.0 and sharp 0.35.6.
import { mkdir, readdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { simplify, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

await MeshoptSimplifier.ready
const io = new NodeIO()
const root = 'public/realism/models/'
const models = ['monster-v2.glb']
for (const folder of ['players', 'items', 'pieces']) {
  for (const file of await readdir(root + folder)) {
    if (file.endsWith('.glb')) models.push(folder + '/' + file)
  }
}

for (const file of models) {
  const doc = await io.read(root + file)
  // Preserve more vertices around animated joints.
  const ratio = doc.getRoot().listSkins().length ? 0.4 : 0.25
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.012 }))
  for (const texture of doc.getRoot().listTextures()) {
    if (Math.max(...texture.getSize()) <= 1024) continue
    const image = await sharp(texture.getImage()).resize(1024, 1024, { fit: 'inside' }).png().toBuffer()
    texture.setImage(image).setMimeType('image/png')
  }
  const output = root + 'mobile/' + file
  await mkdir(dirname(output), { recursive: true })
  await io.write(output, doc)
}

await sharp('src/realism/radio.jpg').resize(960).jpeg({ quality: 89 }).toFile('src/realism/radio-mobile.jpg')
