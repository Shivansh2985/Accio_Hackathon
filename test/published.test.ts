import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import WebSocket from 'ws'
import assert from 'node:assert/strict'
import { build } from '../server/app.ts'
import { emptySetup, type Command } from '../shared/host.ts'
import { squads } from '../server/squads.ts'
import { askFixture } from '../server/fans.ts'
test(
  'published fan centre isolates chat, grounds answers, replays in order and rescores corrected overs',
  { timeout: 30000 },
  async () => {
    const admin = { email: randomUUID() + '@example.org', password: randomUUID() }
    const a = await build({
      database: process.env.TEST_DATABASE_URL || 'memory://',
      model: false,
      interval: 0,
      admin,
      secret: randomUUID(),
      redis: process.env.TEST_REDIS_URL,
    })
    const base = await a.app.listen({ host: '127.0.0.1', port: 0 })
    try {
      const call = async (path: string, payload?: object, token = '', expected = 200) => {
        const res = await a.app.inject({
          url: '/api/' + path,
          method: payload ? 'POST' : 'GET',
          payload,
          headers: token ? { authorization: 'Bearer ' + token } : {},
        })
        assert.equal(res.statusCode, expected, path + ' ' + res.body.slice(0, 200))
        return res.json()
      }
      const owner = (await call('auth/login', admin)).token
      const signup = async (name: string) =>
        (
          await call('auth/signup', {
            name,
            email: randomUUID() + '@example.org',
            password: randomUUID(),
          })
        ).token
      const alice = await signup('Alice'),
        bob = await signup('Bob')
      const setup = {
        ...emptySetup(),
        teams: [squads[0], squads[2]],
        title: 'Cup',
        venue: 'Park',
        tournament: 'Open',
        date: new Date().toISOString(),
        openers: squads[0].players.slice(0, 2),
        bowler: 'Adam Zampa',
        provider: 'template',
      }
      const create = async (publish = true) => call('admin/matches', { setup, publish }, owner)
      let f = await create()
      const path = 'matches/' + f.id + '/'
      const other = 'matches/' + (await create()).id + '/'
      const draft = 'matches/' + (await create(false)).id + '/'
      for (const r of ['chat', 'leaderboard', 'forecast', 'predictions'])
        await call(draft + r, undefined, alice, 404)
      await call(path + 'simulate', {}, alice, 403)
      const pick = { innings: 1, over: 1, bucket: '0-5' }
      await call(path + 'predictions', pick, '', 401)
      await call(path + 'predictions', pick, alice)
      await call(path + 'predictions', pick, alice, 409)
      await call(path + 'predictions', { ...pick, bucket: '6-10' }, bob)
      const event = async (cmd?: Command, action = 'record', target?: number) => {
        f = await call(
          'admin/' + path + 'events',
          { expected: f.version, action, target, cmd, key: randomUUID() },
          owner,
        )
      }
      await event({ kind: 'start' })
      await event({ kind: 'ball', extra: 'wd', extras: 1 })
      await call(path + 'predictions', pick, owner, 409)
      const cursor = f.version
      await event({ kind: 'ball', bat: 4 })
      const first = f.version
      await event({ kind: 'ball', bat: 0 })
      const ws = new WebSocket(base.replace('http', 'ws') + '/ws?matchId=' + f.id + '&since=' + cursor)
      const log: any[] = []
      ws.on('message', (msg) => log.push(JSON.parse(msg.toString())))
      await once(ws, 'open')
      await event({ kind: 'ball', bat: 0 })
      await call(path + 'chat', { text: 'you idiot' }, alice, 422)
      for (let i = 0; i < 5; i++) await call(path + 'chat', { text: 'Nice shot ' + i }, alice)
      await call(path + 'chat', { text: 'one more' }, alice, 429)
      assert.equal((await call(path + 'chat')).messages.length, 5)
      assert.equal((await call(other + 'chat')).messages.length, 0)
      for (let i = 0; i < 3; i++) await event({ kind: 'ball', bat: 0 })
      await sleep(80)
      const balls = (await call(path + 'balls?since=' + cursor)).balls
      assert.equal(balls.length, 6)
      assert.deepEqual(
        log.filter((x) => x.type === 'ball').map((x) => x.seq),
        balls.map((x: any) => x.seq),
      )
      assert.equal(log.filter((x) => x.type === 'chat').length, 5)
      assert(log.some((x) => x.type === 'leaderboard'))
      assert(
        balls.every(
          (x: any) =>
            x.type === 'ball' &&
            x.commentary.includes('Adam Zampa') &&
            x.commentary.includes('Abhishek Sharma'),
        ),
      )
      assert.equal((await call(path + 'forecast')).bucket, '0-5')
      assert.match(
        (await call(path + 'ask', { question: 'Who’s the top scorer?' })).answer,
        /Abhishek Sharma.*4 runs/,
      )
      assert.match(
        (await call(path + 'ask', { question: 'What will the lottery numbers be?' })).answer,
        /only answer/,
      )
      assert.doesNotMatch(await askFixture('current run rate?', f, async () => '999'), /999/)
      const scores = async () =>
        Object.fromEntries(
          (await call(path + 'leaderboard')).leaderboard.map((x: any) => [x.name, x.points]),
        )
      assert.deepEqual(await scores(), { Alice: 10, Bob: 3 })
      await event({ kind: 'ball', bat: 6 }, 'edit', first)
      assert.deepEqual(await scores(), { Alice: 3, Bob: 10 })
      await event(undefined, 'undo', 1)
      assert.deepEqual(await scores(), {})
      assert.equal((await call(other + 'leaderboard')).leaderboard.length, 0)
      await event({ kind: 'ball', out: 'caught', fielder: 'Josh Inglis' })
      assert.match((await call(path + 'ask', { question: 'Who took the catch?' })).answer, /Josh Inglis/)
      assert.match(f.board.deliveries.at(-1).text, /Adam Zampa.*Abhishek Sharma.*Josh Inglis/)
      for (const question of [
        'Who takes most wicket in a match?',
        'Who took the most wickets?',
        'Sabse jyada wicket kisne liye?',
        'How many wickets did Zampa take?',
      ])
        assert.match((await call(path + 'ask', { question })).answer, /Adam Zampa.*1 wicket/)
      assert.match(
        (await call(path + 'ask', { question: 'How many runs did Abhishek Sharma score?' })).answer,
        /Abhishek Sharma.*6 runs/,
      )
      await event(undefined, 'undo', 1)
      assert.match((await call(path + 'ask', { question: 'Most wickets?' })).answer, /No bowler/)
      ws.close()
    } finally {
      await a.close()
    }
  },
)
