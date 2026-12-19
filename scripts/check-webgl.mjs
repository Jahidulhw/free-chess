// Run against the local Vite server with node scripts/check-webgl.mjs.
import assert from 'node:assert/strict'
import { webkit } from 'playwright'

const browser = await webkit.launch()
try {
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, deviceScaleFactor: 3, viewport: { width: 390, height: 844 },
  })
  const tap = (selector) => page.locator(selector).first().tap()
  const canvas = page.locator('.realism-shell canvas')
  const moves = page.locator('.game-layout__sidebar .move-list')
  const roomReady = () => page.locator('.realism-controls button:enabled:has-text("Sit")').waitFor()
  const readDevice = el => {
    const gl = el.getContext('webgl2')
    return { maxSize: gl.getParameter(gl.MAX_TEXTURE_SIZE), version: gl.getParameter(gl.VERSION) }
  }
  const checkMobileRendering = async () => {
    const { settings, uploads, offscreen } = await page.evaluate(() => ({
      settings: window.settings, uploads: window.uploads, offscreen: window.offscreen,
    }))
    assert.equal(settings.powerPreference, 'low-power')
    assert.equal(settings.antialias, false)
    assert.ok(await canvas.evaluate(el => el.width / el.clientWidth <= 1.5))
    assert.ok(uploads.length && uploads.every(([w, h]) => w <= 1024 && h <= 1024))
    assert.equal(offscreen, false, 'Unexpected shadow map or post-processing target')
    assert.ok(![...resources].some(path => /_[24]k\./i.test(path) || (path.endsWith('.glb') && !path.includes('/mobile/'))))
  }
  const resources = new Set()
  page.on('request', (request) => resources.add(new URL(request.url()).pathname))

  // Keep the real game and move protocol. Replace only the public broker
  // and transport so a disconnect or a second connection fails the test.
  await page.route('**/deps/peerjs.js*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export default class Peer {
      constructor() {
        window.connections = (window.connections || 0) + 1
        setTimeout(() => this.open(), 10)
      }
      on(type, fn) { this[type] = fn }
      connect() {
        const listeners = {}
        window.receive = data => listeners.data(data)
        setTimeout(() => listeners.open(), 10)
        return {
          open: true,
          on(type, fn) { listeners[type] = fn },
          send(data) {
            if (data.type === 'move') window.lastMove = data
            if (data.type === 'pose') window.pose = data
          }
        }
      }
      destroy() { window.disconnected = true }
    }`,
  }))
  await page.addInitScript(() => {
    localStorage.setItem('free-chess:realism:v1', JSON.stringify({ enabled: true, quality: 'high' }))
    // A saved theme can bypass the image editor's normal crop.
    const photo = document.createElement('canvas')
    photo.width = 2048
    photo.height = 1280
    localStorage.setItem('free-chess:theme:v1', JSON.stringify({
      selectedThemeId: 'photo',
      customThemes: [{
        id: 'photo', kind: 'custom', mode: 'image', image: photo.toDataURL(),
        light: '#ffffff', dark: '#333333',
      }],
    }))
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.report = text } },
    })
    // Include detached canvases and WebGL probes, not just visible elements.
    const contexts = new Set()
    window.liveCount = () => [...contexts].filter(gl => !gl.isContextLost()).length
    window.peak = 0
    for (const proto of [HTMLCanvasElement.prototype, window.OffscreenCanvas?.prototype].filter(Boolean)) {
      const get = proto.getContext
      proto.getContext = function (type, options) {
        const gl = get.apply(this, arguments)
        if (type.includes('webgl') && gl && !contexts.has(gl)) {
          contexts.add(gl)
          window.peak = Math.max(window.peak, window.liveCount())
          window.settings = options
        }
        return gl
      }
    }
    const proto = WebGL2RenderingContext.prototype
    // Shadow maps and EffectComposer both require an offscreen draw target.
    const bind = proto.bindFramebuffer
    window.offscreen = false
    proto.bindFramebuffer = function (target, framebuffer) {
      if (framebuffer && target !== this.READ_FRAMEBUFFER) window.offscreen = true
      return bind.apply(this, arguments)
    }
    window.uploads = []
    const allocate = proto.texStorage2D
    proto.texStorage2D = function (target, levels, format, width, height) {
      window.uploads.push([width, height])
      return allocate.apply(this, arguments)
    }
    const draw = proto.drawElements
    proto.drawElements = function (...args) {
      if (window.failDraw) throw new Error('Simulated WebGL rendering failure')
      return draw.apply(this, args)
    }
  })
  await page.goto('http://localhost:5173/?join=abc123')
  await page.locator('.online-primary').waitFor()
  assert.equal(await page.locator('canvas').count(), 0)
  await tap('.online-character:has-text("Rohan")')
  await tap('.online-primary')
  await page.waitForFunction(() => window.receive !== undefined)
  await page.evaluate(() => window.receive({ type: 'hello', hostColor: 'b', characterId: 'rohan', name: 'Test' }))
  await page.locator('.game-status:has-text("Your move")').waitFor()
  assert.equal(await canvas.count(), 0)
  assert.ok(![...resources].some(path => path.endsWith('.glb')))
  await tap('[data-square=e2]')
  await tap('[data-square=e4]')
  await tap('.scene-mode button:has-text("Try 3D")')
  await roomReady()
  await tap('.realism-settings__toggle')
  assert.match(await page.locator('.realism-settings__panel').innerText(), /Low \(mobile\)/)
  assert.ok(resources.has('/realism/models/mobile/players/Rohan.glb'))

  const old = await canvas.elementHandle()
  const device = await old.evaluate(readDevice)
  await page.waitForFunction(() => window.uploads.some(([w, h]) => w === 1024 && h === 640))
  await checkMobileRendering()
  await old.evaluate(el => el.dispatchEvent(new WebGLContextEvent('webglcontextlost', {
    cancelable: true, statusMessage: 'Simulated GPU reset',
  })))
  await page.locator('.scene-mode:has-text("3D view stopped")').waitFor()
  assert.match(await page.locator('.scene-error').innerText(), /WebGL context lost. Simulated GPU reset/)
  await tap('button:has-text("Copy error details")')
  const report = await page.evaluate(() => window.report)
  assert.ok(report.includes('Max texture size: ' + device.maxSize + ' px'))
  assert.ok(report.includes('WebGL version: ' + device.version))
  assert.match(report, /Step: WebGL context loss/)
  assert.match(report, /Time since 3D start: \d+\.\d{2} s/)
  assert.match(report, /WebGL canvases at failure: 1/)
  await page.evaluate(() => window.receive({ type: 'move', from: 'e7', to: 'e5', ply: 1 }))
  await tap('[data-square=g1]')
  await tap('[data-square=f3]')
  assert.equal(await page.evaluate(() => window.lastMove.to), 'f3')
  await old.evaluate(el => el.dispatchEvent(new Event('webglcontextrestored')))
  await roomReady()
  assert.ok(await old.evaluate(el => !el.isConnected))
  await old.dispose()

  const visibility = (hidden) => page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await visibility(true)
  await canvas.waitFor({ state: 'detached' })
  await visibility(false)
  await roomReady()
  await page.evaluate(() => { window.failDraw = true })
  await page.locator('.scene-mode:has-text("3D view stopped")').waitFor()
  assert.match(await page.locator('.scene-error').innerText(), /Simulated WebGL rendering failure/)
  await tap('button:has-text("Copy error details")')
  assert.match(await page.evaluate(() => window.report), /Simulated WebGL rendering failure\nStep: Rendering 3D scene/)
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('Denied') } })
  await tap('.scene-error button')
  assert.equal(await page.locator('.scene-error textarea').inputValue(), await page.evaluate(() => window.report))
  await page.evaluate(() => { window.failDraw = false })
  await tap('.scene-mode button:has-text("reload 3D")')
  await roomReady()
  await tap('[data-slot="1"]')
  for (const [width, height] of [[390, 844], [844, 390], [568, 320], [320, 568], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(([w,h]) => innerWidth === w && innerHeight === h, [width, height])
    const boxes = await page.evaluate(async () => {
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const selectors = ['.touch-joystick', '.realism-2d-board', '.touch-board-size', '[data-slot]', '.touch-actions button']
      return [...document.querySelectorAll(selectors.join(','))].map(el => el.getBoundingClientRect().toJSON())
    })
    assert.equal(boxes.length, 8)
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.left >= 0 && a.top >= 0 && a.right <= width + 1 && a.bottom <= height + 1, JSON.stringify(a))
      for (const b of boxes.slice(i + 1)) {
        assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
          JSON.stringify({ width, height, a, b }))
      }
    }
  }
  await tap('.touch-actions button:has-text("Use")')
  await page.waitForFunction(() => window.pose?.item === 'sandwich' && window.pose.eating)
  await page.waitForFunction(() => !window.pose.eating)
  await tap('.touch-actions button:has-text("Stow")')
  await page.waitForFunction(() => window.pose.item === null)
  await page.locator('[data-slot="3"]').click({ delay: 550 })
  await page.waitForFunction(() => window.pose?.item === 'vape' && window.pose.eating)
  await page.waitForFunction(() => !window.pose.eating)
  await page.evaluate(() => window.receive({ type: 'move', from: 'b8', to: 'c6', ply: 3 }))
  await tap('[data-square=f1]')
  await page.waitForFunction(() => document.querySelector('[data-square=c4]').outerHTML.includes('radial-gradient'))
  await tap('[data-square=c4]')
  assert.equal(await page.evaluate(() => window.lastMove.to), 'c4')
  await tap('.realism-settings__toggle')
  await tap('button:has-text("Use 2D board")')
  await canvas.waitFor({ state: 'detached' })
  assert.match(await moves.textContent(), /e4e5.*Nf3/)
  assert.ok(await page.evaluate(() => window.connections === 1 && !window.disconnected))
  await page.waitForFunction(() => window.liveCount() === 0)
  assert.equal(await page.evaluate(() => window.peak), 1)
  console.log('Mobile WebKit recovery and online continuity passed')

  // Delay the last asset so context loss has a known outstanding filename.
  let resume
  const held = new Promise(resolve => { resume = resolve })
  await page.route('**/mobile/monster-v2.glb', async route => {
    await held
    await route.abort()
  })
  resources.clear()
  await page.goto('http://localhost:5173/?3dtest=1')
  const label = page.locator('.scene-test')
  const stage = text => label.filter({ hasText: text }).waitFor()
  await stage('Empty scene')
  await canvas.waitFor()
  const original = await canvas.elementHandle()
  assert.ok(![...resources].some(path => path.startsWith('/realism/')))
  await Promise.all([stage('Room'), page.waitForRequest('**/wall/diff_1k.jpg')])
  assert.ok(![...resources].some(path => path.endsWith('.glb')))
  const [, pawn] = await Promise.all([stage('Board + pieces'), page.waitForResponse('**/mobile/pieces/pawn.glb')])
  assert.ok(pawn.ok())
  assert.ok(![...resources].some(path => path.endsWith('monster-v2.glb')))
  await Promise.all([stage('Characters / monster'), page.waitForRequest('**/mobile/monster-v2.glb')])
  assert.ok(await original.evaluate(el => el.isConnected))
  assert.equal(await page.evaluate(() => window.peak), 1)
  assert.ok(resources.has('/realism/models/mobile/monster-v2.glb'))
  await checkMobileRendering()
  const stagedDevice = await original.evaluate(readDevice)
  await original.evaluate(el => el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  await tap('button:has-text("Copy error details")')
  resume()
  const details = await page.evaluate(() => window.report)
  assert.match(details, /Step: WebGL context loss/)
  assert.match(details, /Test stage: 4\/4 .*Characters \/ monster/)
  assert.match(details, /In progress: .*monster-v2\.glb/)
  assert.ok(details.includes('Max texture size: ' + stagedDevice.maxSize + ' px'))
  assert.ok(details.includes('WebGL version: ' + stagedDevice.version))
  assert.ok(!details.includes('Unavailable'))
  assert.ok(!details.includes('data:image'))
  console.log('Staged loading and WebGL loss diagnostics passed\n' + details)
} finally {
  await browser.close()
}
