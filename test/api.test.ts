import { build } from '../server/app.ts'
import { snapshot } from '../server/db.ts'
import { nextOver } from '../shared/game.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as push from 'web-push'
import { randomUUID, randomBytes } from 'node:crypto'
import WebSocket from 'ws'
import { once } from 'node:events'
test(
  'HTTP + WebSocket contract, roles, locks, scoring, chat and restart',
  { timeout: 45000 },
  async () => {
    const cfg = {
      vapid: push.generateVAPIDKeys(),
      database: process.env.TEST_DATABASE_URL || 'memory://',
      secret: randomUUID(),
      interval: 0,
      model: false,
      redis: process.env.TEST_REDIS_URL,
      admin: { email: 'admin@example.org', password: randomUUID() },
    }
    const a = await build(cfg)
    const base = await a.app.listen({ host: '127.0.0.1', port: 0 })
    const path = '/api/matches/demo'
    const uuid = randomUUID(),
      fan = { email: uuid + '@example.org', password: 'password123', role: 'admin', name: 'Test Fan' }
    async function api(url: string, body?: any, token = '', status = 200) {
      const r = await fetch(base + (url.startsWith('/api') ? '' : path) + url, {
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(body),
        method: body ? 'POST' : 'GET',
      })
      const json = await r.json()
      assert.equal(r.status, status, JSON.stringify(json).slice(0, 200))
      return json
    }
    let b: typeof a | undefined
    try {
      assert.deepEqual(await api('/api/health'), { status: 'ok' })
      assert.equal((await api('/api/matches')).matches[0].id, 'demo')
      const { token, user } = await api('/api/auth/signup', fan)
      assert.equal(user.role, 'fan')
      assert(!user.password)
      await api('/api/auth/signup', fan, '', 409)
      await api('/api/auth/login', fan)
      await api('/api/auth/login', { ...fan, password: 'wrong-password' }, '', 401)
      await api('/simulate', {}, '', 401)
      await api('/simulate', {}, token, 403)
      const sub = {
        endpoint: 'https://fcm.googleapis.com/fcm/send/' + uuid,
        keys: {
          p256dh: push.generateVAPIDKeys().publicKey,
          auth: randomBytes(16).toString('base64url'),
        },
      }
      await api('/notifications', { ...sub, endpoint: 'https://example.org' }, '', 400)
      await api('/notifications', sub)
      assert.equal((await a.db.query('select * from subscriptions')).length, 1)
      await api('/notifications', { ...sub, remove: true })
      assert.equal((await a.db.query('select * from subscriptions')).length, 0)
      const admin = await api('/api/auth/login', cfg.admin)
      const last = await api('/simulate', {}, admin.token)
      const other = cfg.redis ? (b = await build(cfg)) : a
      const host = b ? await b.app.listen({ host: '127.0.0.1', port: 0 }) : base
      const ws = new WebSocket(host.replace('http', 'ws') + '/ws?matchId=demo&since=' + (last.seq - 3))
      const events: any[] = []
      ws.on('message', (raw) => events.push(JSON.parse(raw.toString())))
      await once(ws, 'open')
      await a.bowl(true, { bat: 0 })
      const balls = (await api('/balls?since=' + (last.seq - 3))).balls
      assert.equal(balls.length, 4)
      const pick = { ...nextOver(await snapshot(a.db.query)), bucket: '0-5' }
      const results = await Promise.all(
        [base, host].map((origin) =>
          fetch(origin + path + '/predictions', {
            method: 'POST',
            body: JSON.stringify(pick),
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          }),
        ),
      )
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
      for (let i = 0; i < 7; i++) {
        const ball = await a.bowl(true, { bat: 0 })
        if (ball!.over === pick.over && ball!.innings === pick.innings) break
      }
      await api('/predictions', pick, token, 409)
      for (let i = 0; i < 5; i++) await a.bowl(true, { bat: 0 })
      assert.equal((await api('/leaderboard')).leaderboard.find((f: any) => f.id === user.id).points, 10)
      await api('/chat', { text: 'you idiot' }, token, 422)
      for (let i = 0; i < 5; i++) await api('/chat', { text: 'Go team ' + i }, token)
      const blocked = await fetch(host + path + '/chat', {
        method: 'POST',
        body: JSON.stringify({ text: 'sixth' }),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      })
      assert.equal(blocked.status, 429)
      assert.match((await api('/ask', { question: 'Who is the top scorer?' })).answer, /runs/)
      await new Promise((r) => setTimeout(r, 100))
      assert.deepEqual(
        events
          .filter((e) => e.type === 'ball')
          .slice(0, 4)
          .map((e) => e.seq),
        balls.map((e: any) => e.seq),
      )
      assert.equal(events.filter((e) => e.type === 'chat').length, 5)
      assert(events.some((e) => e.type === 'leaderboard'))
      ws.close()
      if (b) {
        const before = await snapshot(other.db.query)
        await a.close()
        assert.equal((await b.bowl())!.seq, before.seq + 1)
      }
    } finally {
      if (b) await b.close()
      if (a.app.server.listening) await a.close()
    }
  },
)
