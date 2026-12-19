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
  await mode('Vs Bot')
  await control('Sit')
  await page.locator('.touch-view').waitFor()
  await fit('.realism-shell canvas')
  await control('Board')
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
  console.log('Mobile layout and touch checks passed')
} finally {
  await browser.close()
}
