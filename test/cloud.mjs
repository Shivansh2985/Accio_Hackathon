import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
const { BASE, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
async function call(path, body, token, status = 200) {
  const r = await fetch(BASE + '/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  assert.equal(r.status, status, path)
  return r.json()
}
const samples = async () => (await call('schedule')).filter((m) => m.sample && m.id !== 'demo')
const initial = await samples()
assert.deepEqual(
  initial.map((m) => m.banner),
  ['sunset', 'seam', 'violet', 'seam', 'sunset'],
)
const { token } = await call('auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
const fan = (
  await call('auth/signup', { email: 'fan@example.test', name: 'Fan', password: crypto.randomUUID() })
).token
await call('admin/analytics', undefined, fan, 403)
await call('matches/demo/simulate', {}, fan, 403)
for (let i = 0; i < 90; i++) {
  const data = await call('admin/analytics?match=demo', undefined, token)
  if (data.logs.some((x) => x.provider === 'local' && x.outcome === 'ok')) {
    console.log('Cloud worker verified', data.logs.find((x) => x.provider === 'local').latency, 'ms')
    break
  }
  if (i % 10 === 0) console.log('Warming worker', i, data.logs[0]?.detail, data.logs[0]?.latency)
  if (i === 89) throw Error('No local AI selection')
  await wait(1000)
}
await call('matches/demo/chat', { text: 'Great shot!' }, fan)
await call('matches/demo/chat', { text: 'you idiot' }, fan, 422)
const result = await call('matches/demo/ask', { question: 'Who is the top scorer?' })
assert.match(result.answer, /top scorer/)
const { balls } = await call('matches/demo/balls?since=76')
assert(balls.some((x) => x.commentary.includes('\n')))
console.log('Cloud role, AI, chat, refusal of abuse, Ask and persisted commentary passed')

for (let i = 0; i < 20; i++) {
  const rooms = await samples()
  if (rooms.slice(0, 3).every((m, j) => m.version > initial[j].version)) break
  if (i === 19) throw Error('Extra simulations did not progress')
  await wait(1000)
}
console.log('Five banner samples and three independent simulations verified')
