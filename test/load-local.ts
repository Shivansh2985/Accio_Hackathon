import { build } from '../server/app.ts'
import { randomUUID } from 'node:crypto'
const a = await build({ database: 'memory://', interval: 2500, secret: randomUUID(), model: true })
try {
  const url = await a.app.listen({ host: '127.0.0.1', port: 0 })
  process.argv = [...process.argv.slice(0, 2), url]
  await import('./load.ts')
} finally {
  await a.close()
}
