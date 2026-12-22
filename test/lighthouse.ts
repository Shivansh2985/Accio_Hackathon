import { build } from '../server/app.ts'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdirSync, readFileSync } from 'node:fs'
const run = promisify(execFile)
mkdirSync('.data', { recursive: true })
const a = await build({ database: 'memory://', secret: randomUUID(), model: false, interval: 2500 })
try {
  const url = await a.app.listen({ host: '127.0.0.1', port: 0 })
  const file = '.data/lighthouse.json'
  await run(
    'npx',
    [
      '--yes',
      'lighthouse@12.8.2',
      url,
      '--chrome-flags=--headless --disable-gpu',
      '--quiet',
      '--only-categories=performance,accessibility',
      '--output=json',
      '--output-path=' + file,
    ],
    { timeout: 155000 },
  )
  const r = JSON.parse(readFileSync(file, 'utf8'))
  console.log('Mobile localhost', r.categories.performance.score, r.categories.accessibility.score)
  for (const id of ['largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time'])
    console.log(id, r.audits[id].displayValue)
  console.log(
    'Accessibility checks needing review',
    r.categories.accessibility.auditRefs
      .filter((x: any) => r.audits[x.id].score === 0)
      .map((x: any) => x.id),
  )
} finally {
  await a.close()
}
