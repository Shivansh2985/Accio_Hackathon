import { chromium, type Page } from 'playwright'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { build } from '../server/app.ts'
import { mkdirSync } from 'node:fs'
const admin = { email: 'owner@example.com', password: randomUUID() }
const app = await build({
  database: 'memory://',
  secret: randomUUID(),
  admin,
  interval: 2500,
  model: false,
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors: string[] = []
const base = await app.app.listen({ host: '127.0.0.1', port: 0 })
const page = await browser.newPage({ viewport: { width: 390, height: 840 } })
const fan = await browser.newPage({ viewport: { width: 360, height: 780 } })
mkdirSync('.data', { recursive: true })
const shot = async (p: Page, n: string) => {
  await p.screenshot({ path: '.data/' + n + '.png' })
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ' overflow')
}
for (const p of [page, fan]) {
  p.setDefaultTimeout(6500)
  p.on('pageerror', (e) => errors.push(e.message))
}
async function checkScorecard(p: Page, label: string) {
  const tabs = p.locator('.tabs')
  await tabs.getByRole('button', { name: 'Live', exact: true, pressed: true }).waitFor()
  const menu = p.getByRole('group', { name: 'Scorecard sections' })
  assert.equal(await menu.count(), 0)
  await p.getByLabel('Filter commentary').waitFor()
  assert.equal(await p.locator('.pinned').evaluate((el) => getComputedStyle(el).position), 'sticky')
  await shot(p, label + '-live')
  await p.getByRole('button', { name: 'Expand player stats' }).click()
  await p.getByRole('dialog', { name: 'Player stats' }).getByRole('table', { name: 'Batting' }).waitFor()
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({ state: 'detached' })
  await tabs.getByRole('button', { name: 'Scorecard', exact: true }).click()
  const labels = ['Figures', 'Overs', 'Partnerships', 'Statistics', 'Playing XI', 'Match info']
  assert.deepEqual(await menu.locator('button').allTextContents(), labels)
  assert(
    await menu.evaluate(
      (el) =>
        el.scrollWidth > el.clientWidth &&
        new Set(Array.from(el.children, (c) => c.getBoundingClientRect().top)).size === 1,
    ),
  )
  await p.getByLabel('Batting team').waitFor()
  await menu.getByText('Overs', { exact: true }).click()
  await p.getByRole('heading', { name: 'Runs by over' }).waitFor()
  await menu.getByText('Partnerships', { exact: true }).click()
  await p.getByRole('heading', { name: 'Partnerships' }).waitFor()
  // Exercise an actual horizontal touch gesture before Playwright can auto-scroll to Match info.
  const client = await p.context().newCDPSession(p)
  const box = (await menu.boundingBox())!
  const touch = (x: number) => [{ x: box.x + x, y: box.y + box.height / 2 }]
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: touch(box.width - 10),
  })
  for (let x = box.width - 30; x > 0; x -= 28)
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touch(x) })
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await client.detach()
  await p.waitForFunction(() => document.querySelector('.scoreMenu')!.scrollLeft > 50)
  await menu.getByText('Match info', { exact: true }).click()
  await tabs.getByText('Live', { exact: true }).click()
  assert.equal(await menu.count(), 0)
  await tabs.getByText('Scorecard', { exact: true }).click()
  await menu.getByRole('button', { name: 'Match info', pressed: true }).waitFor()
  assert(await menu.evaluate((el) => el.scrollLeft > 0))
  await shot(p, label + '-menu')
}
try {
  await page.addInitScript(() => {
    const perf = ((window as any).metrics = { lcp: 0, cls: 0 })
    new PerformanceObserver((list) => {
      perf.lcp = list.getEntries().at(-1)?.startTime ?? 0
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as any[]) if (!e.hadRecentInput) perf.cls += e.value
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await page.goto(base)
  await page.locator('.fixture .live').first().waitFor()
  assert((await page.locator('.fixtures a').count()) >= 4)
  await page.waitForTimeout(700)
  await shot(page, 'home')
  console.log('Chrome local 390x840 first view', await page.evaluate(() => (window as any).metrics))
  await page.locator('.fixture[href="#/match/demo"]').click()
  await checkScorecard(page, 'demo')
  await page.getByText('Statistics', { exact: true }).click()
  await page.locator('.plot').first().waitFor()
  await page.locator('.brand').click()
  await page.locator('.fixture .live').first().waitFor()
  await page.getByLabel('Switch theme').click()
  await shot(page, 'dark')
  await page.getByLabel('Switch theme').click()
  await page.getByLabel('Search teams').fill('jaipur')
  assert.equal(await page.locator('.fixtures a').count(), 1)
  await page.locator('.fixtures a').click()
  await page.locator('.pinned .latest').waitFor()
  await checkScorecard(page, 'sample')
  await page.getByText('Statistics', { exact: true }).click()
  await page.locator('.plot').first().waitFor()
  await shot(page, 'chart')
  await page.locator('.brand').click()
  await page.locator('.signin').click()
  await page.getByLabel('Email').fill(admin.email)
  await page.getByLabel('Password').fill(admin.password)
  await page.getByLabel('Password').press('Enter')
  await page.getByLabel('Scoring workspace').click()
  await page.getByText('New match', { exact: true }).click()
  const field = (label: string) => page.getByLabel(label, { exact: true })
  await field('Match title').fill('North vs South')
  await page.locator('input[list=cups]').fill('Park League')
  await field('Venue').fill('Central Park')
  await field('Start time (local)').fill('2027-02-15T16:00')
  await field('Players per side').fill('3')
  await page.locator('.wizard select').first().selectOption('Gully')
  await page.getByText('Continue', { exact: true }).click()
  for (const i of [0, 1]) {
    await page.locator('.squadGrid summary').nth(i).click()
    await field('Team name')
      .nth(i)
      .fill(i ? 'South' : 'North')
    await field('Short code')
      .nth(i)
      .fill(i ? 'SOU' : 'NOR')
    await page
      .locator('.wizard textarea')
      .nth(i)
      .fill(i ? 'Em\nFlo\nGin' : 'Ann\nBea\nCat')
  }
  await shot(page, 'squads')
  await page.getByText('Continue', { exact: true }).click()
  await page.locator('.wizard select').nth(2).selectOption('Ann')
  await page.locator('.wizard select').nth(3).selectOption('Bea')
  await page.locator('.wizard select').nth(4).selectOption('Em')
  await page.getByText('Continue', { exact: true }).click()
  await page.getByText('Publish match', { exact: true }).click()
  await page.getByText('Start match', { exact: true }).click()
  await page.locator('.runs4:enabled').waitFor()
  const publicLink = (await page.locator('.console a').first().getAttribute('href'))!
  await fan.goto(base + '/' + publicLink)
  await fan.locator('.hero .badge', { hasText: 'Live' }).waitFor()
  await page.context().setOffline(true)
  await page.getByText('Offline · scoring disabled', { exact: true }).waitFor()
  assert(await page.locator('.runs4').isDisabled())
  await page.context().setOffline(false)
  await page.locator('.runs4:enabled').waitFor()
  await page.locator('.runs4').click()
  await fan.locator('.latest p', { hasText: 'Four' }).waitFor()
  await page.locator('.runs6').click()
  await fan.locator('.latest p', { hasText: 'Six' }).waitFor()
  await page.locator('.console h1', { hasText: '10/0' }).waitFor()
  await page.locator('.runs4:enabled').waitFor()
  await shot(page, 'scoring')
  await shot(fan, 'spectator')
  await checkScorecard(fan, 'published')
  await fan.locator('.tabs').getByText('Live', { exact: true }).click()
  await page.getByText('Undo', { exact: true }).click()
  await fan.locator('.latest p', { hasText: 'Four' }).waitFor()
  await page.getByText('Edit last', { exact: true }).click()
  await field('Bat runs').fill('2')
  await page.getByText('Apply correction', { exact: true }).click()
  await fan.locator('.latest p', { hasText: '2 runs' }).waitFor()
  await fan.context().setOffline(true)
  await fan.locator('.hero .badge', { hasText: 'Offline' }).waitFor()
  await fan.reload()
  await fan.locator('.hero .badge', { hasText: 'Offline' }).waitFor()
  await fan.locator('.latest p', { hasText: '2 runs' }).waitFor()
  await page.locator('.runs6').click()
  await page.locator('.console h1', { hasText: '8/0' }).waitFor()
  await fan.context().setOffline(false)
  await fan.locator('.latest p', { hasText: 'Six' }).waitFor()
  await fan.locator('.team.active', { hasText: '8/0' }).waitFor()
  await page.getByText('Analytics', { exact: true }).click()
  await page.locator('.metrics').first().waitFor()
  await shot(page, 'analytics')
  await fan.setViewportSize({ width: 320, height: 720 })
  for (const [id, status] of [
    ['sample-4', 'Upcoming'],
    ['sample-5', 'Completed'],
  ]) {
    await fan.goto(base + '/#/match/' + id)
    await fan.locator('.badge', { hasText: status }).waitFor()
    await shot(fan, id + '-narrow')
    await fan.locator('.tabs').getByText('Scorecard', { exact: true }).click()
    await fan.getByLabel('Batting team').waitFor()
    await fan.locator('.scoreMenu').getByText('Playing XI').click()
    await fan.locator('.sheet ol').first().waitFor()
    await shot(fan, id + '-teams')
  }
  console.log(
    'Sliding scorecard, touch swipe, player dialogs and tab restoration verified on the main demo, a sample and a published match. Scheduled and completed layouts passed at 320px.',
  )
  assert.deepEqual(errors, [])
  console.log(
    'Discovery, theme, hosted score, undo, correction, offline catch-up, analytics and mobile widths passed',
  )
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(0, 800))
  await page.screenshot({ path: '.data/issue.png' })
  throw e
} finally {
  await browser.close()
  await app.close()
}
