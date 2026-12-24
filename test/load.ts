import WebSocket from 'ws'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const bases = process.argv.slice(2)
if (!bases.length) bases.push('http://127.0.0.1:3000')
const base = bases[0]
const get = async (path: string) => (await fetch(base + '/api/' + path)).json()
const samples = []
for (let i = 0; i < 6; i++) {
  const start = Date.now(),
    clock = await get('time'),
    end = Date.now()
  samples.push({ rtt: end - start, offset: (start + end) / 2 - clock.now })
}
const offset = samples.sort((a, b) => a.rtt - b.rtt)[0].offset
const first = (await get('matches/demo')).seq
let missed = 0,
  duplicates = 0,
  outOfOrder = 0,
  replayed = 0
const times: number[] = []
const timestamps = new Map<number, number>()
function fan(i: number) {
  let last = first,
    ws: WebSocket
  const seen = new Set<number>()
  function connect() {
    let live = false
    ws = new WebSocket(bases[i % bases.length].replace('http', 'ws') + '/ws?matchId=demo&since=' + last)
    ws.on('message', (raw) => {
      const b = JSON.parse(raw.toString())
      if (b.type === 'snapshot') live = true
      if (b.type !== 'ball') return
      timestamps.set(b.seq, b.timestamp)
      if (seen.has(b.seq)) duplicates++
      if (b.seq !== last + 1) outOfOrder++
      seen.add(b.seq)
      last = b.seq
      if (live) times.push(Date.now() - offset - b.timestamp)
      else replayed++
    })
  }
  connect()
  return { connect, close: () => ws.close(), seen }
}
const fans = Array.from({ length: 50 }, (_, i) => fan(i))
await wait(6000)
for (const f of fans.slice(0, 10)) f.close()
await wait(5700)
for (const f of fans.slice(0, 10)) f.connect()
await wait(8000)
const end = (await get('matches/demo')).seq
await wait(200)
for (const f of fans) {
  f.close()
  for (let i = first + 1; i <= end; i++) if (!f.seen.has(i)) missed++
}
times.sort((a, b) => a - b)
const gaps: number[] = []
for (let i = first + 2; i <= end; i++) gaps.push(timestamps.get(i)! - timestamps.get(i - 1)!)
const maxBallGapMs = Math.max(...gaps)
console.log({
  clients: fans.length,
  first,
  end,
  live: times.length,
  replayed,
  missed,
  duplicates,
  outOfOrder,
  maxBallGapMs,
  p95: times[Math.floor(times.length * 0.95)],
  max: times.at(-1),
  offset,
})
assert(
  end - first >= 6 &&
    maxBallGapMs <= 3000 &&
    times.length >= 200 &&
    replayed >= 10 &&
    missed + duplicates + outOfOrder === 0 &&
    times.at(-1)! < 1000,
)
