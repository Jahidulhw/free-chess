import { Suspense, use, useEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { AssetContext, createSceneAssets } from './sceneAssets'
import { configureRenderer, SceneDiagnostics } from './sceneDiagnostics'

// React error boundaries don't catch exceptions from animation callbacks.
// Drive this canvas independently so a broken frame stops only this scene.
function Frames() {
  const advance = useThree((state) => state.advance)
  const [error, setError] = useState(null)
  useEffect(() => {
    let frame
    const start = performance.now()
    function draw(time) {
      try {
        advance(Math.max(0, time - start) / 1000)
        frame = requestAnimationFrame(draw)
      } catch (cause) {
        setError(cause)
      }
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [advance])
  if (error) throw error
  return null
}

export function SceneCanvas({ canvasRef, mobile = false, children, ...props }) {
  const diagnostics = use(SceneDiagnostics)
  const [assets] = useState(() => createSceneAssets(mobile, diagnostics))
  useEffect(() => assets.retain(), [assets])
  function onCreated(state) {
    configureRenderer(state.gl, diagnostics, mobile)
    props.onCreated?.(state)
  }
  return (
    <Canvas {...props} ref={canvasRef} onCreated={onCreated} frameloop="never">
      <Frames />
      <AssetContext.Provider value={assets}>
        <Suspense fallback={null}>{children}</Suspense>
      </AssetContext.Provider>
    </Canvas>
  )
}
