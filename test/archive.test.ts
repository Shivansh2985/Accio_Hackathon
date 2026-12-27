import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import WebSocket from 'ws'
import { build } from '../server/app.ts'
import { initial, applyBall, simulate } from '../shared/game.ts'
import { compact, archiveSample } from '../server/history.ts'
import { demoOptions, CommentaryQueue } from '../server/commentary.ts'

test(
  'compressed archive, HTTP pagination and socket replay agree across the hot boundary',
  { timeout: 30000 },
  async () => {
    // Isolate the history test from existing contract suites, including on shared PostgreSQL.
    const a = await build({ database: 'memory://', interval: 0, secret: randomUUID(), model: false })
    const base = await a.app.listen({ host: '127.0.0.1', port: 0 })
    try {
      let s = initial()
      const data: ReturnType<typeof applyBall>['ball'][] = []
      for (let i = 0; i < 1100; i++) {
        const { ball, state } = applyBall(s, simulate(s))
        s = state
        ball.commentary = demoOptions(ball)[0]
        data.push(ball)
      }
      await a.db.transaction(async (q) => {
        await q('delete from balls')
        await q(
          "insert into balls select (b->>'seq')::bigint,b from jsonb_array_elements($1::jsonb) b",
          [JSON.stringify(data)],
        )
        await q("update matches set state=$1 where id='demo'", [JSON.stringify(s)])
      })
      assert(await compact(a.db, 1100))
      assert.equal(await compact(a.db, 1100), false)
      const [{ bytes }] = await a.db.query('select octet_length(payload) bytes from ball_blocks')
      console.log('Archive sample · 512 deliveries', bytes, 'bytes')
      const http = async (since: number, before = 1101) =>
        (await a.app.inject('/api/matches/demo/balls?since=' + since + '&before=' + before)).json().balls
      assert.deepEqual(await http(0), JSON.parse(JSON.stringify(data)))
      assert.deepEqual(await http(505, 521), JSON.parse(JSON.stringify(data.slice(505, 520))))
      const ws = new WebSocket(base.replace('http', 'ws') + '/ws?matchId=demo&since=504')
      const seq: number[] = []
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString())
        if (msg.type === 'ball') seq.push(msg.seq)
        if (msg.type === 'snapshot') ws.close()
      })
      await once(ws, 'close')
      assert.deepEqual(
        seq,
        data.slice(504).map((x) => x.seq),
      )
    } finally {
      await a.close()
    }
  },
)

test('bounded commentary work, named dismissal, illegal ball explanation', async () => {
  const b = applyBall(initial(), { bat: 0, wicket: 'caught', fielder: 'Travis Head' }).ball
  assert(
    demoOptions(b).every(
      (x) =>
        x.includes('Travis Head') && x.includes(b.striker) && x.includes(b.bowler) && x.includes('\n'),
    ),
  )
  const wd = applyBall(initial(), { bat: 0, extra: 'wd', extras: 1 }).ball
  assert(demoOptions(wd).every((x) => x.includes('Wide') && x.includes('1/0')))
  const queue = new CommentaryQueue(1, 1)
  let resume!: () => void
  const p = new Promise<void>((r) => (resume = r))
  assert(queue.enqueue(() => p))
  assert(queue.enqueue(() => p))
  assert.equal(
    queue.enqueue(() => p),
    false,
  )
  resume()
  await queue.close()
  assert.equal(
    queue.enqueue(() => p),
    false,
  )
})

test(
  'banner migration and sample replay across legacy rows, compressed loops and the current board',
  { timeout: 30000 },
  async () => {
    const a = await build({ database: 'memory://', interval: 0, secret: randomUUID(), model: false })
    try {
      const base = await a.app.listen({ host: '127.0.0.1', port: 0 })
      const schedule = (await a.app.inject('/api/schedule')).json()
      assert.deepEqual(
        schedule.filter((s: any) => s.sample && s.id !== 'demo').map((s: any) => s.banner),
        ['sunset', 'seam', 'violet', 'seam', 'sunset'],
      )
      const [{ board }] = await a.db.query("select board from fixtures where id='sample-1'")
      const original = board.deliveries[0]
      await a.db.transaction(async (q) => {
        await q("insert into sample_archive values('sample-1',1,$1)", [JSON.stringify(original)])
        for (const start of [2, 302])
          await archiveSample(
            q,
            'sample-1',
            Array.from({ length: 300 }, (_, i) => ({ ...original, id: start + i })),
          )
        board.deliveries = [{ ...original, id: 602 }]
        await q("update fixtures set board=$1 where id='sample-1'", [JSON.stringify(board)])
      })
      const { balls } = (await a.app.inject('/api/matches/sample-1/balls?since=0')).json()
      assert.deepEqual(
        balls.map((b: any) => b.seq),
        Array.from({ length: 602 }, (_, i) => i + 1),
      )
      const ws = new WebSocket(base.replace('http', 'ws') + '/ws?matchId=sample-1&since=299')
      const seq: number[] = []
      ws.on('message', (raw) => {
        const m = JSON.parse(raw.toString())
        if (m.type === 'ball') seq.push(m.seq)
        if (m.type === 'ready') ws.close()
      })
      await once(ws, 'close')
      assert.deepEqual(
        seq,
        balls.slice(299).map((b: any) => b.seq),
      )
    } finally {
      await a.close()
    }
  },
)
