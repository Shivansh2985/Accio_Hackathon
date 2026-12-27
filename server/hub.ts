import type { Ball, State } from '../shared/game.ts'
import { pageBalls } from './history.ts'
import { wireBall } from '../shared/host.ts'
import { WebSocketServer, WebSocket } from 'ws'
import { createClient } from 'redis'
import type { Server } from 'node:http'
import type { Query } from './db.ts'
import { snapshot } from './db.ts'
import { randomUUID } from 'node:crypto'

export async function hub(server: Server, q: Query, redisUrl?: string) {
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 })
  const listeners = new Set<(event: any, text: string) => void>()
  const redis = redisUrl ? createClient({ url: redisUrl }) : null,
    sub = redis?.duplicate()
  const emit = (event: any, text = JSON.stringify(event)) => {
    for (const send of listeners) send(event, text)
  }
  const channel = 'krikbuzz:demo'
  for (const client of [redis, sub])
    if (client) {
      client.on('error', () => console.warn('Redis unavailable'))
      await client.connect()
    }
  if (sub) {
    await sub.subscribe(channel, (text) => emit(JSON.parse(text), text))
    sub.on('reconnecting', () => {
      for (const ws of wss.clients) ws.close(1012)
    })
  }
  // Serve short reconnects from committed broadcasts on a single node. Cold starts,
  // large gaps and Redis deployments still read the durable history.
  let current: State | undefined,
    expires = 0
  const recent = new Map<number, Ball>()
  function remember(event: any) {
    if ((event.matchId ?? 'demo') !== 'demo') return
    if (event.type === 'ball') {
      if (current && current.seq + 1 !== event.seq) recent.clear()
      recent.set(event.seq, event)
      if (recent.size > 256) recent.delete(recent.keys().next().value!)
    } else if (event.type === 'snapshot') {
      current = event.state
      expires = Date.now() + 3100
    } else if (event.type === 'commentary') {
      const b = recent.get(event.ballSeq)
      if (b) recent.set(b.seq, { ...b, commentary: event.text })
    } else if (event.type === 'summary') {
      expires = 0
    }
  }
  const publish = (event: any) => {
    if (redis) return redis.publish(channel, JSON.stringify(event))
    remember(event)
    emit(event)
  }
  // In-process sliding window, or the same window implemented atomically across hubs.
  const limits = new Map<string, number[]>()
  async function allow(key: string, max: number, window: number) {
    const now = Date.now()
    if (redis)
      return Boolean(
        await redis.eval(
          `
   redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ARGV[1])
   if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[2]) then return 0 end
   redis.call('ZADD',KEYS[1],ARGV[3],ARGV[4])
   redis.call('PEXPIRE',KEYS[1],ARGV[5])
   return 1`,
          {
            keys: ['krikbuzz:' + key],
            arguments: [String(now - window), String(max), String(now), randomUUID(), String(window)],
          },
        ),
      )
    const times = (limits.get(key) || []).filter((t) => t > now - window)
    if (times.length >= max) return false
    limits.set(key, [...times, now])
    return true
  }
  // Browsers hide protocol pings. A room heartbeat also detects half-open idle scorer connections.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients)
      if (ws.readyState === WebSocket.OPEN && !ws.bufferedAmount) ws.send('{"type":"heartbeat"}')
  }, 7500)
  const alive = new WeakSet<WebSocket>()
  const ping = setInterval(() => {
    for (const [key, v] of limits) if (v.at(-1)! < Date.now() - 60000) limits.delete(key)
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate()
        continue
      }
      alive.delete(ws)
      ws.ping()
    }
  }, 25000)
  server.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url || '/', 'http://local')
    const since = u.searchParams.get('since')
    const room = u.searchParams.get('matchId') || ''
    if (
      u.pathname !== '/ws' ||
      !/^(demo|lobby|sample-[1-5]|[0-9a-f-]{36})$/.test(room) ||
      (since !== null && (!/^\d+$/.test(since) || !Number.isSafeInteger(+since)))
    )
      return socket.destroy()
    wss.handleUpgrade(req, socket, head, (ws) => {
      alive.add(ws)
      ws.on('pong', () => alive.add(ws))
      ws.on('error', () => ws.terminate())
      let last = Number(since),
        buffering = true
      const queue: [any, string][] = []
      const send = (event: any, text: string) => {
        if (ws.readyState !== WebSocket.OPEN) return
        if (ws.bufferedAmount > 1024 * 1024) {
          ws.close(1013)
          return
        }
        if (event.type === 'ball') {
          if (event.seq <= last) return
          if (room === 'demo' && last && event.seq !== last + 1) {
            ws.close(1012)
            return
          }
          last = event.seq
        }
        ws.send(text)
      }
      const receive = (event: any, text: string) => {
        if ((event.matchId ?? 'demo') !== room) return
        if (buffering) queue.push([event, text])
        else send(event, text)
      }
      listeners.add(receive)
      ws.on('close', () => listeners.delete(receive))
      // Subscribe first, pin a watermark, then drain persisted history in bounded chunks.
      async function catchUp() {
        if (room !== 'demo') {
          const [fixture] =
            room === 'lobby'
              ? []
              : await q(
                  'SELECT id,version,setup,board,updated::float8 updated,sample FROM fixtures WHERE id=$1 AND NOT draft',
                  [room],
                )
          if (room !== 'lobby' && !fixture) {
            ws.close(1008, 'Unknown match')
            return
          }
          if (fixture && since !== null) {
            const balls = fixture.board.deliveries
            if (fixture.sample && last < (balls[0]?.id ?? 0) - 1) {
              while (ws.readyState === WebSocket.OPEN) {
                const past = await q(
                  'select detail from sample_archive where match_id=$1 and seq>$2 and seq<$3 order by seq limit 100',
                  [room, last, balls[0].id],
                )
                if (!past.length) break
                for (const row of past) {
                  const evt = wireBall(room, row.detail)
                  send(evt, JSON.stringify(evt))
                }
                while (ws.bufferedAmount > 256000 && ws.readyState === WebSocket.OPEN)
                  await new Promise((r) => setTimeout(r, 10))
              }
            }
            for (const d of balls)
              if (d.id > last) {
                const evt = wireBall(room, d)
                send(evt, JSON.stringify(evt))
                while (ws.bufferedAmount > 256000 && ws.readyState === WebSocket.OPEN)
                  await new Promise((r) => setTimeout(r, 10))
              }
          }
          ws.send(
            JSON.stringify({
              type: 'ready',
              fixture,
              version: fixture?.version,
              serverTime: Date.now(),
            }),
          )
          for (const item of queue)
            if (
              !fixture ||
              item[0].version > fixture.version ||
              ['line', 'chat', 'leaderboard'].includes(item[0].type)
            )
              send(...item)
          queue.length = 0
          buffering = false
          return
        }
        const state = current && Date.now() < expires ? current : await snapshot(q)
        if (since === null) last = Math.max(0, state.seq - 12)
        if (last > state.seq) {
          ws.close(1008, 'Invalid cursor')
          return
        }
        while (last < state.seq && ws.readyState === WebSocket.OPEN) {
          const end = Math.min(last + 256, state.seq)
          const cached: Ball[] = []
          for (let seq = last + 1; seq <= end; seq++) {
            const b = recent.get(seq)
            if (!b) break
            cached.push(b)
          }
          const rows = cached.length === end - last ? cached : await pageBalls(q, last, end)
          if (!rows.length) {
            ws.close(1012)
            return
          }
          for (const ball of rows) send(ball, JSON.stringify(ball))
          while (ws.bufferedAmount > 256000 && ws.readyState === WebSocket.OPEN)
            await new Promise((r) => setTimeout(r, 10))
        }
        ws.send(JSON.stringify({ type: 'snapshot', state, serverTime: Date.now() }))
        for (const item of queue) send(...item)
        queue.length = 0
        buffering = false
      }
      catchUp().catch(() => ws.close(1011))
    })
  })
  return {
    publish,
    count: () => wss.clients.size,
    allow,
    close: async () => {
      clearInterval(heartbeat)
      clearInterval(ping)
      for (const ws of wss.clients) ws.close(1012)
      wss.close()
      sub?.destroy()
      redis?.destroy()
    },
  }
}
