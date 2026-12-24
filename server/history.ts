import { gzipSync, gunzipSync } from 'node:zlib'
import type { Query, DB } from './db.ts'
import type { Ball } from '../shared/game.ts'

// Blocks are immutable. The newest 512+ rows remain directly writable by commentary jobs.
export const blockSize = 512
export async function compact(db: DB, head: number) {
  return db.transaction(async (tx) => {
    if (db.postgres) await tx('SELECT pg_advisory_xact_lock(946104)')
    const rows = await tx('select ball from balls where seq<=$1 order by seq limit 512', [
      head - blockSize,
    ])
    if (rows.length !== blockSize) return false
    const first = rows[0].ball.seq,
      last = rows.at(-1)!.ball.seq
    if (last - first + 1 !== blockSize) throw Error('Unexpected archive gap')
    const payload = gzipSync(JSON.stringify(rows.map((r) => r.ball)), { level: 4 })
    await tx('insert into ball_blocks(first_seq,last_seq,payload) values($1,$2,$3)', [
      first,
      last,
      payload,
    ])
    await tx('delete from balls where seq between $1 and $2', [first, last])
    return true
  })
}

// Read compressed blocks and the hot tail in a single statement so rollover cannot hide a row.
export async function pageBalls(q: Query, since: number, end: number): Promise<Ball[]> {
  const high = Math.min(end, since + blockSize)
  const rows = await q(
    `select first_seq as seq,payload,null::jsonb as ball from ball_blocks where last_seq>$1 and first_seq<=$2
    union all select seq,null::bytea,ball from balls where seq>$1 and seq<=$2 order by seq`,
    [since, high],
  )
  return rows.flatMap(({ payload, ball }) =>
    ball
      ? [ball]
      : (JSON.parse(gunzipSync(payload).toString()) as Ball[]).filter(
          (b) => b.seq > since && b.seq <= high,
        ),
  )
}
export async function* streamBalls(q: Query, since: number, end: number) {
  let separator = ''
  yield '{"balls":['
  while (since < end) {
    const rows = await pageBalls(q, since, end)
    if (!rows.length) throw Error('Delivery history unavailable')
    yield separator + JSON.stringify(rows).slice(1, -1)
    separator = ','
    since = rows.at(-1)!.seq
  }
  yield ']}'
}
