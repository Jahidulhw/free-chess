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

function makeTexture(canvas, repeat = 4, colorSpace = true) {
  const tex = new CanvasTexture(canvas)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.repeat.set(repeat, repeat)
  if (colorSpace) tex.colorSpace = SRGBColorSpace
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
  // Fine hairline cracks
  ctx.strokeStyle = 'rgba(15,15,13,0.2)'
  ctx.lineWidth = 1
  for (let i = 0; i < 4; i += 1) {
    let x = rand() * size
    let y = rand() * size
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let s = 0; s < 8; s += 1) {
      x += (rand() - 0.5) * 40
      y += (rand() - 0.5) * 40
      ctx.lineTo(x, y)
    }
    ctx.stroke()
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
  // Brushed-metal streaks
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'
  ctx.lineWidth = 1
  for (let y = 0; y < size; y += 2) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(size, y)
    ctx.stroke()
  }
  return makeTexture(canvas, 2)
}

export function woodTexture(size = 512, dark = false) {
  const rand = mulberry32(dark ? 5 : 4)
  const canvas = makeCanvas(size)
  const ctx = canvas.getContext('2d')
  const base = dark ? 58 : 158

  const base_grd = ctx.createLinearGradient(0, 0, size, 0)
  base_grd.addColorStop(0, `rgb(${base - 10}, ${Math.round((base - 10) * 0.62)}, ${Math.round((base - 10) * 0.37)})`)
  base_grd.addColorStop(0.5, `rgb(${base + 8}, ${Math.round((base + 8) * 0.66)}, ${Math.round((base + 8) * 0.4)})`)
  base_grd.addColorStop(1, `rgb(${base - 10}, ${Math.round((base - 10) * 0.62)}, ${Math.round((base - 10) * 0.37)})`)
  ctx.fillStyle = base_grd
  ctx.fillRect(0, 0, size, size)

  for (let y = -10; y < size + 10; y += 2.5 + rand() * 2) {
    const shade = base + (rand() - 0.5) * 30
    ctx.strokeStyle = `rgba(${shade}, ${Math.round(shade * 0.6)}, ${Math.round(shade * 0.33)}, ${0.3 + rand() * 0.3})`
    ctx.lineWidth = 0.6 + rand() * 1.8
    const wobble = 3 + rand() * 5
    const phase = rand() * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(0, y)
    for (let x = 0; x <= size; x += size / 24) {
      ctx.lineTo(x, y + Math.sin(x * 0.03 + phase) * wobble)
    }
    ctx.stroke()
  }

  const knots = dark ? 1 : 2
  for (let i = 0; i < knots; i += 1) {
    const kx = rand() * size
    const ky = rand() * size
    const kr = size * (0.02 + rand() * 0.035)
    const rg = ctx.createRadialGradient(kx, ky, 0, kx, ky, kr)
    rg.addColorStop(0, `rgba(${Math.round(base * 0.4)}, ${Math.round(base * 0.25)}, ${Math.round(base * 0.12)}, 0.9)`)
    rg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = rg
    ctx.beginPath()
    ctx.arc(kx, ky, kr, 0, Math.PI * 2)
    ctx.fill()
  }

  // Baked-in soft sheen band for a varnished look
  const sheen = ctx.createLinearGradient(0, 0, size, size)
  sheen.addColorStop(0, 'rgba(255,255,255,0)')
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.04)')
  sheen.addColorStop(0.55, 'rgba(255,255,255,0.09)')
  sheen.addColorStop(0.65, 'rgba(255,255,255,0.04)')
  sheen.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.fillRect(0, 0, size, size)

  return makeTexture(canvas, 1)
}

// Grayscale noise usable as a bumpMap/roughnessMap for subtle surface detail.
export function noiseBumpTexture(size = 256, seed = 9, repeat = 1) {
  const rand = mulberry32(seed)
  const canvas = makeCanvas(size)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)
  speckle(ctx, size, rand, { base: 128, variance: 70, count: 3500, alpha: 0.25, minR: 0.5, maxR: 2 })
  return makeTexture(canvas, repeat, false)
}
