import { createContext, use, useMemo } from 'react'
import { buildGraph } from '@react-three/fiber'
import { TextureLoader } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MOBILE_TEXTURE_LIMIT, sceneError } from './sceneDiagnostics'

export const AssetContext = createContext(null)

// Resize before handing the texture to a material, including legacy themes
// saved before uploads were cropped. Keep the original 2D theme intact.
function limitImage(texture) {
  const { width, height } = texture.image
  const scale = MOBILE_TEXTURE_LIMIT / Math.max(width, height)
  if (scale >= 1) return
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not allocate canvas to resize texture')
  context.drawImage(texture.image, 0, 0, canvas.width, canvas.height)
  texture.image = canvas
  texture.needsUpdate = true
}

// The room and the preview have independent lifetimes. Share geometry and
// textures within a canvas, without retaining a global loader cache on exit.
export function createSceneAssets(mobile, diagnostics) {
  const cache = new Map()
  const models = new GLTFLoader()
  const textures = new TextureLoader()
  let retained = false

  async function fetchAsset(url, loader) {
    const step = loader === models ? 'Loading models' : 'Loading textures'
    diagnostics.pending.set(url, step)
    try {
      const asset = await loader.loadAsync(url)
      if (mobile && asset.isTexture) limitImage(asset)
      return asset
    } catch (cause) {
      const name = url.startsWith('data:') ? 'Board picture' : url.split('?')[0].split('/').pop()
      // ImageLoader can reject with a DOM event instead of an Error.
      const reason = cause?.message || 'The browser could not load or decode this asset.'
      throw sceneError(step, name + ': ' + reason, cause)
    } finally {
      diagnostics.pending.delete(url)
    }
  }

  function load(url, loader) {
    if (!cache.has(url)) cache.set(url, fetchAsset(url, loader))
    return cache.get(url)
  }

  return {
    model(url) {
      const path = mobile ? url.replace('/models/', '/models/mobile/') : url
      return load(path, models)
    },
    texture(url) {
      return load(url, textures)
    },
    retain() {
      retained = true
      return () => {
        retained = false
        // StrictMode immediately reattaches effects during its mount check.
        queueMicrotask(() => {
          if (retained) return
          for (const pending of cache.values()) pending.then(disposeAsset, () => {})
          cache.clear()
        })
      }
    },
  }
}

function disposeAsset(asset) {
  if (asset.isTexture) {
    asset.dispose()
    return
  }
  const resources = new Set()
  asset.scene.traverse((node) => {
    if (node.geometry) resources.add(node.geometry)
    if (node.skeleton) resources.add(node.skeleton)
    for (const material of [node.material].flat()) {
      if (!material) continue
      resources.add(material)
      for (const value of Object.values(material)) {
        if (value?.isTexture) resources.add(value)
      }
    }
  })
  for (const resource of resources) {
    resource.dispose()
    if (resource.isTexture) resource.image?.close?.()
  }
}

export function useSceneModel(url) {
  const assets = use(AssetContext)
  return use(assets.model(url))
}

export function useSceneNodes(url) {
  const { scene } = useSceneModel(url)
  return useMemo(() => buildGraph(scene).nodes, [scene])
}

export function useSceneTexture(url) {
  const assets = use(AssetContext)
  return use(assets.texture(url))
}
