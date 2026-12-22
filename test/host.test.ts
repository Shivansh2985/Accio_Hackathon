import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import WebSocket from 'ws'
import { build } from '../server/app.ts'
import { emptySetup, type Setup, type Command, type Entry, type Fixture } from '../shared/host.ts'
import { project, validate } from '../server/scoring.ts'
import { gemini, writeComment } from '../server/writer.ts'
import { setTimeout as wait } from 'node:timers/promises'
const config: Setup = {
  ...emptySetup(),
  title: 'North vs South',
  tournament: 'Park League',
  date: new Date().toISOString(),
  venue: 'Park',
  format: 'Gully',
  overs: 1,
  size: 3,
  teams: [
    { name: 'North', code: 'NOR', players: ['Ann', 'Bea', 'Cat', 'Di'] },
    { name: 'South', code: 'SOU', players: ['Em', 'Flo', 'Gin', 'Hal'] },
  ],
  openers: ['Ann', 'Bea'],
  bowler: 'Em',
}
const start: Command = { kind: 'start' }
const ball = (bat = 0, more: Partial<Command> = {}): Command => ({ kind: 'ball', bat, ...more })
const dead = ball(0, { out: 'bowled' })
const over = Array(6).fill(ball())
function replay(commands: Command[], setup = config) {
  const events: Entry[] = [start, ...commands].map((cmd, i) => ({ id: i + 1, at: i + 1, cmd }))
  return project(setup, events)
}
test('wides, no-ball run-out, free hit, strike and over-end wicket', () => {
  validate(config)
  const wd = ball(0, { extra: 'wd', extras: 1 })
  const nb = ball(1, { extra: 'nb', extras: 1, out: 'run out', nonStriker: true })
  const b = replay([wd, wd, nb])
  const p = b.periods[0]
  assert.equal(p.runs, 4)
  assert.equal(p.lost, 1)
  assert.equal(p.free, true)
  assert.equal(p.balls, 0)
  assert.equal(p.bowl[0].wickets, 0)
  assert.equal(p.striker, '')
  assert.throws(() => replay([nb, { kind: 'select', striker: 'Cat' }, dead]))
  const end = replay([...over.slice(0, 5), dead], { ...config, overs: 2 }).periods[0]
  assert.equal(end.striker, 'Bea')
  assert.equal(end.partner, '')
  assert.equal(end.bowler, '')
  assert.throws(() => replay([ball(4, { extra: 'wd', extras: 1 })]))
})
test('all out, tie, super over, early chase, interruption and Test declarations', () => {
  const tie = replay([dead, { kind: 'select', striker: 'Cat' }, dead, ...over])
  assert(tie.tied)
  const win = replay([
    dead,
    { kind: 'select', striker: 'Cat' },
    dead,
    ...over,
    { kind: 'super' },
    ...over,
    ball(1),
  ])
  assert.match(win.deliveries.at(-1)!.text, /NOR/)
  assert.equal(win.periods.length, 4)
  assert.match(win.result, /North won/)
  const chase = replay([...over, { kind: 'pause' }, { kind: 'resume' }, ball(4)])
  assert.equal(chase.status, 'completed')
  assert.match(chase.result, /South won/)
  assert.equal(
    replay([{ kind: 'declare' }, { kind: 'forfeit' }, { kind: 'declare' }, ball(1)], {
      ...config,
      format: 'Test',
    }).status,
    'completed',
  )
  assert.throws(() => replay([{ kind: 'pause' }, ball(1)]))
  const r = replay([ball(2), ...over.slice(1), { kind: 'target', amount: 6 }, ball(4)])
  assert.equal(r.status, 'live')
  assert.equal(r.periods[1].target, 6)
})
test('bowler changes, substitutions, overthrows, penalties, byes and retirement', () => {
  const c = { ...config, overs: 10 }
  assert.throws(() => replay([ball(1), { kind: 'select', bowler: 'Gin' }], c))
  assert.throws(() => replay([...over, { kind: 'select', bowler: 'Em' }], c))
  assert.throws(() => replay([ball(1), { kind: 'select', striker: 'Cat' }], c))
  const p = replay(
    [
      { kind: 'substitute', who: 'Ann', replacement: 'Di' },
      ball(0, { extra: 'lb', extras: 2 }),
      ball(2, { overthrows: 4 }),
      { kind: 'penalty', amount: 5 },
      ball(0, { out: 'retired hurt' }),
      { kind: 'select', striker: 'Cat' },
    ],
    c,
  ).periods[0]
  assert.deepEqual([p.runs, p.lost, p.balls, p.bowl[0].runs, p.striker], [13, 0, 2, 6, 'Cat'])
  assert.equal(p.bat[0].fours, 0)
  assert.equal(p.bat[0].name, 'Di')
  assert.throws(() => replay([{ kind: 'substitute', who: 'Ann', replacement: 'Hal' }], c))
})
test('Gemini accepts only valid choices and retry is bounded', async () => {
  let calls = 0
  const mock = async () => {
    calls++
    return Response.json({
      candidates: [{ content: { parts: [{ text: '0' }] } }],
      usageMetadata: { totalTokenCount: 15 },
    })
  }
  assert.deepEqual(await gemini('test', 'hello', ['verified'], mock as typeof fetch), {
    text: 'verified',
    tokens: 15,
  })
  assert.equal(
    await gemini('test', 'hello', ['verified'], (async () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: 'invented score' }] } }],
      })) as typeof fetch),
    undefined,
  )
  await gemini('test', 'hello', ['verified'], (async () => {
    calls++
    return new Response('', { status: 503 })
  }) as typeof fetch)
  assert.equal(calls, 3)
  await gemini('test', 'hello', ['verified'], (async () => {
    calls++
    return new Response('', { status: 429 })
  }) as typeof fetch)
  assert.equal(await gemini('test', 'hello', ['verified'], mock as typeof fetch), undefined)
  assert.equal(calls, 4)
})
test(
  'draft isolation, match roles, conflicting commands, correction replay, late AI and metrics',
  { timeout: 35000 },
  async () => {
    const admin = { email: 'owner@example.com', password: randomUUID() }
    const a = await build({
      database: process.env.TEST_DATABASE_URL || 'memory://',
      secret: randomUUID(),
      interval: 0,
      model: false,
      admin,
    })
    const base = await a.app.listen({ port: 0, host: '127.0.0.1' })
    let token = ''
    async function req(path: string, body?: object, status = 200, auth = token) {
      const res = await a.app.inject({
        method: body ? 'POST' : 'GET',
        url: '/api/' + path,
        headers: auth ? { authorization: 'Bearer ' + auth } : {},
        payload: body,
      })
      assert.equal(res.statusCode, status, res.body.slice(0, 250))
      return res.json()
    }
    try {
      const user = { name: 'Scorer', email: randomUUID() + '@example.org', password: randomUUID() }
      const fan = (await req('auth/signup', user)).token
      token = (await req('auth/login', admin)).token
      const schedule = await req('schedule')
      assert(schedule.filter((v: any) => v.status === 'live').length >= 4)
      await req('admin/matches', { setup: config, publish: true }, 403, fan)
      const draft = await req('admin/matches', { setup: emptySetup(), publish: false })
      const path = 'admin/matches/' + draft.id
      await req('matches/' + draft.id, undefined, 404)
      const m = await req('admin/matches', { setup: config, id: draft.id, expected: 1, publish: true })
      const other = await req('admin/matches', { setup: { ...config, title: 'Other' }, publish: true })
      await req(path + '/members', { email: user.email, role: 'scorer' })
      await req('admin/matches/' + other.id, undefined, 403, fan)
      await req('admin/analytics', undefined, 403, fan)
      assert.deepEqual(await req('matches/' + m.id + '/head-to-head'), [])
      const sock = new WebSocket(base.replace('http', 'ws') + '/ws?matchId=' + m.id)
      const events: any[] = []
      sock.on('message', (x) => events.push(JSON.parse(x.toString())))
      await once(sock, 'open')
      const record = (expected: number, cmd: Command) => ({
        cmd,
        expected,
        key: randomUUID(),
        action: 'record',
      })
      const post = (body: any, status = 200) => req(path + '/events', body, status, fan)
      const begin = record(m.version, start)
      const first = await post(begin)
      await post(record(first.version, { kind: 'abandon' }), 403)
      assert.equal((await post(begin)).version, first.version)
      await post({ ...begin, cmd: ball(1) }, 409)
      const simultaneous = await Promise.all(
        [1, 2].map(() =>
          a.app.inject({
            url: '/api/' + path + '/events',
            method: 'POST',
            payload: record(first.version, ball(2)),
            headers: { authorization: 'Bearer ' + fan },
          }),
        ),
      )
      assert.deepEqual(simultaneous.map((v) => v.statusCode).sort(), [200, 409])
      const second = await post(record(first.version + 1, ball(4, { note: 'Scorer call' })))
      const corrected = await post({
        expected: second.version,
        cmd: ball(1),
        action: 'edit',
        target: first.version + 1,
        key: randomUUID(),
      })
      assert.equal(corrected.board.periods[0].runs, 5)
      assert.equal(corrected.board.deliveries[1].striker, 'Bea')
      assert.equal(corrected.board.deliveries[1].text, 'Scorer call')
      let release!: (x: string) => void
      const pending = writeComment(
        a.db,
        {
          publish: () => {
            throw new Error('Stale commentary sent')
          },
        } as any,
        {
          ready: () => true,
          choose: () =>
            new Promise<string>((r) => {
              release = r
            }),
        },
        corrected,
        corrected.board.deliveries[0],
      )
      const undone = await post({
        expected: corrected.version,
        action: 'undo',
        target: 2,
        key: randomUUID(),
      })
      release(corrected.board.deliveries[0].text)
      await pending
      assert.equal(undone.board.periods[0].runs, 0)
      assert.equal(undone.board.deliveries.length, 0)
      assert.equal((await req('matches/' + m.id)).board.deliveries.length, 0)
      await wait(80)
      assert(events.some((v) => v.action === 'undo'))
      assert(events.every((e) => !e.matchId || e.matchId === m.id))
      sock.close()
      await req(path + '/members', { email: user.email, role: 'viewer' })
      await post(record(undone.version, ball(2)), 403)
      const report = await req('admin/analytics')
      assert(report.system.Corrections >= 2)
    } finally {
      await a.close()
    }
  },
)
