import { useState } from 'react'
import { overs, rate } from '../shared/game'
import type { Board, Setup, Delivery } from '../shared/host'
export function Chart({ series, names }: { series: number[][]; names: string[] }) {
  const max = Math.max(1, ...series.flat()),
    width = Math.max(1, ...series.map((x) => x.length))
  const colors = ['#19895d', '#9472ff', '#e78332', '#3573ec']
  return (
    <div className="plot">
      <svg
        viewBox="0 0 500 164"
        role="img"
        aria-label={names.map((n, i) => n + ' ' + series[i].join(', ')).join('. ')}
      >
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <path d={'M36 ' + (145 - v * 130) + 'H490'} stroke="currentColor" opacity=".16" />
            <text x="0" y={150 - v * 130} fontSize="12" fill="currentColor">
              {Math.round(v * max)}
            </text>
          </g>
        ))}
        {series.map((values, i) => (
          <polyline
            key={i}
            points={
              '36,145 ' +
              values
                .map((v, j) => 36 + ((j + 1) * 450) / width + ',' + (145 - (v * 130) / max))
                .join(' ')
            }
            fill="none"
            stroke={colors[i % 4]}
            strokeWidth="3"
          />
        ))}
      </svg>
      <div className="actions">
        {names.map((n, i) => (
          <small key={i}>
            <i style={{ background: colors[i % 4] }} />
            {n}
          </small>
        ))}
      </div>
    </div>
  )
}
export function Insights({
  board: b,
  setup: c,
  section,
}: {
  board: Board
  setup: Setup
  section: string
}) {
  const [index, choose] = useState(-1)
  const i = index < 0 || index >= b.periods.length ? b.periods.length - 1 : index
  const p = b.periods[i],
    balls = b.deliveries.filter((d) => d.innings === i + 1)
  if (section === 'Playing XI')
    return (
      <div className="dashboard sheet">
        {c.teams.map((t, j) => (
          <div key={j}>
            <h3>{t.name}</h3>
            <ol>
              {b.squads[j].map((x, k) => (
                <li key={k}>{x}</li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    )
  if (section === 'Match info')
    return (
      <div className="sheet form">
        <h2>{c.title}</h2>
        <p>
          {c.tournament} · {c.format} · {c.venue}
        </p>
        <p>{c.date ? new Date(c.date).toLocaleString() : 'Continuous demo'}</p>
        {c.toss >= 0 && <p>{c.teams[c.toss].name} won the toss.</p>}
        <p>{c.teams[c.first].name} batted first.</p>
      </div>
    )
  if (!p) return <p className="empty">Waiting for the opening delivery.</p>
  const groups = Array.from(new Set(balls.map((d) => d.over))).map((o) =>
    balls.filter((d) => d.over === o),
  )
  const runs = (a: Delivery[]) => a.reduce((n, d) => n + d.runs, 0)
  const wickets = balls.filter((x) => x.cmd.out && x.cmd.out !== 'retired hurt')
  const dots = balls.filter((d) => d.legal && !d.runs).length
  const max = Math.max(1, ...groups.map(runs))
  const stands: Delivery[][] = []
  for (const d of balls) {
    const prev = stands.at(-1)?.at(-1)
    if (
      !prev ||
      prev.cmd.out ||
      ![prev.striker, prev.partner].includes(d.striker) ||
      ![prev.striker, prev.partner].includes(d.partner)
    )
      stands.push([])
    stands.at(-1)!.push(d)
  }
  const phase = p.limit === 20 ? [6, 15] : p.limit === 50 ? [10, 40] : null
  return (
    <section className="sheet form">
      <label>
        Innings{' '}
        <select value={i} onChange={(e) => choose(+e.target.value)}>
          {b.periods.map((x, j) => (
            <option value={j} key={j}>
              {j + 1} · {c.teams[x.team].name}
            </option>
          ))}
        </select>
      </label>
      {section === 'Overs' ? (
        <>
          <h3>Runs by over</h3>
          <div className="bars">
            {groups.map((g) => (
              <div
                key={g[0].over}
                style={{ height: 10 + (runs(g) * 0.85 * 100) / max + '%' }}
                title={'Over ' + g[0].over}
              >
                <b>{runs(g)}</b>
                <small>{g[0].over}</small>
              </div>
            ))}
          </div>
          {groups
            .slice()
            .reverse()
            .map((g) => (
              <div className="eventRow" key={g[0].over}>
                <b>Over {g[0].over}</b>
                <span>{g.map((d) => (d.cmd.out ? 'W' : d.runs + (d.cmd.extra || ''))).join(' · ')}</span>
                <b>{runs(g)} runs</b>
              </div>
            ))}
        </>
      ) : section === 'Partnerships' ? (
        <>
          <h3>Partnerships</h3>
          {stands.map((g, j) => (
            <div className="eventRow" key={j}>
              <span>
                {g[0].striker} & {g[0].partner}
              </span>
              <b>
                {runs(g)} ({g.filter((v) => v.legal).length})
              </b>
            </div>
          ))}
          <h3>Fall of wickets</h3>
          {!wickets.length && <p>No wickets yet.</p>}
          {wickets.map((d) => (
            <p key={d.id}>
              {d.total}/{d.lost} · {d.cmd.nonStriker ? d.partner : d.striker} · {overs(d.num)}
            </p>
          ))}
        </>
      ) : (
        <>
          <h3>Score progression</h3>
          <Chart
            series={b.periods.map((_, j) =>
              b.deliveries.filter((d) => d.innings === j + 1 && d.legal).map((d) => d.total),
            )}
            names={b.periods.map((v, j) => c.teams[v.team].code + ' · ' + (j + 1))}
          />
          <h3>Run rate by over</h3>
          <Chart
            series={[
              groups.map((g) => rate(g.at(-1)!.total, g.at(-1)!.num)),
              ...(p.limit && p.target
                ? [
                    groups.map((g) =>
                      rate(Math.max(0, p.target - g.at(-1)!.total), p.limit * 6 - g.at(-1)!.num),
                    ),
                  ]
                : []),
            ]}
            names={p.limit && p.target ? ['Current', 'Required at current target'] : ['Current']}
          />
          <p>
            {p.bat.reduce((n, a) => n + a.fours, 0)} fours · {p.bat.reduce((n, a) => n + a.sixes, 0)}{' '}
            sixes · {p.balls ? Math.round((100 * dots) / p.balls) : 0}% dots
          </p>
          <p>
            Extras ·{' '}
            {Object.entries(p.extras)
              .map(([k, v]) => k + ' ' + v)
              .join(' · ') || 'None'}
          </p>
          {phase &&
            ['Powerplay', 'Middle', 'Death'].map((v, j) => (
              <p key={v}>
                {v} overs ·{' '}
                {runs(
                  balls.filter((d) => d.over > (phase[j - 1] ?? 0) && d.over <= (phase[j] ?? p.limit)),
                )}{' '}
                runs
              </p>
            ))}
          {balls
            .filter((d) => d.moment)
            .map((d) => (
              <p key={d.id}>
                {d.moment} · {d.moment === 'Hat-trick' ? d.bowler : d.striker} · {overs(d.num)}
              </p>
            ))}
        </>
      )}
    </section>
  )
}
