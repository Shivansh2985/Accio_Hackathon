import { demoListing, type Listing } from '../shared/host'
import { DeliveryTiming, useConditions } from './network'
import { useEffect, useState } from 'react'
import type { Ball, State, Leader, Chat, Fan } from '../shared/game'
export type Session = { user: Fan; token: string }
export type Centre = { state: State; balls: Ball[]; chats: Chat[]; leaders: Leader[]; key?: string }
export const root = '/api/matches/demo'
export async function api(
  path: string,
  body?: object,
  session?: Session | null,
  method = body ? 'POST' : 'GET',
) {
  const res = await fetch(path.startsWith('/api') ? path : root + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(session ? { Authorization: 'Bearer ' + session.token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(path === '/api/admin/matches' ? 25000 : 8000),
  })
  const data = await res.json()
  if (!res.ok) {
    if (res.status === 401 && session) window.dispatchEvent(new Event('expired'))
    throw Object.assign(Error(data.error?.message || 'Request failed.'), { status: res.status })
  }
  return data
}
export function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
export function save(key: string, x: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(x))
  } catch {
    /* Private browsing can disable persistence. */
  }
}
export function forgetFixture(id: string) {
  save('fixture:' + id, null)
  const rows = read('schedule')
  if (Array.isArray(rows))
    save(
      'schedule',
      rows.filter((m) => m.id !== id),
    )
}
export function useLive() {
  const [data, set] = useState<Centre | null>(() => {
    const cached: Centre | null = read('centre')
    const recent = read('schedule')?.find((x: Listing) => x.id === 'demo')
    return navigator.onLine && recent && cached && recent.version > cached.state.seq ? null : cached
  })
  const [status, setStatus] = useState('Connecting')
  const [slow, setSlow] = useState(false)
  const [freshSeq, mark] = useState<number | null>(null)
  const { quiet, limited, effects } = useConditions()
  const motion = status === 'Live' && !quiet
  useEffect(() => {
    if (!motion) mark(null)
    document.documentElement.dataset.motion = motion ? 'on' : 'off'
    document.documentElement.dataset.effects = effects
    document.documentElement.dataset.scenery = status === 'Live' && !limited && !slow ? 'on' : 'off'
  }, [motion, limited, slow, status, effects])
  // Coalesce disk writes so rendering scores is never gated on localStorage.
  useEffect(() => {
    if (!data) return
    const persist = () => save('centre', { ...data, balls: data.balls.slice(0, 48) })
    const timer = window.setTimeout(persist, 100)
    window.addEventListener('pagehide', persist)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pagehide', persist)
    }
  }, [data])
  useEffect(() => {
    let disposed = false,
      ws: WebSocket | undefined,
      retry = 0,
      timer: number,
      watchdog: number
    let current: Centre | null = read('centre')
    const update = (fresh: Centre) => {
      if (disposed) return
      current = fresh
      set(fresh)
    }
    const reconnect = () => {
      if (disposed) return
      clearTimeout(timer)
      clearTimeout(watchdog)
      mark(null)
      setStatus(!navigator.onLine ? 'Offline' : current ? 'Reconnecting' : 'Unavailable')
      if (navigator.onLine)
        timer = window.setTimeout(connect, Math.min(10000, 500 * 2 ** retry++) + Math.random() * 350)
    }
    const backup = window.setInterval(async () => {
      if (
        disposed ||
        connecting ||
        !navigator.onLine ||
        document.hidden ||
        ws?.readyState === WebSocket.OPEN
      )
        return
      try {
        const fresh: Centre = await api('/centre?limit=24')
        if (
          !disposed &&
          (!ws || ws.readyState !== 1) &&
          (!current || fresh.state.seq >= current.state.seq)
        )
          update(fresh)
      } catch {
        /* reconnect owns retry */
      }
    }, 2500)
    let connecting = false
    async function connect() {
      if (disposed || connecting) return
      clearTimeout(timer)
      if (!navigator.onLine) {
        setStatus('Offline')
        return
      }
      connecting = true
      try {
        const fresh: Centre = await api('/centre?limit=24')
        if (disposed || !navigator.onLine) return
        const from =
          current && current.state.seq <= fresh.state.seq ? current.state.seq : fresh.state.seq
        const oldest = fresh.balls.at(-1)?.seq ?? 0
        // Preserve recent history across a short disconnect. Long gaps are filled by replay.
        if (current && from >= oldest - 1 && from <= fresh.state.seq && current.state.seq === from) {
          fresh.balls.push(...current.balls.filter((b) => b.seq < oldest))
        }
        update(fresh)
        let last = from
        const clock = new DeliveryTiming()
        const started = performance.now()
        const socket = (ws = new WebSocket(
          (location.protocol === 'https:' ? 'wss' : 'ws') +
            '://' +
            location.host +
            '/ws?matchId=demo&since=' +
            from,
        ))
        function arm() {
          clearTimeout(watchdog)
          watchdog = window.setTimeout(() => {
            if (disposed || ws !== socket) return
            ws = undefined
            socket.close()
            reconnect()
          }, 10000)
        }
        arm()
        socket.onclose = () => {
          if (ws === socket) {
            window.dispatchEvent(new Event('socket-lost'))
            reconnect()
          }
        }
        socket.onmessage = ({ data }) => {
          if (!current || disposed || ws !== socket || socket.readyState !== WebSocket.OPEN) return
          const msg = JSON.parse(data)
          if (msg.type === 'ball') {
            if (msg.seq <= last) return
            if (msg.seq !== last + 1) {
              socket.close()
              return
            }
            last = msg.seq
            arm()
            if (msg.seq > (current.balls[0]?.seq ?? 0)) {
              const timely = clock.accept(msg.timestamp)
              setSlow(clock.slow)
              mark(
                timely && !document.hidden && document.documentElement.dataset.effects !== 'off'
                  ? msg.seq
                  : null,
              )
              update({ ...current, balls: [msg, ...current.balls].slice(0, 320) })
            }
          }
          if (msg.type === 'snapshot') {
            if (!clock.ready) {
              clock.sync(performance.now() - started, msg.serverTime ?? Date.now())
              setSlow(clock.slow)
            }
            if (msg.state.seq >= current.state.seq) update({ ...current, state: msg.state })
            setStatus('Live')
            retry = 0
          }
          if (msg.type === 'commentary')
            update({
              ...current,
              balls: current.balls.map((b) =>
                b.seq === msg.ballSeq ? { ...b, commentary: msg.text } : b,
              ),
            })
          if (msg.type === 'chat') update({ ...current, chats: [msg, ...current.chats].slice(0, 60) })
          if (msg.type === 'leaderboard') update({ ...current, leaders: msg.leaders })
          if (msg.type === 'summary' && msg.loop === current.state.loop) {
            const state = structuredClone(current.state)
            state.cards[msg.innings - 1].summary = msg.summary
            update({ ...current, state })
          }
        }
      } catch {
        reconnect()
      } finally {
        connecting = false
      }
    }
    function offline() {
      ws?.close()
      ws = undefined
      reconnect()
    }
    function online() {
      if (!ws || ws.readyState >= 2) void connect()
    }
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    void connect()
    return () => {
      disposed = true
      clearInterval(backup)
      if (current) {
        save('centre', { ...current, balls: current.balls.slice(0, 48) })
        const schedule: Listing[] | null = read('schedule')
        if (schedule)
          save(
            'schedule',
            schedule.map((x) => (x.id === 'demo' ? demoListing(current!.state) : x)),
          )
      }
      clearTimeout(timer)
      clearTimeout(watchdog)
      ws?.close()
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [])
  return { data, status, freshSeq: motion ? freshSeq : null }
}
