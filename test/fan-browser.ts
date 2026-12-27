import { build } from '../server/app.ts'
import { randomUUID } from 'node:crypto'
import { chromium, type Page } from 'playwright'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { squads } from '../server/squads.ts'
import { emptySetup } from '../shared/host.ts'

const admin = { email: 'admin@example.org', password: randomUUID() }
const a = await build({ database: 'memory://', secret: randomUUID(), model: true, interval: 0, admin })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const dir = '.data/fans/'
mkdirSync(dir, { recursive: true })
try {
  const base = await a.app.listen({ port: 0, host: '127.0.0.1' })
  const post = async (url: string, payload: object, token = '') => {
    const res = await a.app.inject({
      method: 'POST',
      url: '/api/' + url,
      payload,
      headers: token ? { authorization: 'Bearer ' + token } : {},
    })
    assert.equal(res.statusCode, 200, url)
    return res.json()
  }
  const account = await post('auth/login', admin)
  const owner = account.token
  const auth = await post('auth/signup', {
    name: 'Meera',
    email: 'fan@example.org',
    password: randomUUID(),
  })
  let f = await post(
    'admin/matches',
    {
      publish: true,
      setup: {
        ...emptySetup(),
        title: 'India v Australia',
        venue: 'Mumbai',
        tournament: 'Summer Cup',
        date: new Date().toISOString(),
        teams: [squads[0], squads[2]],
        openers: squads[0].players.slice(0, 2),
        bowler: 'Adam Zampa',
        provider: 'local',
      },
    },
    owner,
  )
  const event = async (cmd: object) => {
    f = await post(
      'admin/matches/' + f.id + '/events',
      { action: 'record', cmd, expected: f.version, key: randomUUID() },
      owner,
    )
  }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const guest = await browser.newPage({ viewport: { width: 1300, height: 900 } })
  await page.addInitScript((s) => localStorage.setItem('session', JSON.stringify(s)), auth)
  const errors: string[] = []
  const nav = (tab: Page, name: string) =>
    tab.locator('.tabs').getByRole('button', { name, exact: true }).click()
  const shot = async (tab: Page, name: string) => {
    await tab.evaluate(() => window.scrollTo(0, 0))
    await tab.screenshot({ path: dir + name + '.png', animations: 'disabled', fullPage: true })
    assert(
      await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name + ' overflow',
    )
  }
  for (const t of [page, guest]) {
    t.on('pageerror', (e) => errors.push(e.message))
    t.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    })
    t.setDefaultTimeout(8000)
    await t.goto(base + '/#/match/' + f.id)
    await t.locator('.hero .badge', { hasText: 'Upcoming' }).waitFor()
  }
  if (process.env.REQUIRE_LOCAL_AI) {
    for (let i = 0; i < 100; i++) {
      const status = (
        await a.app.inject({ url: '/api/admin', headers: { authorization: 'Bearer ' + owner } })
      ).json()
      if (status.health.ai === 'ready') break
      if (i === 99) throw Error('Model unavailable')
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
  }
  await nav(page, 'Predict')
  await page.locator('.options button').first().click()
  await page.getByText('Prediction locked').waitFor()
  await event({ kind: 'start' })
  await event({ kind: 'ball', bat: 4 })
  await page
    .locator('.latest p')
    .filter({ hasText: /Abhishek Sharma.*Adam Zampa/ })
    .waitFor()
  await page.getByText(/Estimate only/).waitFor()
  console.log('Forecast', await page.locator('.forecast').textContent())
  await shot(page, 'predict')
  await nav(page, 'Ask')
  await page.getByText('Who’s the top scorer?').click()
  await page
    .locator('.answer')
    .filter({ hasText: /Abhishek Sharma.*4 runs/ })
    .waitFor()
  await shot(page, 'ask')
  for (const t of [guest, page]) await nav(t, 'Fan chat')
  await page.getByLabel('Chat message').fill('What a start!')
  await page.getByLabel('Send message').click()
  await guest.getByText('What a start!').waitFor()
  await shot(guest, 'chat')
  await nav(page, 'Scorecard')
  const team = page.getByLabel('Batting team')
  await team.selectOption('1')
  await page.getByText('Australia have yet to bat.').waitFor()
  await team.selectOption('0')
  await page.locator('.stats table').first().getByText('Abhishek Sharma').waitFor()
  await shot(page, 'team')
  await nav(page, 'Predict')
  await page.locator('.predict .points').click()
  for (let i = 0; i < 4; i++) await event({ kind: 'ball', bat: 0 })
  await event({ kind: 'ball', out: 'caught', fielder: 'Josh Inglis' })
  await page
    .locator('.ranking')
    .filter({ hasText: /Meera.*10 pts/ })
    .waitFor()
  await page
    .locator('.latest p')
    .filter({ hasText: /Adam Zampa.*Abhishek Sharma.*Josh Inglis/ })
    .waitFor()
  await page.waitForFunction(() => document.querySelector('.latest p')?.textContent?.includes('\n'))
  await shot(page, 'leaderboard')
  // Let the bounded worker finish even when the scorer sent five deliveries in a burst.
  for (let i = 0; i < 60; i++) {
    const rows = await a.db.query('select provider,outcome from ai_usage_logs where match_id=$1', [f.id])
    if (rows.length === 6) {
      console.log(
        'Hosted commentary attempts',
        rows.length,
        'model selections',
        rows.filter((r) => r.provider === 'local' && r.outcome === 'ok').length,
      )
      if (process.env.REQUIRE_LOCAL_AI)
        assert(rows.some((r) => r.provider === 'local' && r.outcome === 'ok'))
      break
    }
    if (i === 59) throw Error('Commentary did not finish in time')
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  await guest.addInitScript((s) => localStorage.setItem('session', JSON.stringify(s)), account)
  await guest.goto(base + '/?review=1#/admin/analytics')
  await guest.getByLabel('Commentary provider').selectOption('all')
  await guest.locator('.logRow').nth(5).waitFor()
  await guest.locator('.providerLogs').screenshot({ path: dir + 'providers.png' })
  await guest.getByLabel('Commentary provider').selectOption('gemini')
  await guest.getByText('No matching commentary jobs yet.').waitFor()
  console.log('Second-line catch and admin provider filters verified')
  assert.deepEqual(errors, [])
  console.log(
    'Published fixture Chrome 390px and 1300px passed. Match-specific prediction lock, forecast, grounded Ask, two-client chat, team dropdown, named catch and live 10 points. No page or HTTP errors.',
  )
} finally {
  await browser.close()
  await a.close()
}
