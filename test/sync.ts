import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { build } from '../server/app.ts'
const runtime = await build({ database: 'memory://', interval: 0, model: false, secret: randomUUID() })
const browser = await chromium.launch({ channel: 'chrome' })
const problems: string[] = []
try {
  const url = await runtime.app.listen({ host: '127.0.0.1', port: 0 })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(4500)
  page.on('pageerror', (e) => problems.push(e.message))
  const rows = (await runtime.app.inject('/api/schedule')).json()
  const demo = rows.find((r: any) => r.id === 'demo')
  demo.version += 9000
  demo.scores = ['999/9 (19.5)', '']
  await page.addInitScript((rows) => {
    if (!localStorage.schedule) localStorage.schedule = JSON.stringify(rows)
    Object.defineProperty(navigator, 'connection', {
      value: Object.assign(new EventTarget(), { saveData: true, effectiveType: '3g', downlink: 1 }),
    })
  }, rows)
  await page.goto(url)
  const card = page.locator('a[href="#/match/demo"]')
  await card.locator('.state.live').waitFor()
  const check = async (label: string, pass: () => Promise<unknown>) => {
    try {
      await pass()
      console.log('PASS', label)
    } catch {
      problems.push(label)
      console.log('FAIL', label)
    }
  }
  const match = (b: any) => b.score.runs + '/' + b.score.wickets + ' (' + b.score.overs + ')'
  const score = async (b: any) =>
    card
      .locator('.fixtureRow')
      .nth(b.innings - 1)
      .getByText(match(b), { exact: true })
      .waitFor()
  let b = (await runtime.bowl(true, { bat: 4 }))!
  await check('cached high cursor replaced by live lobby', () => score(b))
  await check('small banner on constrained connection', async () =>
    assert((await card.evaluate((el) => getComputedStyle(el).backgroundImage)).includes('small.jpg')),
  )
  await page.screenshot({ path: '.data/sync-home.png', fullPage: true })
  await card.click()
  await page.locator('.latest[data-seq="' + b.seq + '"]').waitFor()
  await check('demo preview when full image disabled', async () =>
    assert(
      (await page.locator('.hero').evaluate((el) => getComputedStyle(el).backgroundImage)).includes(
        'small.jpg',
      ),
    ),
  )
  b = (await runtime.bowl(true, { bat: 6 }))!
  await page.locator('.latest[data-seq="' + b.seq + '"]').waitFor()
  await page.locator('.brand').click()
  await check('return from demo agrees with last ball', () => score(b))
  await page.routeWebSocket('**/ws?**', (socket) => socket.close())
  await page.reload()
  await card.waitFor()
  await page.waitForTimeout(450)
  b = (await runtime.bowl(true, { bat: 2 }))!
  await check('lobby refresh with blocked sockets', () => score(b))
  await card.click()
  await page.locator('.latest[data-seq="' + b.seq + '"]').waitFor()
  b = (await runtime.bowl(true, { bat: 1 }))!
  await check('match refresh with blocked sockets', () =>
    page.locator('.latest[data-seq="' + b.seq + '"]').waitFor(),
  )
  await page.screenshot({ path: '.data/sync-match.png' })
  assert.deepEqual(problems, [])
} finally {
  await browser.close()
  await runtime.close()
}
