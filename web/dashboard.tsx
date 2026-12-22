import { useEffect, useState } from 'react'
import { type Session, api } from './data'
import type { Fixture } from '../shared/host'
import { Chart } from './insights'
type Stats = Record<string, string | number | null>
type Data = {
  audience: Stats
  system: Stats
  devices: Stats
  sources: Stats
  regions: Stats
  trend: number[]
  hourly: number[]
  engagement: { id: string; title: string; views: number; seconds: number }[]
  matches: Record<string, string>
}
export function Dashboard({ session, matches }: { session: Session; matches: Fixture[] }) {
  const [data, show] = useState<Data>(),
    [days, range] = useState(7),
    [match, select] = useState(''),
    [error, fail] = useState('')
  useEffect(() => {
    let active = true
    const update = () =>
      api('/api/admin/analytics?days=' + days + '&match=' + match, undefined, session)
        .then((v) => {
          if (active) {
            show(v)
            fail('')
          }
        })
        .catch((e) => {
          if (active) fail(e.message)
        })
    void update()
    const timer = setInterval(() => {
      if (!document.hidden) void update()
    }, 10000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [days, match, session])
  if (!data) return <p role="status">{error || 'Gathering measurements…'}</p>
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ days, match, ...data }, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'krikbuzz-report.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 500)
  }
  return (
    <section className="form">
      <div className="actions">
        <select aria-label="Date range" value={days} onChange={(e) => range(+e.target.value)}>
          {[1, 7, 14, 30].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </select>
        <select aria-label="Filter match" value={match} onChange={(e) => select(e.target.value)}>
          <option value="">All matches</option>
          {Object.entries(data.matches).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
        <button onClick={download}>Export JSON</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <p>
        Refreshes every 10 seconds. Audience counts use browser IDs. Device, timezone region and session
        duration are estimates. API, sockets and database cover this server. A dash means no measurement.
      </p>
      {(
        [
          ['Audience', data.audience],
          ['System', data.system],
        ] as [string, Stats][]
      ).map(([label, stats]) => (
        <div key={label}>
          <h2>{label}</h2>
          <div className="metrics">
            {Object.entries(stats).map(([k, v]) => (
              <div className="panel" key={k}>
                <small>{k}</small>
                <strong>{v ?? '—'}</strong>
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="dashboard">
        <section className="sheet panel">
          <Chart names={['Daily visitors · oldest to latest']} series={[data.trend]} />
        </section>
        <section className="sheet panel">
          <Chart names={['Session starts by hour · 00–23 UTC']} series={[data.hourly]} />
        </section>
      </div>
      <div className="fields">
        {(['devices', 'sources', 'regions'] as const).map((k) => (
          <div className="panel sheet" key={k}>
            <h3>{k.toUpperCase()}</h3>
            {Object.entries(data[k]).map(([label, n]) => (
              <div className="eventRow" key={label}>
                {label}
                <b>{n}</b>
              </div>
            ))}
          </div>
        ))}
      </div>
      <section className="sheet panel">
        <h2>Match engagement</h2>
        {data.engagement.map((v) => (
          <div key={v.id} className="eventRow">
            {v.title}
            <b>
              {v.views} views · {v.seconds}s
            </b>
          </div>
        ))}
      </section>
    </section>
  )
}
