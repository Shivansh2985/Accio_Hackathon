import '../server/runtime-env.ts'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from '../server/app.ts'
import { emptySetup } from '../shared/host.ts'
import assert from 'node:assert/strict'
if (!process.env.GEMINI_API_KEY) throw Error('Configure GEMINI_API_KEY first')
const admin = { email: 'host@example.org', password: randomUUID() }
const a = await build({ database: 'memory://', secret: randomUUID(), admin, interval: 0, model: true })
try {
  const token = (await a.app.inject({ method: 'POST', url: '/api/auth/login', payload: admin })).json()
    .token
  const post = async (url: string, payload: object) => {
    const res = await a.app.inject({
      url,
      method: 'POST',
      payload,
      headers: { authorization: 'Bearer ' + token },
    })
    assert.equal(res.statusCode, 200)
    return res.json()
  }
  const path = '/api/admin/matches'
  const m = await post(path, {
    publish: true,
    setup: {
      ...emptySetup(),
      provider: 'gemini',
      title: 'Practice',
      venue: 'Park',
      date: new Date().toISOString(),
      tournament: 'Cup',
      size: 2,
      teams: [
        { name: 'North', code: 'NOR', players: ['Ann', 'Bea'] },
        { name: 'South', code: 'SOU', players: ['Em', 'Flo'] },
      ],
      openers: ['Ann', 'Bea'],
      bowler: 'Em',
    },
  })
  const record = (expected: number, cmd: object) =>
    post(path + '/' + m.id + '/events', { expected, key: randomUUID(), action: 'record', cmd })
  const live = await record(m.version, { kind: 'start' })
  const scored = await record(live.version, { kind: 'ball', bat: 4 })
  assert.equal(scored.board.periods[0].runs, 4)
  for (let i = 0; i < 85; i++) {
    const [line] = await a.db.query(
      'select source,body,latency,tokens,requested,detail,outcome,at::float8 as at from commentary c join ai_usage_logs u using (match_id,revision) where match_id=$1',
      [m.id],
    )
    if (line) {
      const logs = (
        await a.app.inject({
          url: '/api/admin/analytics?match=' + m.id,
          headers: { authorization: 'Bearer ' + token },
        })
      ).json().geminiLogs
      assert.equal(logs.length, 1)
      assert(!JSON.stringify(logs).includes(process.env.GEMINI_API_KEY!))
      console.log('Admin provider log', JSON.stringify(logs[0]))
      assert.match(line.body, /\n/)
      assert.equal(line.source, 'gemini')
      assert.match(line.body, /4\/0/)
      console.log('Synthetic hosted delivery verified', line)
      break
    }
    if (i === 84) throw Error('No verified commentary persisted')
    await sleep(100)
  }
} finally {
  await a.close()
}
