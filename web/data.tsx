import { useEffect, useState } from 'react'
import type { Ball, State, Leader, Chat, Fan } from '../shared/game'
export type Session = { user: Fan; token: string }
export type Centre = { state: State; balls: Ball[]; chats: Chat[]; leaders: Leader[]; key?: string }
export const root = '/api/matches/demo'
export async function api(path: string, body?: object, session?: Session | null) {
  const res = await fetch(path.startsWith('/api') ? path : root + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(session ? { Authorization: 'Bearer ' + session.token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  })
  const data = await res.json()
  if (!res.ok) {
    if (res.status === 401 && session) window.dispatchEvent(new Event('expired'))
    throw Error(data.error.message)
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
export function useLive() {
  const [data, set] = useState<Centre | null>(() => read('centre'))
  const [status, setStatus] = useState('Connecting')
  useEffect(() => {
    let disposed = false,
      ws: WebSocket | undefined,
      retry = 0,
      timer: number
    let current: Centre | null = read('centre')
    const update = (fresh: Centre) => {
      if (disposed) return
      current = fresh
      set(fresh)
      save('centre', fresh)
    }
    const reconnect = () => {
      if (disposed) return
      clearTimeout(timer)
      setStatus(!navigator.onLine ? 'Offline' : current ? 'Reconnecting' : 'Unavailable')
      timer = window.setTimeout(connect, Math.min(10000, 500 * 2 ** retry++) + Math.random() * 350)
    }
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
        const fresh: Centre = await api('/centre')
        if (disposed) return
        const from =
          current && current.state.seq <= fresh.state.seq ? current.state.seq : fresh.state.seq
        update(fresh)
        let last = from
        const socket = (ws = new WebSocket(
          (location.protocol === 'https:' ? 'wss' : 'ws') +
            '://' +
            location.host +
            '/ws?matchId=demo&since=' +
            from,
        ))
        socket.onclose = reconnect
        socket.onmessage = ({ data }) => {
          if (!current || disposed || ws !== socket) return
          const msg = JSON.parse(data)
          if (msg.type === 'ball') {
            if (msg.seq <= last) return
            if (msg.seq !== last + 1) {
              socket.close()
              return
            }
            last = msg.seq
            if (msg.seq > (current.balls[0]?.seq ?? 0))
              update({ ...current, balls: [msg, ...current.balls].slice(0, 320) })
          }
          if (msg.type === 'snapshot') {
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
      setStatus('Offline')
    }
    function online() {
      if (!ws || ws.readyState >= 2) void connect()
    }
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    void connect()
    return () => {
      disposed = true
      clearTimeout(timer)
      ws?.close()
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [])
  return { data, status }
}
