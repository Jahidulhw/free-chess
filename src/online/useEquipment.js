import { useMemo } from 'react'
import { EquirectangularReflectionMapping, SRGBColorSpace } from 'three'
import { useSceneModel, useSceneTexture } from '../realism/sceneAssets'

const folder = '/realism/models/items/'
const reflections = { sneakers: .42, 'hot-chicken': .56, cologne: 1.05 }

// Each hand needs its own transforms (including the moving pump). Geometry,
// PBR materials and the small reflection map live in the canvas asset cache.
export function useEquipment(name) {
  const { scene } = useSceneModel(folder + name + '.glb')
  const studio = useSceneTexture(folder + 'equipment-studio.png')
  return useMemo(() => {
    studio.mapping = EquirectangularReflectionMapping
    studio.colorSpace = SRGBColorSpace
    const model = scene.clone()
    model.traverse(node => {
      if (!node.isMesh) return
      const mat = node.material
      node.castShadow = !mat.transparent
      if (mat.envMap === studio) return
      mat.envMap = studio
      mat.envMapIntensity = mat.metalness > .7 ? 1.4 : reflections[name] ?? 2.2
      if (mat.name === 'Foil') {
        mat.depthWrite = false
        mat.emissiveMap = mat.map
        mat.emissive.setScalar(.24)
      }
      mat.needsUpdate = true
    })
    return { model, studio }
  }, [scene, studio])
}
