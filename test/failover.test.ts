import { build } from '../server/app.ts'
import { snapshot } from '../server/db.ts'
import { randomUUID } from 'node:crypto'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

test('disk restart resumes from exact cursor and stored state', { timeout: 25000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'krikbuzz-test-'))
  const cfg = { database: join(dir, 'db'), secret: randomUUID(), interval: 0, model: false }
  const a = await build(cfg)
  const before = await a.bowl(true, { bat: 4 })
  await a.close()
  const b = await build(cfg)
  try {
    const state = await snapshot(b.db.query)
    assert.equal(state.seq, before!.seq)
    assert.equal(state.cards.at(-1)!.runs, before!.score.runs)
    assert.equal((await b.bowl())!.seq, before!.seq + 1)
  } finally {
    await b.close()
  }
})
test(
  'two automatic simulators, no duplicate ticks, surviving instance keeps bowling',
  { skip: !process.env.TEST_REDIS_URL, timeout: 20000 },
  async () => {
    const cfg = {
      database: process.env.TEST_DATABASE_URL!,
      secret: randomUUID(),
      interval: 500,
      redis: process.env.TEST_REDIS_URL,
      model: false,
    }
    const a = await build(cfg),
      b = await build(cfg)
    const first = (await snapshot(a.db.query)).seq
    await wait(2200)
    await a.close()
    const halfway = (await snapshot(b.db.query)).seq
    try {
      await wait(2100)
      const end = (await snapshot(b.db.query)).seq
      assert(halfway - first >= 3 && end - halfway >= 3)
      const rows = await b.db.query('SELECT ball FROM balls WHERE seq>$1 ORDER BY seq', [first])
      for (let i = 1; i < rows.length; i++) {
        const gap = rows[i].ball.timestamp - rows[i - 1].ball.timestamp
        assert(gap >= 500 && gap < 1000, 'gap ' + gap)
        assert.equal(rows[i].ball.seq, rows[i - 1].ball.seq + 1)
      }
    } finally {
      await b.close()
    }
  },
)
