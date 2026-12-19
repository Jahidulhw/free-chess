import { WebGLRenderer } from 'three'
import { configureRenderer, sceneError } from './sceneDiagnostics'

// Both the lobby preview and the game use this factory. Fiber normally
// calls dispose and forceContextLoss on unmount, but its reconciler can
// finish tearing down the previous root after the next screen mounts.
const renderers = new Map()

export function releaseDetachedRenderers() {
  for (const [canvas, renderer] of renderers) {
    if (canvas.isConnected || !renderer) continue
    try {
      renderer.dispose()
    } finally {
      renderer.forceContextLoss()
    }
  }
}

export function createSceneRenderer(defaults, options, mobile, diagnostics) {
  const { canvas } = defaults
  releaseDetachedRenderers()
  diagnostics.contexts = renderers.size
  if (renderers.has(canvas)) return renderers.get(canvas)
  if (renderers.size) {
    throw sceneError('Starting WebGL', 'Another 3D canvas is still on screen.')
  }

  const attributes = {
    alpha: defaults.alpha,
    antialias: mobile ? false : options?.antialias ?? defaults.antialias,
    powerPreference: mobile ? 'low-power' : defaults.powerPreference,
  }
  // Read the actual device limits before Three allocates anything or
  // React mounts the scene. onCreated can be too late on iOS.
  const gl = canvas.getContext('webgl2', attributes)
  if (!gl) throw sceneError('Starting WebGL', 'Error creating WebGL context.')
  renderers.set(canvas, null)
  diagnostics.contexts = renderers.size
  try {
    diagnostics.maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE)
    diagnostics.version = gl.getParameter(gl.VERSION)
    const renderer = new WebGLRenderer({ canvas, context: gl, ...attributes })
    configureRenderer(renderer, mobile)
    if (options?.toneMapping != null) renderer.toneMapping = options.toneMapping
    if (options?.toneMappingExposure != null) renderer.toneMappingExposure = options.toneMappingExposure

    // Make an early release and Fiber's subsequent cleanup idempotent.
    const dispose = renderer.dispose
    renderer.dispose = () => {
      if (renderers.get(canvas) !== renderer) return
      renderers.delete(canvas)
      dispose.call(renderer)
    }
    const lose = renderer.forceContextLoss
    renderer.forceContextLoss = () => {
      if (!gl.isContextLost()) lose.call(renderer)
    }
    renderers.set(canvas, renderer)
    return renderer
  } catch (error) {
    renderers.delete(canvas)
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
    throw error
  }
}
