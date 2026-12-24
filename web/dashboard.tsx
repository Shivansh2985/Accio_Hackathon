import { useEffect, useState } from 'react'
import { type Session, api } from './data'
import type { Fixture } from '../shared/host'
import { Radio, Users, Eye, Clock3, Download, Activity } from 'lucide-react'
import './dashboard.css'
type Stats = Record<string, string | number | null>
type Usage = {
  at: number
  requested: string
  provider: string
  revision: number
  latency: number
  tokens: number | null
  detail: string | null
  outcome: string
  id: string
}
type Data = {
  logs: Usage[]
  geminiLogs: Usage[]
  audience: Stats
  system: Stats
  devices: Record<string, number>
  sources: Record<string, number>
  regions: Record<string, number>
  measuredAt: number
  trend: number[]
  hourly: number[]
  engagement: { id: string; title: string; views: number; seconds: number }[]
  matches: Record<string, string>
}
export function Dashboard({ session }: { session: Session; matches: Fixture[] }) {
  const [data, show] = useState<Data>(),
    [gemini, onlyGemini] = useState(true),
    [days, range] = useState(7),
    [match, select] = useState(''),
    [pending, wait] = useState(true),
    [error, fail] = useState('')
  useEffect(() => {
    let active = true
    wait(true)
    const update = () =>
      api('/api/admin/analytics?days=' + days + '&match=' + match, undefined, session)
        .then((v) => {
          if (active) {
            show(v)
            fail('')
          }
        })
        .finally(() => {
          if (active) wait(false)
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
  const { audience: a, system: s } = data
  const stats = [
    { label: 'Active now', key: 'Active in last minute', note: 'Seen in the last minute', icon: Radio },
    {
      label: 'Visitors',
      key: 'Unique visitors',
      note: 'Previous period · ' + fmt(a['Previous period visitors']),
      icon: Users,
    },
    {
      label: 'Page views',
      key: 'Page views',
      note: 'Previous period · ' + fmt(a['Previous period views']),
      icon: Eye,
    },
    {
      label: 'Avg. session',
      key: 'Mean session seconds',
      note: fmt(a.Sessions) + ' sessions',
      icon: Clock3,
    },
  ]
  return (
    <section className="report">
      <div className="reportHeader">
        <div>
          <h2>Analytics</h2>
          <p>
            <span className="statusPoint" />
            Updated {new Date(data.measuredAt).toLocaleTimeString()} · every 10s
          </p>
        </div>
        <div className="reportTools">
          <select aria-label="Date range" value={days} onChange={(e) => range(+e.target.value)}>
            {[1, 7, 14, 30].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? 'Last 24h' : 'Last ' + n + ' days'}
              </option>
            ))}
          </select>
          <select aria-label="Filter match" value={match} onChange={(e) => select(e.target.value)}>
            <option value="">All pages</option>
            {Object.entries(data.matches).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
          <button onClick={download} disabled={pending || !!error}>
            <Download size={16} />
            Export JSON
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : pending ? (
        <p role="status">Updating measurements…</p>
      ) : (
        <>
          <div className="metrics">
            {stats.map(({ label, key, icon: Icon, note }) => (
              <div key={label} className="reportCard">
                <span>
                  <Icon size={17} />
                  {label}
                </span>
                <strong>{key === 'Mean session seconds' ? duration(a[key]) : fmt(a[key])}</strong>
                <small>{note}</small>
              </div>
            ))}
          </div>
          <Section
            title="Audience"
            text="Visitors are counted by browser. The charts show when they visit and which devices they use."
          />
          <div className="mosaic">
            <div className="reportCard wide">
              <h3>Daily visitors</h3>
              <p>Unique browsers by last activity in each 24-hour window.</p>
              <Columns
                values={data.trend}
                labels={data.trend.map((_, i) =>
                  new Date(data.measuredAt - (data.trend.length - 1 - i) * 86400000).toLocaleDateString(
                    'en-GB',
                    { day: 'numeric', month: 'short' },
                  ),
                )}
              />
            </div>
            <div className="reportCard">
              <h3>Devices</h3>
              <p>Session pages by screen size.</p>
              <Devices values={data.devices} />
            </div>
            <div className="reportCard">
              <h3>Visitor loyalty</h3>
              <p>Visitors with more than one session.</p>
              <strong className="bigValue">{unit(a['Repeat visitor %'], '%')}</strong>
              <Meter
                values={{
                  Repeat: Number(a['Returning visitors']),
                  'Single session': Number(a['Single-session visitors']),
                }}
              />
            </div>
            <div className="reportCard wide">
              <h3>Hourly activity</h3>
              <p>Session starts grouped by time of day, in UTC.</p>
              <Columns
                values={data.hourly}
                labels={data.hourly.map((_, i) => String(i).padStart(2, '0') + 'h')}
                compact
              />
            </div>
          </div>
          <Section
            title="Engagement"
            text="See where your audience comes from and which matches hold their attention."
          />
          <div className="mosaic">
            <div className="reportCard wide">
              <h3>Popular matches</h3>
              <p>Ranked by page views, with estimated viewing time.</p>
              <div className="popularRows">
                {!data.engagement.filter((x) => x.id !== 'home').length && (
                  <p>No matches viewed in this period.</p>
                )}
                {data.engagement
                  .filter((x) => x.id !== 'home')
                  .map((v, i) => (
                    <div className="rank" key={v.id}>
                      <b>{i + 1}</b>
                      <div>
                        <a href={'#/match/' + v.id}>{v.title}</a>
                        <small>{duration(v.seconds)} watched</small>
                      </div>
                      <strong>
                        {fmt(v.views)} <small>views</small>
                      </strong>
                    </div>
                  ))}
              </div>
            </div>
            <div className="reportCard">
              <h3>Traffic sources</h3>
              <p>How people reached each page.</p>
              <Meter values={data.sources} />
            </div>
            <div className="reportCard">
              <h3>Regions</h3>
              <p>Estimated from browser timezones.</p>
              <Meter values={data.regions} />
            </div>
            <div className="reportCard wide">
              <h3>Reach and retention</h3>
              <p>Active windows are rolling. Retention compares the previous period with this one.</p>
              <Figures
                stats={a}
                keys={[
                  'Daily active',
                  'Weekly active',
                  'Monthly active',
                  'Previous period retained %',
                  'Standalone users',
                  'Engaged ≥30s',
                  'Mean page seconds',
                  'New vs previous period',
                  'Sessions',
                ]}
              />
            </div>
          </div>
          <Section
            title="System health"
            text="Server counters cover this process since startup. Scoring, commentary and sync use the selected filters."
          />
          <div className="mosaic health">
            <div className="reportCard">
              <h3>
                <Activity size={18} />
                Delivery
              </h3>
              <strong className="bigValue">{unit(s['Observed sync ms'], ' ms')}</strong>
              <p>Last reported delay per page, averaged.</p>
              <Figures
                stats={s}
                keys={[
                  'Socket drops',
                  'Sessions with drops %',
                  'Scoring changes',
                  'Corrections',
                  'Correction %',
                ]}
              />
            </div>
            <div className="reportCard">
              <h3>AI commentary</h3>
              <strong className="bigValue">{unit(s['AI success %'], '%')}</strong>
              <p>Commentary jobs with a verified model selection.</p>
              <Figures stats={s} keys={['AI calls', 'Reported AI tokens', 'Mean AI ms']} />
            </div>
            <div className="reportCard">
              <h3>Server</h3>
              <strong className="bigValue">{unit(s['Mean API ms'], ' ms')}</strong>
              <p>Average API response time.</p>
              <Figures
                stats={s}
                keys={[
                  'Live sockets',
                  'Peak sockets sampled',
                  'API requests',
                  'Request errors',
                  'Database MiB',
                ]}
              />
            </div>
          </div>
          <div className="reportCard providerLogs">
            <div className="reportHeader">
              <div>
                <h3>Commentary logs</h3>
                <p>Latest 50 jobs in the selected period. Times are local. No prompts or keys.</p>
              </div>
              <select
                aria-label="Commentary provider"
                value={gemini ? 'gemini' : 'all'}
                onChange={(e) => onlyGemini(e.target.value === 'gemini')}
              >
                <option value="gemini">Gemini requests</option>
                <option value="all">All providers</option>
              </select>
            </div>
            {!(gemini ? data.geminiLogs : data.logs).length ? (
              <p>No matching commentary jobs yet.</p>
            ) : (
              <div className="logRows" tabIndex={0} aria-label="Commentary log entries">
                {(gemini ? data.geminiLogs : data.logs).map((r, i) => (
                  <div className="logRow" key={r.at + '-' + i}>
                    <div>
                      <b>
                        {data.matches[r.id] || r.id} · #{r.revision}
                      </b>
                      <small>{new Date(r.at).toLocaleString()}</small>
                    </div>
                    <div>
                      <b>{r.requested === r.provider ? r.provider : r.requested + ' → ' + r.provider}</b>
                      <small>
                        {r.detail || 'Legacy record'} · {r.outcome}
                      </small>
                    </div>
                    <div>
                      <b>{r.latency} ms</b>
                      <small>{r.tokens === null ? 'Tokens unavailable' : r.tokens + ' tokens'}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <p>
            — means no measurement. Duration and browser counts are estimates. A session page counts one
            browser tab visiting one page.
          </p>
        </>
      )}
    </section>
  )
}
function fmt(v: Stats[string]) {
  return typeof v === 'number' ? v.toLocaleString('en-IN') : (v ?? '—')
}
function unit(v: Stats[string], suffix: string) {
  return v == null ? '—' : fmt(v) + suffix
}
function duration(v: Stats[string]) {
  if (typeof v !== 'number') return '—'
  const t = Math.round(v)
  return t >= 3600
    ? Math.floor(t / 3600) + 'h ' + Math.floor((t % 3600) / 60) + 'm'
    : t >= 60
      ? Math.floor(t / 60) + 'm ' + (t % 60) + 's'
      : t + 's'
}
function Section({ title, text }: { title: string; text: string }) {
  return (
    <div className="reportSection">
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  )
}
function Figures({ stats, keys }: { stats: Stats; keys: string[] }) {
  return (
    <dl className="figGrid">
      {keys.map((k) => (
        <div key={k}>
          <dt>{k.replace(/ (ms|MiB|%)$/, '')}</dt>
          <dd>
            {k.endsWith('seconds')
              ? duration(stats[k])
              : unit(stats[k], k.match(/ (ms|MiB|%)$/)?.[0] ?? '')}
          </dd>
        </div>
      ))}
    </dl>
  )
}
const colors = ['#098765', '#8874ec', '#f39e44', '#3981ca']
function Meter({ values }: { values: Record<string, number> }) {
  const total = Object.values(values).reduce((a, b) => a + b, 0)
  if (!total) return <p className="noPlot">No activity yet</p>
  return (
    <div className="meter">
      {Object.entries(values)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v], i) => (
          <div key={k}>
            <div>
              {k}
              <b>
                {fmt(v)} · {Math.round((100 * v) / total)}%
              </b>
            </div>
            <span>
              <i style={{ width: (v / total) * 100 + '%', background: colors[i % 4] }} />
            </span>
          </div>
        ))}
    </div>
  )
}
function Devices({ values }: { values: Record<string, number> }) {
  const entries = Object.entries(values).sort((a, b) => b[1] - a[1])
  const total = entries.reduce((n, v) => n + v[1], 0)
  let pos = 0
  const slices = entries.map(([, v], i) => {
    const start = pos
    pos += (100 * v) / total
    return colors[i % 4] + ' ' + start + '% ' + pos + '%'
  })
  if (!total) return <p className="noPlot">Waiting for visitors</p>
  return (
    <div className="deviceRing">
      <div className="ring" style={{ background: 'conic-gradient(' + slices.join(',') + ')' }}>
        <strong>{fmt(total)}</strong>
      </div>
      <div>
        {entries.map(([k, v], i) => (
          <div key={k}>
            <i style={{ background: colors[i] }} />
            {k}
            <b>
              {fmt(v)} · {Math.round((100 * v) / total)}%
            </b>
          </div>
        ))}
      </div>
    </div>
  )
}
function Columns({
  values,
  labels,
  compact = false,
}: {
  values: number[]
  labels: string[]
  compact?: boolean
}) {
  const max = Math.max(...values, 1)
  const [index, focus] = useState<number>()
  const pick = index ?? values.indexOf(Math.max(...values))
  return (
    <div className="columnsBox">
      <div className="chartKey">
        {index == null ? 'Peak' : 'Selected'} · {labels[pick]} <b>{fmt(values[pick])}</b>
      </div>
      <div className={'valueColumns' + (compact ? ' compactCols' : '')}>
        {values.map((v, i) => (
          <button
            type="button"
            key={i}
            aria-label={labels[i] + ' · ' + v}
            title={labels[i] + ' · ' + v}
            aria-pressed={i === pick}
            onFocus={() => focus(i)}
            onClick={() => focus(i)}
            onMouseEnter={() => focus(i)}
          >
            <span style={{ height: (100 * v) / max + '%' }}>
              <b>{fmt(v)}</b>
            </span>
            <small>{labels[i]}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
