import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  const page = await context.newPage()
  const logs = []
  page.on('pageerror', (err) => logs.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('ERR_INTERNET_DISCONNECTED')) logs.push(m.text())
  })
  page.setDefaultTimeout(9000)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const shot = async (name) => page.screenshot({ path: '.data/' + name + '.png' })
  await page.goto((process.env.BASE || 'http://127.0.0.1:3000') + '/#/match/demo')
  await page.locator('.badge').getByText('Live').waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    await navigator.serviceWorker.ready
  })
  await shot('desktop')
  await page.setViewportSize({ width: 360, height: 830 })
  await shot('mobile')
  for (const tab of ['Scorecard', 'Predict', 'Fan chat', 'Ask', 'Live']) {
    await button(tab).click()
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      tab + ' overflow',
    )
  }
  await button('Ask').click()
  await button('Who’s the top scorer?').click()
  await page.locator('.answer').filter({ hasText: 'top scorer' }).waitFor()
  console.log(await page.locator('.answer').textContent())
  await page.getByLabel('Ask a question').fill('Who will win?')
  await page.getByLabel('Ask a question').press('Enter')
  await page.locator('.answer').filter({ hasText: "can't answer" }).waitFor()
  await button('Scorecard').click()
  await context.setOffline(true)
  await page.reload()
  await page.getByText('Offline', { exact: true }).waitFor()
  await button('Scorecard').click()
  assert((await page.locator('.stats table').count()) >= 2)
  const team = page.getByLabel('Batting team')
  for (const name of ['Australia', 'India']) {
    await team.selectOption({ label: name })
    await page.locator('.cardtitle,.live .empty').filter({ hasText: name }).first().waitFor()
  }
  await team.selectOption('')
  console.log('Offline scorecard and team switching ok')
  await context.setOffline(false)
  await page.locator('.badge').getByText('Live').waitFor()
  if (process.env.JOURNEY) {
    await button('Sign in').click()
    await page.getByText('New here? Create account').click()
    const email = randomUUID() + '@example.org',
      password = randomUUID()
    await page.getByLabel('Display name').fill('Test Fan')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await button('Create account').click()
    await button('Predict').click()
    await page.locator('.options button').first().click()
    await page.getByText('Prediction locked').waitFor()
    await button('Fan chat').click()
    await page.getByLabel('Chat message').fill('Great shot!')
    await button('Send message').click()
    await page.locator('.message').first().filter({ hasText: 'Great shot!' }).waitFor()
    await button('Test Fan').click()
    await button('Sign out').click()
    await page.locator('header .signin').click()
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByLabel('Password').press('Enter')
    await button('Test Fan').waitFor()
    console.log('Account, prediction, chat and login ok')
  }
  console.log('Browser errors:', logs)
  assert(!logs.length)
} finally {
  await browser.close()
}
