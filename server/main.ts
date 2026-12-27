import './runtime-env.ts'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import * as push from 'web-push'
import { build } from './app.ts'
const env = process.env
if (env.COMPACT_CLOUD === 'true' && !/^postgres(ql)?:/.test(env.DATABASE_URL || ''))
  throw Error('Cloud mode requires persistent PostgreSQL')
if (env.PG_CA_BASE64 && /[?&]ssl/i.test(env.DATABASE_URL || ''))
  throw Error('Remove ssl parameters from DATABASE_URL when using PG_CA_BASE64')
// Hosted instances have a read-only root and receive stable secrets at runtime.
function runtimeKeys() {
  if (env.JWT_SECRET && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY)
    return {
      secret: env.JWT_SECRET,
      vapid: { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
    }
  if (env.COMPACT_CLOUD === 'true') {
    if (!env.JWT_SECRET) throw Error('Missing cloud signing secret')
    return { secret: env.JWT_SECRET, vapid: push.generateVAPIDKeys() }
  }
  mkdirSync('.data', { recursive: true })
  const file = '.data/keys.json'
  if (!existsSync(file))
    writeFileSync(
      file,
      JSON.stringify({ secret: randomBytes(48).toString('hex'), vapid: push.generateVAPIDKeys() }),
      { mode: 0o600, flag: 'wx' },
    )
  return JSON.parse(readFileSync(file, 'utf8'))
}
const keys = runtimeKeys()
if (env.DATABASE_URL && !env.JWT_SECRET) throw Error('Set a shared JWT_SECRET for Postgres')
if (env.JWT_SECRET && env.JWT_SECRET.length < 32)
  throw Error('JWT_SECRET must contain at least 32 characters')
const interval = Number(env.SIM_INTERVAL_MS || 2500)
if (interval < 100 || interval > 2800 || !Number.isInteger(interval))
  throw Error('Use SIM_INTERVAL_MS between 100 and 2800')
const runtime = await build({
  database: env.DATABASE_URL || '.data/pg',
  secret: env.JWT_SECRET || keys.secret,
  interval,
  redis: env.REDIS_URL,
  model: env.AI_DISABLED !== 'true',
  admin:
    env.ADMIN_EMAIL && env.ADMIN_PASSWORD
      ? { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD }
      : undefined,
  vapid:
    env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY
      ? { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY }
      : keys.vapid,
})
console.log(await runtime.app.listen({ port: Number(env.PORT || 3000), host: env.HOST || '127.0.0.1' }))
for (const event of ['SIGINT', 'SIGTERM'])
  process.once(event, async () => {
    await runtime.close()
    process.exit(0)
  })
