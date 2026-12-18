import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

// Procedurally generated PBR-ish textures (canvas noise), so Realism Mode
// ships with zero external image/model assets to source or license-check.
function mulberry32(seed) {
  let a = seed
  return function random() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(size) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  return canvas
}

function speckle(ctx, size, rand, { base, variance, count, alpha, minR, maxR }) {
  for (let i = 0; i < count; i += 1) {
    const x = rand() * size
    const y = rand() * size
    const r = minR + rand() * (maxR - minR)
    const shade = base + (rand() - 0.5) * variance
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, ${alpha})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function makeTexture(canvas, repeat = 4) {
  const tex = new CanvasTexture(canvas)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.colorSpace = SRGBColorSpace
  return tex
}

export function concreteTexture(size = 512, seed = 1) {
  const rand = mulberry32(seed)
  const canvas = makeCanvas(size)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#6b6b68'
  ctx.fillRect(0, 0, size, size)
  speckle(ctx, size, rand, { base: 90, variance: 40, count: 2200, alpha: 0.15, minR: 0.5, maxR: 2.5 })
  speckle(ctx, size, rand, { base: 40, variance: 30, count: 600, alpha: 0.25, minR: 1, maxR: 4 })
  // Water-stain streaks
  for (let i = 0; i < 6; i += 1) {
    const x = rand() * size
    const w = 10 + rand() * 30
    const grd = ctx.createLinearGradient(x, 0, x, size)
    grd.addColorStop(0, 'rgba(30,35,30,0.12)')
    grd.addColorStop(1, 'rgba(30,35,30,0)')
    ctx.fillStyle = grd
    ctx.fillRect(x - w / 2, 0, w, size)
  }
  return makeTexture(canvas, 3)
}

export function concreteFloorTexture(size = 512, seed = 2) {
  const rand = mulberry32(seed)
  const canvas = makeCanvas(size)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#4e4e4c'
  ctx.fillRect(0, 0, size, size)
  speckle(ctx, size, rand, { base: 70, variance: 35, count: 2600, alpha: 0.12, minR: 0.5, maxR: 2 })
  speckle(ctx, size, rand, { base: 20, variance: 20, count: 500, alpha: 0.3, minR: 1, maxR: 5 })
  // Panel seams
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'
  ctx.lineWidth = 2
  const grid = 4
  for (let i = 1; i < grid; i += 1) {
    const p = (size / grid) * i
    ctx.beginPath()
    ctx.moveTo(p, 0)
    ctx.lineTo(p, size)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, p)
    ctx.lineTo(size, p)
    ctx.stroke()
  }
  return makeTexture(canvas, 4)
}

export function metalTexture(size = 256, seed = 3) {
  const rand = mulberry32(seed)
  const canvas = makeCanvas(size)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#5a4a3f'
  ctx.fillRect(0, 0, size, size)
  speckle(ctx, size, rand, { base: 100, variance: 50, count: 1200, alpha: 0.15, minR: 0.5, maxR: 2 })
  speckle(ctx, size, rand, { base: 30, variance: 20, count: 400, alpha: 0.3, minR: 1, maxR: 3 })
  return makeTexture(canvas, 2)
}

export function woodTexture(size = 256, dark = false) {
  const rand = mulberry32(dark ? 5 : 4)
  const canvas = makeCanvas(size)
  const ctx = canvas.getContext('2d')
  const base = dark ? 55 : 150
  ctx.fillStyle = `rgb(${base}, ${base * 0.65}, ${base * 0.4})`
  ctx.fillRect(0, 0, size, size)
  for (let y = 0; y < size; y += 3) {
    const shade = base + (rand() - 0.5) * 20
    ctx.strokeStyle = `rgba(${shade}, ${shade * 0.6}, ${shade * 0.35}, 0.5)`
    ctx.lineWidth = 1 + rand() * 1.5
    ctx.beginPath()
    ctx.moveTo(0, y + Math.sin(y * 0.1) * 4)
    ctx.lineTo(size, y + Math.sin(y * 0.1 + 2) * 4)
    ctx.stroke()
  }
  return makeTexture(canvas, 1)
}
