import { chromium } from 'playwright'

const URL = process.env.SHOOT_URL || 'http://localhost:5185/'
const OUT = process.env.SHOOT_OUT || '/private/tmp/claude-501/s/572698938389/scratchpad/monster-shots/shot'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })

const consoleMsgs = []
page.on('console', (msg) => consoleMsgs.push(`[${msg.type()}] ${msg.text()}`))
page.on('pageerror', (err) => consoleMsgs.push(`[pageerror] ${err.message}`))

await page.goto(URL, { waitUntil: 'networkidle' })

// Enable Realism Mode from the home screen.
await page.getByRole('button', { name: /Realism Mode: Off/i }).click()
await page.screenshot({ path: `${OUT}-1-home-enabled.png` })

// Go to Vs Bot.
await page.getByRole('button', { name: 'Vs Bot', exact: true }).click()
await page.waitForTimeout(3000)
await page.screenshot({ path: `${OUT}-2-vsbot-realism.png` })

// Click into the scene to engage pointer lock / walk mode, then wait for
// the room + bot to settle, and take a few more frames.
const canvas = page.locator('canvas').first()
await canvas.click({ position: { x: 640, y: 400 } }).catch(() => {})
await page.waitForTimeout(1500)
await page.screenshot({ path: `${OUT}-3-after-click.png` })
await page.waitForTimeout(1500)
await page.screenshot({ path: `${OUT}-4-settled.png` })

console.log('--- console/page messages ---')
for (const m of consoleMsgs) console.log(m)
console.log('--- total messages:', consoleMsgs.length)

await browser.close()
