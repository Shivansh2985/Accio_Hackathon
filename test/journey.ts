import { build } from '../server/app.ts'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const a = await build({ database: 'memory://', secret: randomUUID(), interval: 2500, model: true })
try {
  const base = await a.app.listen({ host: '127.0.0.1', port: 0 })
  const child = spawn(process.execPath, ['test/browser.mjs'], {
    stdio: 'inherit',
    env: { ...process.env, BASE: base, JOURNEY: '1' },
  })
  const [status] = await once(child, 'exit')
  process.exitCode = status ?? 1
} finally {
  await a.close()
}
