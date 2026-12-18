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

// Old, scorched plank wood (dark brown with amber streaks, burn patches,
// scratches), drawn into a color map and a matching bump map from the same
// random strokes. Grain runs along the texture's width. `paint` adds chipped
// off-white paint, as on an old kitchen chair.
export function rusticWoodTextures({ width = 1024, height = 256, seed = 21, paint = false } = {}) {
  const rand = mulberry32(seed)
  const color = document.createElement('canvas')
  const bump = document.createElement('canvas')
  color.width = bump.width = width
  color.height = bump.height = height
  const c = color.getContext('2d')
  const b = bump.getContext('2d')

  const base = c.createLinearGradient(0, 0, width, 0)
  base.addColorStop(0, '#2e1c10')
  base.addColorStop(0.35, '#4a2c16')
  base.addColorStop(0.7, '#3a2312')
  base.addColorStop(1, '#2a190d')
  c.fillStyle = base
  c.fillRect(0, 0, width, height)
  b.fillStyle = '#808080'
  b.fillRect(0, 0, width, height)

  // Warm amber glow where the wood is lighter
  for (let i = 0; i < 5; i += 1) {
    const x = rand() * width
    const y = rand() * height
    const r = height * (0.4 + rand() * 0.9)
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(170, 98, 38, 0.38)')
    g.addColorStop(1, 'rgba(170, 98, 38, 0)')
    c.fillStyle = g
    c.fillRect(0, 0, width, height)
  }

  // Long wavy grain lines; dark ones are grooves in the bump map
  for (let y = -6; y < height + 6; y += 1.5 + rand() * 3) {
    const light = rand() < 0.4
    const a = 0.25 + rand() * 0.45
    c.strokeStyle = light ? `rgba(196, 122, 58, ${a})` : `rgba(18, 10, 5, ${a})`
    b.strokeStyle = light ? `rgba(170, 170, 170, ${a})` : `rgba(40, 40, 40, ${a})`
    const lw = 0.5 + rand() * 1.6
    c.lineWidth = b.lineWidth = lw
    const wobble = 1 + rand() * 4
    const freq = 0.004 + rand() * 0.01
    const phase = rand() * Math.PI * 2
    c.beginPath()
    b.beginPath()
    for (let x = 0; x <= width; x += 16) {
      const yy = y + Math.sin(x * freq + phase) * wobble
      if (x === 0) {
        c.moveTo(x, yy)
        b.moveTo(x, yy)
      } else {
        c.lineTo(x, yy)
        b.lineTo(x, yy)
      }
    }
    c.stroke()
    b.stroke()
  }

  // "Cathedral" flame figures: nested long arcs, like flat-sawn planks
  const flames = 2 + Math.floor(rand() * 3)
  for (let f = 0; f < flames; f += 1) {
    const cx = rand() * width
    const cy = rand() * height
    const rings = 5 + Math.floor(rand() * 6)
    for (let r = 0; r < rings; r += 1) {
      const rx = 30 + r * (14 + rand() * 10)
      const ry = 6 + r * (4 + rand() * 3)
      const light = r % 2 === 0
      const a = 0.25 + rand() * 0.3
      c.strokeStyle = light ? `rgba(205, 135, 62, ${a})` : `rgba(15, 8, 4, ${a})`
      b.strokeStyle = light ? `rgba(160, 160, 160, ${a})` : `rgba(50, 50, 50, ${a})`
      c.lineWidth = b.lineWidth = 1 + rand() * 1.5
      for (const ctx of [c, b]) {
        ctx.beginPath()
        ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.55, Math.PI * 1.45)
        ctx.stroke()
      }
    }
  }

  // Scorch / burn patches
  for (let i = 0; i < 7; i += 1) {
    const x = rand() * width
    const y = rand() * height
    const r = height * (0.15 + rand() * 0.5)
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(8, 5, 3, 0.6)')
    g.addColorStop(1, 'rgba(8, 5, 3, 0)')
    c.fillStyle = g
    c.fillRect(0, 0, width, height)
  }

  // Knots
  const knots = 1 + Math.floor(rand() * 2)
  for (let i = 0; i < knots; i += 1) {
    const x = rand() * width
    const y = height * (0.2 + rand() * 0.6)
    const r = height * (0.04 + rand() * 0.05)
    for (let k = 4; k >= 0; k -= 1) {
      c.fillStyle = k % 2 ? 'rgba(25, 14, 7, 0.8)' : 'rgba(110, 60, 25, 0.8)'
      b.fillStyle = k % 2 ? 'rgba(50, 50, 50, 0.8)' : 'rgba(110, 110, 110, 0.8)'
      for (const ctx of [c, b]) {
        ctx.beginPath()
        ctx.ellipse(x, y, r * (1 + k * 0.6) * 1.8, r * (1 + k * 0.6), 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  // Scratches and small cracks
  for (let i = 0; i < 40; i += 1) {
    const x = rand() * width
    const y = rand() * height
    const len = 8 + rand() * 60
    const ang = (rand() - 0.5) * 0.5
    c.strokeStyle = `rgba(10, 6, 3, ${0.3 + rand() * 0.4})`
    b.strokeStyle = 'rgba(20, 20, 20, 0.7)'
    c.lineWidth = b.lineWidth = 0.6 + rand()
    for (const ctx of [c, b]) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
      ctx.stroke()
    }
  }

  if (paint) {
    // Chipped off-white paint: irregular blobs, raised in the bump map
    const blobs = 3 + Math.floor(rand() * 3)
    for (let i = 0; i < blobs; i += 1) {
      const x = rand() * width
      const y = rand() * height
      const r = height * (0.05 + rand() * 0.13)
      const points = 14
      c.fillStyle = `rgba(${196 + rand() * 20}, ${186 + rand() * 15}, ${160 + rand() * 15}, ${0.6 + rand() * 0.25})`
      b.fillStyle = 'rgba(175, 175, 175, 1)'
      const pts = []
      for (let p = 0; p < points; p += 1) {
        const ang = (p / points) * Math.PI * 2
        const rr = r * (0.45 + rand() * 0.75)
        pts.push([x + Math.cos(ang) * rr * 1.8, y + Math.sin(ang) * rr])
      }
      for (const ctx of [c, b]) {
        ctx.beginPath()
        pts.forEach(([px, py], idx) => (idx ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
        ctx.closePath()
        ctx.fill()
      }
    }
    // Grime over the paint so it doesn't read as clean white
    speckle(c, Math.max(width, height), rand, { base: 70, variance: 50, count: 900, alpha: 0.18, minR: 0.6, maxR: 3 })
  }

  // Darkened, worn plank edges along the length
  const edge = c.createLinearGradient(0, 0, 0, height)
  edge.addColorStop(0, 'rgba(5, 3, 2, 0.7)')
  edge.addColorStop(0.07, 'rgba(5, 3, 2, 0)')
  edge.addColorStop(0.93, 'rgba(5, 3, 2, 0)')
  edge.addColorStop(1, 'rgba(5, 3, 2, 0.7)')
  c.fillStyle = edge
  c.fillRect(0, 0, width, height)

  // Dust, to sit in the grimy room
  speckle(c, Math.max(width, height), rand, { base: 120, variance: 40, count: 1400, alpha: 0.06, minR: 0.5, maxR: 1.8 })

  const map = new CanvasTexture(color)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  const bumpMap = new CanvasTexture(bump)
  bumpMap.wrapS = bumpMap.wrapT = RepeatWrapping
  return { map, bumpMap }
}
