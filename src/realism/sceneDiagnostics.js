import { createContext } from 'react'

export const SceneDiagnostics = createContext(null)
export const MOBILE_TEXTURE_LIMIT = 1024

export function sceneError(step, message, cause) {
  const error = new Error(message, { cause })
  error.step = step
  return error
}

export function configureRenderer(renderer, diagnostics, mobile) {
  // A lost context can no longer answer getParameter. Keep the hardware
  // limit separate from the smaller limit Three uses for image uploads.
  const gl = renderer.getContext()
  diagnostics.version = gl.getParameter(gl.VERSION)
  diagnostics.maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  if (mobile) {
    renderer.capabilities.maxTextureSize = Math.min(renderer.capabilities.maxTextureSize, MOBILE_TEXTURE_LIMIT)
  }
  renderer.debug.onShaderError = (context, program, vertex, fragment) => {
    if (context.isContextLost()) return // handled by webglcontextlost
    const log = [
      context.getProgramInfoLog(program),
      context.getShaderInfoLog(vertex),
      context.getShaderInfoLog(fragment),
    ].filter(Boolean).join('\n').trim()
    throw sceneError('Compiling shaders', log || 'Shader program failed to link. WebGL returned no log.')
  }
}

export function describeFailure(error, diagnostics) {
  const { version, maxSize, pending, creationMessage } = diagnostics
  const message = [error?.message || String(error), !version && creationMessage].filter(Boolean).join(' ')
  const step = error?.step || (version ? 'Rendering 3D scene' : 'Starting 3D / WebGL')
  const report = [
    'Error: ' + message,
    'Step: ' + step,
    pending.size && 'In progress: ' + [...new Set(pending.values())].join(', '),
    'Max texture size: ' + (maxSize ? maxSize + ' px' : 'Unavailable'),
    'WebGL version: ' + (version || 'Unavailable'),
  ].filter(Boolean).join('\n')
  return { message, report }
}
