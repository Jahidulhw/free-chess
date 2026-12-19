import { Texture, TextureLoader, CanvasTexture, RepeatWrapping, ClampToEdgeWrapping, SRGBColorSpace } from 'three'
import { trackAsset } from './sceneDiagnostics'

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

// Real, photo-scanned CC0 PBR texture sets (Poly Haven / ambientCG) shipped
// under public/realism/textures. See LICENSES.md there for sources.
// Surfaces in one room share source images and use their own UV repeats.
const loader = new TextureLoader()
const cache = new Map()
export function clearPbrTextures() {
  for (const texture of cache.values()) texture.dispose()
  cache.clear()
}
// TextureLoader leaves `texture.image` undefined until its own onLoad
// fires (it's not a pending placeholder) — so a clone can't tell "still
// loading" from "never loading" by checking `.image`. Track load
// completion per base texture instead, so clones can ask for it directly.
const readyState = new WeakMap()

function load(diagnostics, url, { srgb = false, wrap = RepeatWrapping } = {}) {
  const key = `${url}|${srgb}|${wrap}`
  if (cache.has(key)) return cache.get(key)
  const state = { ready: false, waiters: [] }
  const finish = trackAsset(diagnostics, url)
  const tex = loader.load(url, () => {
    finish()
    state.ready = true
    for (const notify of state.waiters) notify()
    state.waiters = []
  }, undefined, finish)
  tex.wrapS = tex.wrapT = wrap
  if (srgb) tex.colorSpace = SRGBColorSpace
  readyState.set(tex, state)
  cache.set(key, tex)
  return tex
}

const RES_FOR_QUALITY = { low: '1k', medium: '1k', high: '2k' }

// Texture.clone()'s copy() unconditionally sets `needsUpdate = true` the
// instant it runs — even though clone() itself shares the base's `source`
// (the loaded-image holder) by reference, so the clone stays in sync once
// loading finishes regardless. Cloning before the base has actually
// loaded just makes that `needsUpdate = true` fire immediately, against
// an empty source, which is exactly what logs "Texture marked for update
// but no image data found" on the next render. So: return a plain,
// never-touched placeholder texture synchronously (an untouched Texture's
// version stays 0 — nothing to upload, nothing to warn about), and only
// perform the real `copy()` — which links the shared source and legitimately
// flips needsUpdate — once the base texture's load has actually finished.
function cloneWhenReady(base, wrap, repeat) {
  const tex = new Texture()
  const finish = () => {
    tex.copy(base)
    tex.wrapS = tex.wrapT = wrap
    tex.repeat.set(repeat[0], repeat[1])
  }
  const state = readyState.get(base)
  if (!state || state.ready) finish()
  else state.waiters.push(finish)
  return tex
}

// `category` is a folder under public/realism/textures (wall | floor | metal).
// `repeat` is independent per surface since each mesh instance needs its own
// tiling, so each call returns a fresh texture-object set (same underlying
// cached Image, cheap) rather than sharing one repeat value across uses.
export function loadPbrSet(diagnostics, category, quality, repeat = [1, 1]) {
  const res = RES_FOR_QUALITY[quality] ?? '1k'
  const base = `/realism/textures/${category}`
  const map = cloneWhenReady(load(diagnostics, `${base}/diff_${res}.jpg`, { srgb: true }), RepeatWrapping, repeat)
  const normalMap = cloneWhenReady(load(diagnostics, `${base}/nor_${res}.jpg`), RepeatWrapping, repeat)
  if (quality === 'low') return { map, normalMap }
  const roughnessMap = cloneWhenReady(load(diagnostics, `${base}/rough_${res}.jpg`), RepeatWrapping, repeat)
  const aoMap = cloneWhenReady(load(diagnostics, `${base}/ao_${res}.jpg`), RepeatWrapping, repeat)
  return { map, normalMap, roughnessMap, aoMap }
}

// Starts from the real scanned roughness map, then multiply-blends a few
// soft irregular blotches onto it so reflections read as patchy wetness
// (lower roughness = more reflective) instead of an evenly dry floor.
export function loadWetRoughnessMap(diagnostics, category, quality, repeat = [1, 1], seed = 11) {
  const res = RES_FOR_QUALITY[quality] ?? '1k'
  const url = `/realism/textures/${category}/rough_${res}.jpg`
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)

  const tex = new CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(repeat[0], repeat[1])

  const img = new Image()
  const finish = trackAsset(diagnostics, url)
  img.onerror = finish
  img.onload = () => {
    finish()
    ctx.clearRect(0, 0, size, size)
    ctx.drawImage(img, 0, 0, size, size)
    ctx.globalCompositeOperation = 'multiply'
    const rand = mulberry32(seed)
    for (let i = 0; i < 9; i += 1) {
      const x = rand() * size
      const y = rand() * size
      const r = size * (0.08 + rand() * 0.16)
      const grd = ctx.createRadialGradient(x, y, 0, x, y, r)
      grd.addColorStop(0, 'rgba(55,55,55,0.9)')
      grd.addColorStop(0.7, 'rgba(130,130,130,0.45)')
      grd.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = grd
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
    tex.needsUpdate = true
  }
  img.src = url
  return tex
}

export function loadLeakDecal(diagnostics) {
  const map = load(diagnostics, '/realism/textures/decals/leak/color.png', { srgb: true, wrap: ClampToEdgeWrapping })
  const alphaMap = load(diagnostics, '/realism/textures/decals/leak/opacity.png', { wrap: ClampToEdgeWrapping })
  return { map, alphaMap }
}
