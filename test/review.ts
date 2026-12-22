// Ephemeral test accounts for local reviewers only. No .env, persistent DB or cloud keys.
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { build } from '../server/app.ts'
const admin = { email: 'admin@example.test', password: randomUUID() }
const fan = { email: 'fan@example.test', password: randomUUID() }
const check = process.argv.includes('--check')
delete process.env.GEMINI_API_KEY
const a = await build({
  database: 'memory://',
  secret: randomUUID(),
  interval: 2500,
  admin,
  model: !check,
})
try {
  const signup = await a.app.inject({
    method: 'POST',
    url: '/api/auth/signup',
    payload: { ...fan, name: 'Test Fan' },
  })
  assert.equal(signup.statusCode, 200)
  for (const account of [fan, admin]) {
    const res = await a.app.inject({ method: 'POST', url: '/api/auth/login', payload: account })
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().user.role, account === admin ? 'admin' : 'fan')
  }
  if (check) console.log('Isolated fan and admin logins verified')
  else {
    console.log(await a.app.listen({ host: '127.0.0.1', port: 3100 }))
    console.log('Temporary local logins. Close with Ctrl+C to discard all data.')
    for (const account of [fan, admin]) console.log(account.email, account.password)
    await new Promise<void>((resolve) => {
      process.once('SIGINT', () => resolve())
      process.once('SIGTERM', () => resolve())
    })
  }
} finally {
  await a.close()
}
