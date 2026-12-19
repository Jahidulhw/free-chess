import { Suspense, use, useEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { AssetContext, createSceneAssets } from './sceneAssets'
import { SceneDiagnostics } from './sceneDiagnostics'
import { createSceneRenderer, releaseDetachedRenderers } from './sceneRenderer'

// React error boundaries don't catch exceptions from animation callbacks.
// Drive this canvas independently so a broken frame stops only this scene.
function Frames({ diagnostics }) {
  const advance = useThree((state) => state.advance)
  const gl = useThree((state) => state.gl)
  const [error, setError] = useState(null)
  useEffect(() => {
    let frame
    const start = performance.now()
    function draw(time) {
      try {
        if (!gl.domElement.isConnected || gl.getContext().isContextLost()) return
        advance(Math.max(0, time - start) / 1000)
        diagnostics.frames++
        frame = requestAnimationFrame(draw)
      } catch (cause) {
        setError(cause)
      }
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [advance, diagnostics, gl])
  if (error) throw error
  return null
}

export function SceneCanvas({ canvasRef, mobile = false, children, ...props }) {
  const diagnostics = use(SceneDiagnostics)
  const [assets] = useState(() => createSceneAssets(mobile, diagnostics))
  useEffect(() => assets.retain(), [assets])
  useEffect(() => releaseDetachedRenderers, [])
  const [createRenderer] = useState(() => defaults => createSceneRenderer(defaults, props.gl, mobile, diagnostics))
  return (
    <Canvas {...props} ref={canvasRef} gl={createRenderer} frameloop="never">
      <Frames diagnostics={diagnostics} />
      <AssetContext.Provider value={assets}>
        <Suspense fallback={null}>{children}</Suspense>
      </AssetContext.Provider>
    </Canvas>
  )
}
