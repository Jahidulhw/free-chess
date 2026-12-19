import { createContext, use, useMemo } from 'react'
import { buildGraph } from '@react-three/fiber'
import { TextureLoader } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export const AssetContext = createContext(null)

// The room and the preview have independent lifetimes. Share geometry and
// textures within a canvas, without retaining a global loader cache on exit.
export function createSceneAssets(mobile) {
  const cache = new Map()
  const models = new GLTFLoader()
  const textures = new TextureLoader()
  let retained = false

  function load(url, loader) {
    if (!cache.has(url)) cache.set(url, loader.loadAsync(url))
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
