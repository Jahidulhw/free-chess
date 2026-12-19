import { useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'

// The pink-and-red Mad Labs disposable, built in code: a red top, a pink
// body and mouthpiece, and a small screen reading 100%. About 10 cm tall,
// centred on its middle. The front (screen) faces +z, toward the holder.
const W = .034, D = .017, H = .085

function makeFront() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 320
  const g = canvas.getContext('2d')
  const body = g.createLinearGradient(0, 0, 0, 320)
  body.addColorStop(0, '#e8304a')
  body.addColorStop(.42, '#ee4d6c')
  body.addColorStop(1, '#f59ab4')
  g.fillStyle = body
  g.fillRect(0, 0, 128, 320)
  // Screen
  g.fillStyle = '#120a10'
  g.beginPath()
  g.roundRect(30, 44, 68, 50, 8)
  g.fill()
  g.fillStyle = '#9dffcf'
  g.shadowColor = '#5dffb0'
  g.shadowBlur = 8
  g.font = 'bold 26px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('100%', 64, 70)
  g.shadowBlur = 0
  // Brand text, plain letters
  g.fillStyle = '#ffffff'
  g.font = '900 30px system-ui, sans-serif'
  g.fillText('MAD', 64, 172)
  g.fillText('LABS', 64, 206)
  g.font = '600 13px system-ui, sans-serif'
  g.fillStyle = 'rgba(255,255,255,.8)'
  g.fillText('DISPOSABLE', 64, 238)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function VapeModel() {
  const front = useMemo(makeFront, [])
  return (
    <group name="MadLabsVape">
      <mesh castShadow>
        <boxGeometry args={[W, H, D]} />
        <meshStandardMaterial attach="material-0" color="#ef5d7c" roughness={.35} />
        <meshStandardMaterial attach="material-1" color="#ef5d7c" roughness={.35} />
        <meshStandardMaterial attach="material-2" color="#e3344f" roughness={.35} />
        <meshStandardMaterial attach="material-3" color="#f7a8bf" roughness={.35} />
        <meshStandardMaterial attach="material-4" map={front} roughness={.3} emissive="#ffffff"
          emissiveMap={front} emissiveIntensity={.12} />
        <meshStandardMaterial attach="material-5" color="#ef5d7c" roughness={.35} />
      </mesh>
      {/* Red cap and pink mouthpiece */}
      <mesh position={[0, H / 2 + .006, 0]} castShadow>
        <boxGeometry args={[W * .96, .012, D * .96]} />
        <meshStandardMaterial color="#d8213d" roughness={.3} />
      </mesh>
      <mesh position={[0, H / 2 + .02, 0]} scale={[1, 1, .55]} castShadow>
        <cylinderGeometry args={[.0085, .0115, .018, 18]} />
        <meshStandardMaterial color="#ff8fb0" roughness={.25} />
      </mesh>
    </group>
  )
}

// How far the mouthpiece tip sits above the model's centre
export const VAPE_TIP = H / 2 + .029
