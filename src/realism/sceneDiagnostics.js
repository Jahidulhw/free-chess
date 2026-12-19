import { createContext } from 'react'

export const SceneDiagnostics = createContext(null)
export const MOBILE_TEXTURE_LIMIT = 1024
export const test3D = new URLSearchParams(window.location.search).get('3dtest') === '1'
export const stages = ['Empty scene', 'Room', 'Board + pieces', 'Characters / monster']

export function createDiagnostics(staged) {
  return {
    started: performance.now(),
    pending: new Map(),
    stage: staged ? 0 : null,
    frames: 0,
    contexts: 0,
  }
}

export function stageLabel(stage) {
  return `${stage + 1}/${stages.length} · ${stages[stage]}`
}

// Never put a theme's data URL, a blob ID or query parameters in a report.
export function assetName(url) {
  if (url.startsWith('data:') || url.startsWith('blob:')) return 'Board picture'
  return url.split(/[?#]/)[0].split('/').slice(-2).join('/')
}

export function trackAsset(diagnostics, url, step = 'Loading textures') {
  const token = Symbol()
  const name = assetName(url)
  diagnostics.pending.set(token, step + ' — ' + name)
  diagnostics.lastAsset = name
  return () => {
    diagnostics.pending.delete(token)
    diagnostics.lastAsset = name
  }
}

export function sceneError(step, message, cause) {
  const error = new Error(message, { cause })
  error.step = step
  return error
}

export function configureRenderer(renderer, mobile) {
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
  const { version, maxSize, pending, creationMessage, stage, lastAsset, started, contexts } = diagnostics
  const message = [error?.message || String(error), !version && creationMessage].filter(Boolean).join(' ')
  const step = error?.step || (version ? 'Rendering 3D scene' : 'Starting 3D / WebGL')
  const report = [
    'Error: ' + message,
    'Step: ' + step,
    stage != null && 'Test stage: ' + stageLabel(stage),
    'Time since 3D start: ' + ((performance.now() - started) / 1000).toFixed(2) + ' s',
    'WebGL canvases at failure: ' + contexts,
    'In progress: ' + (pending.size ? [...new Set(pending.values())].join(', ') : 'None'),
    lastAsset && 'Last asset: ' + lastAsset,
    'Max texture size: ' + (maxSize ? maxSize + ' px' : 'Unavailable'),
    'WebGL version: ' + (version || 'Unavailable'),
  ].filter(Boolean).join('\n')
  return { message: stage == null ? message : stageLabel(stage) + ' — ' + message, report }
}
