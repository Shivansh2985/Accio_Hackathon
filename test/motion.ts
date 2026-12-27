import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { lines } from '../server/ai.ts'
import { build } from '../server/app.ts'
import { initial, applyBall, type Outcome } from '../shared/game.ts'

const server = await build({ database: 'memory://', interval: 0, secret: randomUUID(), model: false })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const url = await server.app.listen({ host: '127.0.0.1', port: 0 })
  // Start two batters on 48 and 96 so every celebration can be exercised deterministically.
  let s = initial()
  await server.db.transaction(async (q) => {
    await q('DELETE FROM balls')
    for (const bat of [6, 6, 2, 6, 0, 6, 0, 0].flatMap((n, i) =>
      Array.from({ length: 6 }, (_, j) => (i === 5 && j > 3 ? 0 : n)),
    )) {
      const { state, ball } = applyBall(s, { bat })
      s = state
      ball.commentary = lines(ball)[ball.seq % 3]
      await q('INSERT INTO balls VALUES($1,$2)', [ball.seq, JSON.stringify(ball)])
    }
    await q("UPDATE matches SET state=$1 WHERE id='demo'", [JSON.stringify(s)])
  })
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(5000)
  let stadium = 0
  page.on('request', (r) => {
    if (r.url().endsWith('stadium.jpg')) stadium++
  })
  await page.addInitScript(() => {
    const hints = Object.assign(new EventTarget(), {
      saveData: true,
      effectiveType: '4g',
      downlink: 8,
      rtt: 60,
    })
    Object.defineProperty(navigator, 'connection', { value: hints })
  })
  async function conditions(hints: Record<string, unknown>) {
    await page.evaluate((h) => {
      const info = Object.assign((navigator as any).connection, h)
      info.dispatchEvent(new Event('change'))
    }, hints)
  }
  const live = () => page.locator('.badge', { hasText: 'Live' }).waitFor()
  const motion = (on: boolean) =>
    page.locator('html[data-motion=' + (on ? 'on' : 'off') + ']').waitFor({ state: 'attached' })
  await page.goto(url + '/#/match/demo')
  await live()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    await document.fonts.ready
  })
  await motion(false)
  assert.equal(stadium, 0)
  await conditions({ saveData: false })
  await motion(true)
  const feed = page.locator('.history')
  const latest = page.locator('.latest')
  const shot = async (name: string) => {
    await page.screenshot({ path: '.data/' + name + '.png' })
  }
  async function delivery(input: Outcome, kind: string, effect: boolean) {
    await wait(590)
    const b = (await server.bowl(true, input))!
    await page.locator('.latest[data-seq="' + b.seq + '"]').waitFor()
    assert.equal(await latest.getAttribute('data-event'), kind)
    assert.equal(await latest.locator('p').textContent(), b.commentary)
    assert.equal(
      await page.locator('.active strong').textContent(),
      b.score.runs + '/' + b.score.wickets,
    )
    const animated = await latest.evaluate((el) => el.getAnimations({ subtree: true }).length)
    assert.equal(animated > 0, effect, kind + ' ' + animated + ' animations')
    if (effect && ['four', 'six', 'wicket'].includes(kind))
      await page.locator('.matchBurst[data-kind="' + kind + '"]:not([data-preview])').waitFor()
    console.log('Delivery', b.seq, kind, 'animations', animated)
  }
  assert.equal(await feed.locator('article').count(), 23)
  await feed.locator('.more').click()
  await feed.locator('[data-ball="1"]').waitFor()
  assert.equal(await feed.locator('article').count(), 47)
  await feed.evaluate((el) => (el.scrollTop = 228))
  await page.locator('.jump').waitFor()
  const read = () =>
    feed.evaluate((el) => [el.scrollTop, el.firstElementChild?.getAttribute('data-ball')])
  const before = await read()
  await delivery({ bat: 4 }, 'fifty', true)
  await delivery({ bat: 6 }, 'six', true)
  assert.deepEqual(await read(), before)
  assert.match(await page.locator('.jump').innerText(), /2 new/)
  await shot('sticky')
  await page.locator('.jump').click()
  assert.equal((await read())[0], 0)
  await delivery({ bat: 4 }, 'four', true)
  const wicket: Outcome = { bat: 0, wicket: 'caught' }
  await delivery(wicket, 'wicket', true)
  await delivery(wicket, 'wicket', true)
  await delivery(wicket, 'hat-trick', true)
  await delivery({ bat: 4 }, 'hundred', true)
  await conditions({ effectiveType: '3g' })
  await motion(true)
  await delivery({ bat: 6 }, 'six', true)
  assert.equal(await page.locator('.matchBurst .spray i').count(), 12)
  const burst = page.locator('.matchBurst')
  await burst.waitFor({ state: 'detached' })
  const settings = page.getByRole('button', { name: 'Match effects' })
  const choose = (name: string) =>
    page.locator('dialog').getByRole('button', { name, exact: true }).click()
  await settings.click()
  await choose('Full')
  const seq = await latest.getAttribute('data-seq')
  await choose('Four')
  await page.locator('.matchBurst[data-preview=true][data-kind=four]').waitFor()
  assert.equal(await page.locator('.matchBurst .spray i').count(), 40)
  await burst.waitFor({ state: 'detached' })
  assert.equal(await latest.getAttribute('data-seq'), seq)
  await settings.click()
  await choose('Off')
  await motion(false)
  await choose('Auto')
  await choose('Close')
  await conditions({ effectiveType: '4g' })
  await motion(true)
  assert.equal(await latest.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await motion(false)
  await delivery({ bat: 4 }, 'four', false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await motion(true)
  await context.setOffline(true)
  await page.locator('.badge', { hasText: 'Offline' }).waitFor()
  for (let i = 0; i < 6; i++) await server.bowl(true, wicket)
  await context.setOffline(false)
  await live()
  await motion(true)
  assert.equal(await latest.getAttribute('data-seq'), '63')
  assert.equal(await latest.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await delivery(wicket, 'innings', true)
  await delivery({ bat: 6 }, 'six', true)
  for (const [width, height] of [
    [360, 740],
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 1024],
    [1024, 768],
    [1400, 900],
  ]) {
    await page.setViewportSize({ width, height })
    const layout = await page.evaluate(() => {
      return {
        width: document.documentElement.scrollWidth,
        score: document.querySelector('.scores')!.getBoundingClientRect().bottom,
        latest: document.querySelector('.latest')!.getBoundingClientRect().bottom,
        feed: document.querySelector('.history')!.getBoundingClientRect().height,
        viewport: innerHeight,
      }
    })
    console.log(width, layout)
    assert(await page.locator('.badge').isVisible())
    assert(layout.width <= width && layout.latest <= height && layout.feed >= 100)
    if (width === 320 || width === 390 || width === 568) await shot('live-' + width)
  }
  await page.setViewportSize({ width: 360, height: 740 })
  await page.locator('.players').click()
  await page.locator('dialog .stats').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Scorecard', exact: true }).click()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  assert(await page.locator('.pinned').evaluate((el) => Math.abs(el.getBoundingClientRect().top) < 1))
  await page.getByRole('button', { name: 'Live', exact: true }).click()
  for (let i = 0; i < 9; i++) {
    await wait(535)
    await server.bowl(true, wicket)
  }
  await delivery(wicket, 'win', true)
  assert.deepEqual(errors, [])
  console.log('Motion, reading position, offline replay and layout checks passed')
} finally {
  await browser.close()
  await server.close()
}
