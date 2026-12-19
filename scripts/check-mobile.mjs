// Run against the Vite dev server with node scripts/check-mobile.mjs [webkit].
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'

const sizes = [
  [320, 568], [568, 320], [390, 844], [844, 390],
  [768, 1024], [1024, 768], [1366, 1024], [390, 844],
]
const browser = await (process.argv[2] === 'webkit'
  ? webkit.launch()
  : chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined }))

try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const tap = (selector) => page.locator(selector).first().tap()
  const mode = (name) => tap('.mode-select button:has-text("' + name + '")')
  const control = (name) => tap('.realism-controls button:has-text("' + name + '")')

  async function fit(selector, square = false) {
    await page.locator(selector).first().waitFor()
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(([width, height]) => innerWidth === width && innerHeight === height, [width, height])
      const problems = await page.evaluate(async ({ selector, square }) => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        const issues = []
        const root = document.documentElement
        if (root.scrollWidth > innerWidth + 1) issues.push('horizontal page overflow')
        const game = document.querySelector('.game-layout')
        if (game && root.scrollHeight > innerHeight + 1) issues.push('vertical game overflow')
        const rect = document.querySelector(selector).getBoundingClientRect()
        if (game && (rect.top < -1 || rect.bottom > innerHeight + 1)) issues.push('cropped game')
        if (rect.left < -1 || rect.right > innerWidth + 1 || !rect.width || !rect.height) issues.push('invalid bounds')
        if (square && Math.abs(rect.width - rect.height) > 1) issues.push('distorted board')
        if (document.querySelector('.realism-shell--immersive')) {
          const canvas = document.querySelector('.realism-shell canvas').getBoundingClientRect()
          if (Math.abs(canvas.width - innerWidth) > 1 || Math.abs(canvas.height - innerHeight) > 1) {
            issues.push('3D does not fill the viewport')
          }
        }
        return issues
      }, { selector, square })
      assert.deepEqual(problems, [], selector + ' at ' + width + 'x' + height + ' ' + problems.join(', '))
    }
  }

  await page.goto('http://localhost:5173/')
  await fit('.theme-grid')
  await mode('Learn')
  for (const tab of ['Openings', 'Endgames']) {
    await tap('.learn-home__tabs button:has-text("' + tab + '")')
    await tap('.lesson-card__actions button')
    await fit('.board-wrapper', true)
    await tap('.lesson__back')
  }

  await mode('Online')
  await fit('.online-lobby')
  await tap('.online-link-btn')
  await tap('[data-square=e2]')
  await tap('[data-square=e4]')
  await fit('.board-wrapper', true)
  await tap('[data-square=e7]')
  await tap('[data-square=e5]')
  assert.match(await page.locator('.move-list').innerText(), /e4\s*e5/)

  await mode('Vs Bot')
  await fit('.board-wrapper', true)
  await mode('Home')
  await tap('.realism-card__toggle')
  const controls = page.locator('.control-mode')
  assert.match(await controls.innerText(), /Auto/)
  await controls.tap()
  assert.match(await controls.innerText(), /Touch/)
  await controls.tap()
  await page.reload()
  assert.match(await controls.innerText(), /Mouse & keyboard/)
  await mode('Vs Bot')
  await page.locator('.realism-drag-caption').waitFor()
  await tap('.realism-settings__toggle')
  await controls.tap()
  assert.match(await controls.innerText(), /Auto/)
  await tap('.realism-settings__toggle')
  await page.locator('.touch-joystick').waitFor()
  await control('Sit')
  await page.locator('.touch-view').waitFor()
  await fit('.realism-shell canvas')
  // iPhone Safari may have no element fullscreen API. Keep the same scene
  // mounted while rotating, entering Immersive and restoring navigation.
  const original = await page.locator('.realism-shell canvas').elementHandle()
  await page.locator('.realism-shell').evaluate(el => {
    Object.defineProperty(el, 'requestFullscreen', { value: undefined })
    Object.defineProperty(el, 'webkitRequestFullscreen', { value: undefined })
  })
  await control('Immersive')
  assert.ok(await page.locator('.mode-select').isHidden())
  assert.ok(await page.locator('.realism-controls').isHidden())
  await fit('.realism-restore')
  assert.ok(await original.evaluate(el => el.isConnected))
  // Switching apps releases WebGL. Returning should keep the player seated
  // and the controls hidden, even though the canvas has to be recreated.
  const visibility = hidden => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await visibility(true)
  await page.locator('.realism-shell canvas').waitFor({ state: 'detached' })
  await visibility(false)
  await page.locator('.touch-view').waitFor()
  assert.ok(await page.locator('.mode-select').isHidden())
  assert.ok(await page.locator('.realism-controls').isHidden())
  await tap('.realism-restore')
  await page.locator('.mode-select').waitFor()
  await page.locator('.realism-controls').waitFor()
  await original.dispose()
  await control('Stand')
  await page.locator('.touch-joystick').waitFor()
  await page.locator('.realism-2d-board').waitFor()
  await control('Board')
  assert.equal(await page.locator('.realism-2d-board').count(), 0)
  await control('Board')
  await tap('.touch-board-size')
  assert.equal(await page.locator('.touch-board-size').innerText(), '−')
  await fit('.realism-2d-board__inner', true)
  await tap('[data-square=e2]')
  await tap('[data-square=e4]')
  await control('Game')
  await page.locator('.realism-fullscreen-overlay .move-list__row').waitFor()
  assert.match(await page.locator('.realism-fullscreen-overlay .move-list').innerText(), /e4/)
  await control('Radio')
  await fit('.realism-radio')
  await tap('.realism-settings__toggle')
  await fit('.realism-settings__panel')
  assert.deepEqual(errors, [])
  await page.close()

  // A large tablet with a trackpad can report a fine pointer and still
  // have a touchscreen. The room must use the full height in this case.
  const tablet = await browser.newPage({ viewport: { width: 1366, height: 1024 } })
  await tablet.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 })
  })
  await tablet.goto('http://localhost:5173/')
  await tablet.locator('.realism-card__toggle').click()
  await tablet.locator('.mode-select button:has-text("Vs Bot")').click()
  await tablet.locator('.touch-joystick').waitFor()
  const canvas = tablet.locator('.realism-shell canvas')
  await canvas.waitFor()
  const room = await canvas.boundingBox()
  assert.ok(room.width > 1000 && room.height > 700)
  console.log('Mobile layout and touch checks passed')
} finally {
  await browser.close()
}
