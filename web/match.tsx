import { useState, useEffect, useRef } from 'react'
import {
  ChevronDown,
  MapPin,
  Radio,
  Table2,
  MessagesSquare,
  Target,
  Sparkles,
  Activity,
  ChevronRight,
} from 'lucide-react'
import { teams, overs, rate, type Ball, type Card } from '../shared/game'
import type { Centre } from './data'
export function Flag({ india }: { india: boolean }) {
  return india ? (
    <svg viewBox="0 0 36 24" aria-hidden="true">
      <path fill="#fff" d="M0 0h36v24H0z" />
      <path fill="#ff942f" d="M0 0h36v8H0z" />
      <path fill="#15954a" d="M0 16h36v8H0z" />
      <circle cx="18" cy="12" r="3.1" stroke="#17429c" strokeWidth=".8" fill="none" />
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          stroke="#17429c"
          strokeWidth=".36"
          transform={'rotate(' + i * 15 + ' 18 12)'}
          d="M18 9v6"
        />
      ))}
    </svg>
  ) : (
    <svg viewBox="0 0 36 24" aria-hidden="true">
      <rect width="36" height="24" fill="#153892" />
      <path stroke="white" strokeWidth="2.5" d="M0 0l18 12m0-12L0 12" />
      <path stroke="#e72f45" strokeWidth="1" d="M0 0l18 12m0-12L0 12" />
      <path stroke="white" strokeWidth="4" d="M9 0v12M0 6h18" />
      <path stroke="#e72f45" strokeWidth="2.3" d="M9 0v12M0 6h18" />
      {[
        [9, 18, 3.6],
        [27, 5, 2],
        [23, 11, 2],
        [32, 10, 2],
        [27, 19, 2],
        [29, 14, 1],
      ].map(([x, y, r]) => (
        <path
          key={y}
          transform={'translate(' + x + ' ' + y + ') scale(' + r / 10 + ')'}
          fill="white"
          d="M0-10 2-4 8-6 5 0 10 2 4 4 4 10 0 6-5 10-4 4-10 2-5-1-8-6-2-4Z"
        />
      ))}
    </svg>
  )
}
function Marker({ b }: { b?: Ball }) {
  const value = !b ? '' : b.wicket ? 'W' : b.extra ? b.runs + b.extra : b.runs
  return <span className={'marker m' + value}>{value}</span>
}
export function Banner({ data, status }: { data: Centre; status: string }) {
  const { state: s, balls } = data
  const c = s.cards.at(-1)!,
    last = balls[0]
  const over = balls
    .filter((b) => b.loop === s.loop && b.innings === s.innings && b.over === c.overRuns.length)
    .reverse()
  const left = 120 - c.legalBalls,
    need = s.cards[0].runs + 1 - c.runs
  const line =
    s.innings === 1
      ? c.ended
        ? 'Australia need ' + (c.runs + 1) + ' runs to win'
        : 'India are batting first'
      : c.ended
        ? need <= 0
          ? 'Australia won by ' + (10 - c.wickets) + ' wickets'
          : need === 1
            ? 'Match tied'
            : 'India won by ' + (need - 1) + ' runs'
        : 'Australia need ' + need + ' runs from ' + left + ' balls'
  const hero = useRef<HTMLElement>(null)
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setCompact(entry.boundingClientRect.bottom < 0),
    )
    observer.observe(hero.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <>
      {compact && (
        <button className="compact" onClick={() => window.scrollTo({ top: 0 })}>
          <Flag india={s.innings === 1} />
          {c.team} {c.runs}/{c.wickets} ({c.overs}){' '}
          <span>
            {status} · CRR {c.runRate.toFixed(2)}
          </span>
        </button>
      )}
      <section ref={hero} className="hero" aria-label="India versus Australia live scoreboard">
        <div className="meta">
          <strong className={'badge ' + (status === 'Live' ? '' : 'muted')}>
            <i />
            {status}
          </strong>
          <b>T20</b>
          <span>•</span>Demo match
          <span className="venue">
            <MapPin size={14} />
            Wankhede Stadium, Mumbai
          </span>
        </div>
        <div className="scores">
          {teams.map((team, i) => {
            const card = s.cards[i],
              active = s.innings === i + 1
            return (
              <div key={team} className={active ? 'team active' : 'team'}>
                <Flag india={!i} />
                <b>{team.slice(0, 3).toUpperCase()}</b>
                {card ? (
                  <>
                    <strong>
                      {card.runs}/{card.wickets}
                    </strong>
                    <span>({card.overs})</span>
                    {active && <span className="bat" aria-label="Batting" />}
                  </>
                ) : (
                  <span className="yet">Yet to bat</span>
                )}
              </div>
            )
          })}
        </div>
        <div className="rates">
          CRR <b>{c.runRate.toFixed(2)}</b>
          <em />
          {s.innings === 1 ? (
            <>
              Projected <b>{Math.round(c.runRate * 20)}</b>
            </>
          ) : (
            <>
              RRR <b>{rate(Math.max(0, need), left).toFixed(2)}</b>
            </>
          )}
        </div>
        <div className="situation">{line}</div>
        <div className="over">
          <span>This over</span>
          {over.map((b) => (
            <Marker key={b.seq} b={b} />
          ))}
          {Array.from({ length: Math.max(0, 6 - over.filter((b) => b.legal).length) }, (_, i) => (
            <Marker key={'empty' + i} />
          ))}
          <em />
          <b>
            {c.overRuns.at(-1)} {c.overRuns.at(-1) === 1 ? 'run' : 'runs'}
          </b>
        </div>
        <span className="sr" aria-live="polite">
          {last && (last.wicket || last.bat >= 4 || last.overEnd)
            ? last.commentary + ' ' + c.runs + ' for ' + c.wickets
            : ''}
        </span>
      </section>
    </>
  )
}
export const tabs = [
  ['Live', Radio],
  ['Scorecard', Table2],
  ['Fan chat', MessagesSquare],
  ['Predict', Target],
  ['Ask', Sparkles],
] as const
export function Stats({ card: c, full = false }: { card: Card; full?: boolean }) {
  const bat = full ? c.batters.slice(0, c.wickets + 2) : [c.batters[c.striker], c.batters[c.partner]]
  const bowl = full ? c.bowlers.slice(0, c.overRuns.length) : [c.bowlers[(c.overRuns.length - 1) % 5]]
  return (
    <div className="stats">
      <table aria-label="Batting">
        <thead>
          <tr>
            {['Batter', 'R', 'B', '4s', '6s', 'SR'].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bat.map((b) => (
            <tr key={b.name}>
              <td>
                {b.name}
                {!c.ended && b === c.batters[c.striker] && (
                  <span className="bat" aria-label="On strike" />
                )}
                {full && <small>{b.out || 'Not out'}</small>}
              </td>
              <td>{b.runs}</td>
              <td>{b.balls}</td>
              <td>{b.fours}</td>
              <td>{b.sixes}</td>
              <td>{b.balls ? ((b.runs * 100) / b.balls).toFixed(2) : '0.00'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {full && (
        <div className="total">
          Extras <b>{c.extras}</b>{' '}
          <span>
            Total{' '}
            <b>
              {c.runs}/{c.wickets}
            </b>{' '}
            ({c.overs})
          </span>
        </div>
      )}
      <table aria-label="Bowling">
        <thead>
          <tr>
            {['Bowler', 'O', 'M', 'R', 'W', 'Econ'].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bowl.map((b) => (
            <tr key={b.name}>
              <td>{b.name}</td>
              <td>{overs(b.balls)}</td>
              <td>{b.maidens}</td>
              <td>{b.runs}</td>
              <td>{b.wickets}</td>
              <td>{rate(b.runs, b.balls).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function Scorecard({ data }: { data: Centre }) {
  return (
    <>
      {data.state.cards
        .slice()
        .reverse()
        .map((c) => (
          <section key={c.team}>
            <h2 className="cardtitle">
              <Flag india={c.team === 'India'} />
              {c.team}{' '}
              <span>
                {c.runs}/{c.wickets} ({c.overs})
              </span>
            </h2>
            <Stats card={c} full />
            {c.ended && (
              <div className="recap">
                <h3>
                  <Sparkles size={17} />
                  Innings summary
                </h3>
                {c.summary}
                <ul>
                  {c.highlights.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        ))}
    </>
  )
}
export function Feed({ data }: { data: Centre }) {
  const [filter, set] = useState('All balls')
  const [limit, more] = useState(15)
  const list = data.balls.filter(
    (b) =>
      b.loop === data.state.loop &&
      (filter === 'All balls' || (filter === 'Wickets' ? b.wicket : b.bat >= 4)),
  )
  return (
    <section className="panel feed">
      <div className="heading">
        <h2>
          <Activity size={21} />
          Ball by ball
        </h2>
        <label className="filter">
          <select aria-label="Filter commentary" value={filter} onChange={(e) => set(e.target.value)}>
            {['All balls', 'Boundaries', 'Wickets'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      {!list.length && <p className="empty">No matching deliveries yet.</p>}
      {list.slice(0, limit).map((b) => (
        <article key={b.seq}>
          <b>
            {b.over - 1}.{b.ballInOver}
          </b>
          <Marker b={b} />
          <div>
            <strong>
              {b.bowler} <span>to</span> {b.striker}
            </strong>
            <p>{b.commentary}</p>
          </div>
          <small>
            {b.score.runs}/{b.score.wickets}
          </small>
        </article>
      ))}
      {limit < list.length && (
        <button className="more" onClick={() => more(limit + 20)}>
          Earlier deliveries <ChevronRight size={15} />
        </button>
      )}
    </section>
  )
}
