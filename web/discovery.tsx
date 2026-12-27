import { bannerFor } from '../shared/host'
import { useEffect, useState } from 'react'
import { CalendarDays, ChevronRight, MapPin, Radio, Search, Star, WifiOff } from 'lucide-react'
import { api, read, save } from './data'
import type { Listing } from '../shared/host'
import { useConditions } from './network'
import { Flag } from './match'
export function emblem(code: string) {
  return code === 'IND' || code === 'AUS' ? (
    <Flag india={code === 'IND'} />
  ) : (
    <i
      className="crest"
      style={{
        backgroundColor:
          'hsl(' + ([...code].reduce((n, x) => n * 7 + x.charCodeAt(0), 0) % 360) + ' 54% 29%)',
      }}
    >
      {code.slice(0, 2)}
    </i>
  )
}
export function matchLink(id: string) {
  return '#/match/' + id
}
export function watch(room: string, notify: (msg: any) => void, connected: (online: boolean) => void) {
  let cursor: number | undefined =
    room === 'lobby' ? undefined : read('fixture:' + room)?.board?.deliveries?.at(-1)?.id
  let socket: WebSocket | undefined,
    closed = false,
    delay = 500,
    timer: number,
    monitor: number
  function open() {
    if (closed || !navigator.onLine) return
    const opened = performance.now()
    const ws = (socket = new WebSocket(
      (location.protocol === 'https:' ? 'wss' : 'ws') +
        '://' +
        location.host +
        '/ws?matchId=' +
        encodeURIComponent(room) +
        (Number.isSafeInteger(cursor) ? '&since=' + cursor : ''),
    ))
    const arm = (ms: number) => {
      clearTimeout(monitor)
      monitor = window.setTimeout(() => {
        if (socket === ws && !closed) ws.close()
      }, ms)
    }
    arm(6500)
    ws.onmessage = (e) => {
      if (ws !== socket || closed) return
      arm(16000)
      const msg = JSON.parse(e.data)
      if (msg.type === 'heartbeat') return
      if (msg.type === 'removed' && room !== 'lobby') {
        notify(msg)
        closed = true
        offline()
        return
      }
      if (msg.type === 'ball') cursor = msg.seq
      if (msg.fixture?.board) cursor = msg.fixture.board.deliveries.at(-1)?.id ?? 0
      if (msg.type === 'ready') {
        msg.handshake = performance.now() - opened
        connected(true)
        delay = 500
      }
      notify(msg)
    }
    ws.onclose = (event) => {
      if (ws !== socket || closed) return
      clearTimeout(monitor)
      if (event.code === 1008 && room !== 'lobby') {
        connected(false)
        notify({ type: 'removed', id: room })
        closed = true
        return
      }
      window.dispatchEvent(new Event('socket-lost'))
      connected(false)
      timer = window.setTimeout(open, delay + Math.random() * 300)
      delay = Math.min(10000, delay * 2)
    }
  }
  function offline() {
    clearTimeout(monitor)
    socket?.close()
    socket = undefined
    connected(false)
    clearTimeout(timer)
  }
  function online() {
    clearTimeout(timer)
    if (!socket || socket.readyState > 1) open()
  }
  window.addEventListener('online', online)
  window.addEventListener('offline', offline)
  open()
  return () => {
    closed = true
    offline()
    window.removeEventListener('online', online)
    window.removeEventListener('offline', offline)
  }
}
export function Home() {
  const [list, set] = useState<Listing[]>(() => read('schedule') || []),
    [online, link] = useState(false),
    [error, fail] = useState(false)
  const { limited, quiet } = useConditions()
  useEffect(() => {
    document.documentElement.dataset.scenery = online && !limited ? 'on' : 'off'
    document.documentElement.dataset.motion = online && !quiet ? 'on' : 'off'
  }, [online, limited, quiet])
  const [mode, choose] = useState('Live'),
    [search, find] = useState(''),
    [format, filter] = useState(''),
    [cup, select] = useState('')
  useEffect(() => {
    let active = true
    // Cached sequence numbers may belong to a different server/database.
    // Only compare against authoritative rows received during this connection.
    let live = false,
      request = 0
    const seen = new Map<string, Listing>()
    const removed = new Set<string>()
    const refresh = async () => {
      if (!navigator.onLine) return
      const id = ++request
      try {
        const rows: Listing[] = await api('/api/schedule')
        if (!active || request !== id) return
        if (!live) seen.clear()
        for (const row of rows)
          if (!removed.has(row.id) && (seen.get(row.id)?.version ?? -1) <= row.version)
            seen.set(row.id, row)
        set([...seen.values()].sort((a, b) => a.id.localeCompare(b.id)))
        fail(false)
      } catch {
        if (active && id === request) fail(true)
      }
    }
    void refresh()
    const stop = watch(
      'lobby',
      (e) => {
        if (e.type === 'ready') {
          seen.clear()
          void refresh()
        }
        if (e.type === 'removed') {
          removed.add(e.id)
          seen.delete(e.id)
          save('fixture:' + e.id, null)
          set((old) => old.filter((m) => m.id !== e.id))
        }
        if (e.type === 'listing') {
          if (removed.has(e.item.id)) return
          const item: Listing = e.item
          if ((seen.get(item.id)?.version ?? -1) > item.version) return
          seen.set(item.id, item)
          set((old) =>
            [...old.filter((x) => x.id !== item.id), item].sort((a, b) => a.id.localeCompare(b.id)),
          )
        }
      },
      (on) => {
        live = on
        link(on)
      },
    )
    const poll = setInterval(() => {
      if (!live && !document.hidden) void refresh()
    }, 2500)
    const resume = () => {
      if (!document.hidden) void refresh()
    }
    document.addEventListener('visibilitychange', resume)
    return () => {
      active = false
      clearInterval(poll)
      document.removeEventListener('visibilitychange', resume)
      stop()
    }
  }, [])
  useEffect(() => {
    save('schedule', list)
  }, [list])
  const filtered = list.filter(
    (x) =>
      (!cup || x.tournament === cup) &&
      (!format || x.format === format) &&
      [x.title, x.venue, ...x.teams.flatMap((t) => [t.code, t.name])]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  const groups = ['Live', 'Upcoming', 'Completed', 'Featured', 'All']
  const matches = (m: string) =>
    filtered.filter(
      (x) =>
        m === 'All' ||
        (m === 'Featured'
          ? x.featured
          : m === 'Live'
            ? ['live', 'paused'].includes(x.status)
            : x.status === m.toLowerCase()),
    )
  const rows = matches(mode)
  return (
    <main className="wrap hub">
      <div className="heading">
        <h1>Matches</h1>
        {!online && (
          <span className="offline">
            <WifiOff size={16} />
            {navigator.onLine ? 'Syncing scores' : 'Offline · saved scores'}
          </span>
        )}
      </div>
      <div className="tools">
        <label>
          <Search size={17} />
          <input
            placeholder="Search teams or venues"
            aria-label="Search teams"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        {(['format', 'tournament'] as const).map((field, i) => (
          <select
            key={field}
            aria-label={field}
            value={i ? cup : format}
            onChange={(e) => (i ? select(e.target.value) : filter(e.target.value))}
          >
            <option value="">All {field}s</option>
            {[...new Set(list.map((x) => x[field]))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
      </div>
      <div className="switches">
        {groups.map((m) => (
          <button key={m} aria-pressed={m === mode} onClick={() => choose(m)}>
            {m === 'Live' && <Radio size={17} />}
            {m} <small>{matches(m).length}</small>
          </button>
        ))}
      </div>
      {error && <p role="alert">Schedule unavailable. {list.length ? 'Showing saved matches.' : ''}</p>}
      <div className="fixtures">
        {rows.map((m) => (
          <a
            data-banner={bannerFor(m.id, m.banner)}
            data-version={m.version}
            className={'panel fixture' + (m.sample || m.banner ? ' spotlight' : '')}
            key={m.id}
            href={matchLink(m.id)}
          >
            <div className="heading">
              <div className="eyebrow">
                <span className={'state ' + (online ? m.status : '')}>
                  {online || (navigator.onLine && !error) ? m.status : 'Saved'}
                </span>
                {m.format} {m.sample && ' · Demo'}
              </div>
              {m.featured ? (
                <Star size={17} fill="#ffd765" color="#b27b11" />
              ) : (
                <ChevronRight size={18} />
              )}
            </div>
            <h2>{m.title}</h2>
            <p>{m.tournament}</p>
            {m.teams.map((t, i) => (
              <div className="fixtureRow" key={i}>
                {emblem(t.code)}
                <strong>{t.name}</strong>
                <span>{m.scores[i]}</span>
              </div>
            ))}
            <div className="matchLine">
              {m.status === 'upcoming' ? (
                <>
                  <CalendarDays size={15} />
                  {new Date(m.date).toLocaleString()}
                </>
              ) : (
                m.line
              )}
            </div>
            <div className="venueLine">
              <MapPin size={14} />
              {m.venue}
            </div>
          </a>
        ))}
      </div>
      {!rows.length && (
        <p className="empty">
          {list.length
            ? 'No matches for these filters.'
            : error
              ? 'Reconnect to try again.'
              : 'Loading matches…'}
        </p>
      )}
      <h2>Tournaments</h2>
      <div className="switches">
        {[...new Set(list.map((m) => m.tournament))].map((v) => (
          <button
            key={v}
            onClick={() => {
              select(v)
              choose('All')
              filter('')
              find('')
              window.scrollTo(0, 0)
            }}
          >
            {v} <ChevronRight size={15} />
          </button>
        ))}
      </div>
    </main>
  )
}
