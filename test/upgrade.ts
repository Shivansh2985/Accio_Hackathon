import { build } from '../server/app.ts'
import { randomUUID } from 'node:crypto'
import { chromium, type Page } from 'playwright'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const admin = { email: 'admin@example.org', password: randomUUID() }
const a = await build({
  database: 'memory://',
  secret: randomUUID(),
  model: false,
  interval: 2500,
  admin,
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const base = await a.app.listen({ port: 0, host: '127.0.0.1' })
const page = await browser.newPage({ viewport: { width: 1360, height: 980 } })
const fan = await browser.newPage({ viewport: { width: 390, height: 844 } })
const errors: string[] = []
const folder = '.data/upgrade/'
mkdirSync(folder, { recursive: true })
for (const tab of [page, fan]) {
  await tab.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      value: Object.assign(new EventTarget(), {
        effectiveType: '4g',
        downlink: 10,
        rtt: 40,
        saveData: false,
      }),
    })
  })
  tab.setDefaultTimeout(8000)
  tab.on('pageerror', (e) => errors.push(e.message))
  tab.on('console', (m) => {
    if (m.text().includes('Banner not shown')) errors.push(m.text())
  })
  tab.on('response', (res) => {
    if (res.status() >= 400 && res.url().includes('/api/')) errors.push(res.status() + ' ' + res.url())
  })
}
const shot = async (tab: Page, name: string, fullPage = false) => {
  await tab.screenshot({ path: folder + name + '.png', fullPage })
  assert(
    await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' overflow',
  )
}
const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click()
try {
  await page.goto(base)
  await page.locator('.fixture .live').first().waitFor()
  assert.equal(await page.locator('.fixture[data-banner]').count(), 4)
  assert.equal(
    await page.locator('nav .current').evaluate((el) => getComputedStyle(el, '::after').content),
    'none',
  )
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true })
    window.dispatchEvent(e)
    if (e.defaultPrevented) throw Error('native install prompt suppressed')
  })
  await page.locator('html[data-scenery=on]').waitFor({ state: 'attached' })
  const pictures = await page
    .locator('.fixture')
    .evaluateAll((items) => items.map((i) => getComputedStyle(i).backgroundImage))
  assert.equal(new Set(pictures).size, 4)
  assert(pictures.every((x) => x.includes('-small.jpg')))
  await page.waitForTimeout(900)
  await shot(page, 'matches')
  await page.locator('.signin').click()
  await page.getByLabel('Email').fill(admin.email)
  await page.getByLabel('Password').fill(admin.password)
  await page.getByLabel('Password').press('Enter')
  await page.getByLabel('Scoring workspace').click()
  await page.getByText('New match', { exact: true }).click()
  await page.locator('.bannerChoices button').nth(3).click()
  const format = page.locator('.wizard select').first()
  for (const [v, n] of [
    ['ODI', '50'],
    ['Test', '90'],
    ['T20', '20'],
  ]) {
    await format.selectOption(v)
    assert.equal(await page.locator('.wizard input[type=number]').first().inputValue(), n)
  }
  await shot(page, 'create')
  await click('Continue')
  const first = page.locator('.squadGrid>.form').first()
  await first.getByRole('button', { name: 'Bowler', exact: true }).click()
  assert.equal(await first.locator('.rosterList button').count(), 5)
  await first.getByLabel('Search by team or player').fill('Bumrah')
  assert.equal(await first.locator('.teamPick option').count(), 2)
  await first.getByLabel('Search by team or player').fill('')
  await shot(page, 'players')
  await first.locator('.rosterList button').last().click()
  await first.locator('.rosterList button').nth(2).click()
  await first.locator('summary').click()
  await first.getByLabel('Short code').fill('A')
  await click('Continue')
  await page.getByRole('alert').filter({ hasText: '2–5' }).waitFor()
  await first.getByLabel('Short code').fill('IND')
  await click('Continue')
  assert.match(
    await page.getByLabel('Opening bowler', { exact: true }).locator('option').nth(1).innerText(),
    /Bowler/,
  )
  await click('Continue')
  // Drop the HTTP confirmation after commit. Retry must reach the original fixture.
  let committed = ''
  await page.route(
    '**/api/admin/matches',
    async (route) => {
      const response = await route.fetch()
      committed = (await response.json()).id
      await route.abort('failed')
    },
    { times: 1 },
  )
  await click('Publish match')
  await page.getByRole('alert').filter({ hasText: 'No confirmation' }).waitFor()
  await click('Publish match')
  await click('Start match')
  assert(page.url().endsWith('/score/' + committed))
  assert.equal((await a.db.query('select id from fixtures where not sample')).length, 1)
  await page.locator('.runs4:enabled').waitFor()
  const link = await page.locator('.console a').first().getAttribute('href')
  await fan.goto(base + '/' + link)
  await fan.locator('.hero[data-banner=violet] .badge', { hasText: 'Live' }).waitFor()
  await fan.locator('html[data-motion=on]').waitFor({ state: 'attached' })
  await fan.getByRole('button', { name: 'Match effects' }).click()
  await fan.locator('dialog').getByRole('button', { name: 'Wicket', exact: true }).click()
  await fan.locator('.matchBurst[data-preview=true][data-kind=wicket]').waitFor()
  await fan.locator('.matchBurst').waitFor({ state: 'detached' })
  await page.locator('.runs6').click()
  await fan.locator('.matchBurst[data-kind=six]').waitFor()
  await fan.waitForTimeout(200)
  await shot(fan, 'six')
  await fan.locator('.matchBurst').waitFor({ state: 'detached' })
  await click('Wicket')
  const modal = page.locator('dialog')
  await modal.locator('select').nth(1).selectOption('caught')
  await modal.getByLabel('Find Fielder').fill('Inglis')
  await modal.getByRole('button', { name: 'Josh Inglis', exact: true }).click()
  await shot(page, 'fielder')
  await click('Record delivery')
  await fan.locator('.latest p', { hasText: 'caught by Josh Inglis' }).waitFor()
  await fan.waitForTimeout(1550)
  await shot(fan, 'catch')
  await fan.locator('.tabs').getByRole('button', { name: 'Ask', exact: true }).click()
  await fan.getByLabel('Ask a question').fill('Who takes most wicket in a match?')
  await fan.getByLabel('Ask a question').press('Enter')
  await fan
    .locator('.answer')
    .filter({ hasText: /1 wicket in the match/ })
    .waitFor()
  await shot(fan, 'typed-question')
  await fan.locator('.tabs').getByRole('button', { name: 'Live', exact: true }).click()
  await click('Undo')
  await page.locator('.runs4:enabled').waitFor()
  await click('Wicket')
  await modal.locator('select').nth(1).selectOption('run out')
  await modal.getByLabel('Fielder', { exact: true }).selectOption('Travis Head')
  await click('Record delivery')
  await fan.locator('.latest p', { hasText: 'run out (Travis Head)' }).waitFor()
  await click('Undo')
  for (let i = 0; i < 5; i++) {
    await page.locator('.runs0:enabled').click()
    await page.locator('.console h1', { hasText: i === 4 ? '(1.0)' : '(0.' + (i + 2) + ')' }).waitFor()
  }
  const next = page.getByLabel('bowler', { exact: true })
  assert.match(await next.locator('option').nth(1).innerText(), /Bowler/)
  await next.selectOption('Adam Zampa')
  await click('Confirm players')
  await page.locator('.lineup').filter({ hasText: 'Adam Zampa' }).waitFor()
  console.log(
    'Desktop line, native PWA prompt, presets, 400 prevention, role filters, swaps, banners, burst, catch, run-out, bowler order passed',
  )
  // Explicitly synthetic visits for the isolated dashboard screenshots.
  await a.db.transaction(async (q) => {
    for (let i = 0; i < 54; i++) {
      const at = Date.now() - (i % 7) * 86400000 - ((i * i) % 22) * 3600000
      await q('insert into visits values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [
        randomUUID(),
        randomUUID(),
        ['sample-2', 'demo', 'sample-3', 'demo', 'home'][i % 5],
        ['Mobile', 'Desktop', 'Tablet', 'Mobile', 'Mobile'][i % 5],
        ['Direct', 'Referral', 'Internal'][i % 3],
        ['Asia', 'Europe', 'Asia', 'America'][i % 4],
        at - 1000 * (i + 10),
        at,
        (i % 4) + 1,
        0,
        false,
        i + 2,
      ])
    }
  })
  await page.getByText('Analytics', { exact: true }).click()
  await page.locator('.report .metrics').waitFor()
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot(page, 'analytics', true)
  await page.locator('.valueColumns').first().locator('button').nth(2).click()
  await page.getByText(/Selected ·/).waitFor()
  await page.getByLabel('Date range').selectOption('30')
  await page.locator('.valueColumns').first().locator('button').nth(29).waitFor()
  await page.setViewportSize({ width: 360, height: 780 })
  await shot(page, 'analytics-mobile', true)
  await page.getByLabel('Filter match').selectOption('sample-1')
  await page.locator('.report .metrics').waitFor()
  const download = page.waitForEvent('download')
  await click('Export JSON')
  const path = await (await download).path()
  const data = JSON.parse((await import('node:fs')).readFileSync(path!, 'utf8'))
  assert.equal(data.days, 30)
  assert.equal(data.match, 'sample-1')
  const lobby = await browser.newPage()
  await lobby.goto(base)
  await lobby.locator('a[href="' + link + '"]').waitFor()
  await page.locator('.workspaceNav').getByText('Matches', { exact: true }).click()
  await page.locator('.manageMatch .state.live').waitFor()
  await page.locator('.removeMatch').click()
  await shot(page, 'confirm-delete')
  await click('Cancel')
  await page.locator('.removeMatch').click()
  await click('Delete match')
  await page.getByText(/Deleted .*\./).waitFor()
  await fan.getByText('This match is no longer available.', { exact: false }).waitFor()
  await lobby.locator('a[href="' + link + '"]').waitFor({ state: 'detached', timeout: 5000 })
  assert.equal(
    await fan.evaluate((id) => JSON.parse(localStorage.getItem('fixture:' + id) || 'null'), committed),
    null,
  )
  await lobby.close()
  console.log(
    'Lost publish response, retry, typed wicket question, cancellation, deletion and removal on two open fan screens passed',
  )
  assert.deepEqual(errors, [])
  console.log(
    'Dashboard filters, interactive values, mobile width and JSON export passed. Zero API errors.',
  )
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-500))
  await page.screenshot({ path: folder + 'error.png' })
  throw e
} finally {
  await browser.close()
  await a.close()
}
