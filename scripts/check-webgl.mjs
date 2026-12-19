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
          send(data) { if (data.type === 'move') window.lastMove = data }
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
    const proto = WebGL2RenderingContext.prototype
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
  assert.ok(await canvas.evaluate(el => el.width / el.clientWidth <= 1.5))
  await tap('.realism-settings__toggle')
  assert.match(await page.locator('.realism-settings__panel').innerText(), /Low \(mobile\)/)
  assert.ok(resources.has('/realism/models/mobile/players/Rohan.glb'))
  assert.ok(![...resources].some(path => path.includes('_2k.') || (path.endsWith('.glb') && !path.includes('/mobile/'))))

  const old = await canvas.elementHandle()
  const device = await old.evaluate(el => {
    const gl = el.getContext('webgl2')
    return { maxSize: gl.getParameter(gl.MAX_TEXTURE_SIZE), version: gl.getParameter(gl.VERSION) }
  })
  await page.waitForFunction(() => window.uploads.some(([w, h]) => w === 1024 && h === 640))
  assert.ok(await page.evaluate(() => window.uploads.every(([w, h]) => w <= 1024 && h <= 1024)))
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
  await tap('.realism-settings__toggle')
  await tap('button:has-text("Use 2D board")')
  await canvas.waitFor({ state: 'detached' })
  assert.match(await moves.textContent(), /e4e5.*Nf3/)
  assert.ok(await page.evaluate(() => window.connections === 1 && !window.disconnected))
  console.log('Mobile WebKit recovery and online continuity passed')
} finally {
  await browser.close()
}
