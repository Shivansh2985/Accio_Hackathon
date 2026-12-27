import { Burst, EffectSettings } from './burst'
import { memo, useState, useRef } from 'react'
import {
  ChevronDown,
  MapPin,
  Radio,
  Table2,
  MessagesSquare,
  Target,
  Sparkles,
  Activity,
  ArrowUp,
  ChevronRight,
} from 'lucide-react'
import { teams, overs, rate, type Ball, type Card } from '../shared/game'
import { api, type Centre } from './data'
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
function deliveryTitle(b: Ball) {
  const ending = b.inningsEnd ? (b.innings === 1 ? 'Innings break' : 'Match over') : ''
  const milestone = b.milestones?.[0]
  const result = b.wicket ? 'Wicket' : b.bat === 6 ? 'Six' : b.bat === 4 ? 'Four' : ''
  return { ending, milestone, result }
}
function Latest({ ball: b, animated, winner }: { ball: Ball; animated: boolean; winner: string }) {
  const { ending, milestone, result } = deliveryTitle(b)
  const title = winner || ending || milestone || result || 'Latest ball'
  const kind = winner
    ? 'win'
    : ending
      ? 'innings'
      : milestone?.toLowerCase() || result.toLowerCase() || 'standard'
  const special = milestone === 'Hat-trick' ? b.bowler : milestone ? b.striker : ''
  return (
    <div
      key={b.seq}
      data-event={kind}
      data-seq={b.seq}
      className={'latest ' + (animated ? 'arrived' : '')}
    >
      {animated && <Burst key={b.seq} kind={kind} />}
      <div className="stamp">
        <Marker b={b} />
        {animated && ['win', 'six', 'fifty', 'hundred', 'hat-trick'].includes(kind) && (
          <span aria-hidden="true" className="sparks">
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} style={{ transform: 'rotate(' + i * 36 + 'deg)' }} />
            ))}
          </span>
        )}
      </div>
      <div className="latestText">
        <div className="latestHead">
          <strong>{title}</strong>
          <b>
            {b.over - 1}.{b.ballInOver}
          </b>
          <span>{special || b.bowler.split(' ').at(-1) + ' to ' + b.striker.split(' ').at(-1)}</span>
        </div>
        <p>{b.commentary}</p>
      </div>
    </div>
  )
}
export function Banner({
  data,
  status,
  freshSeq,
  onDetails,
}: {
  data: Centre
  status: string
  freshSeq: number | null
  onDetails: () => void
}) {
  const { state: s, balls } = data
  const c = s.cards.at(-1)!,
    last = balls[0]
  // A ball carries its own authoritative score, even ahead of the next full card.
  const score = last?.score ?? c
  const innings = last?.innings ?? s.innings
  const over = balls
    .filter((b) => b.loop === last.loop && b.innings === innings && b.over === last.over)
    .reverse()
  const left = 120 - score.legalBalls,
    target = s.cards[0].runs + 1,
    need = target - score.runs
  const ended = last?.inningsEnd ?? c.ended
  const winner =
    innings === 2 && ended ? (need <= 0 ? 'Australia win' : need === 1 ? 'Match tied' : 'India win') : ''
  const line =
    innings === 1
      ? ended
        ? 'Australia need ' + (score.runs + 1) + ' runs to win'
        : 'India are batting first'
      : ended
        ? need <= 0
          ? 'Australia won by ' + (10 - score.wickets) + ' wickets'
          : need === 1
            ? 'Match tied'
            : 'India won by ' + (need - 1) + ' runs'
        : 'Australia need ' + need + ' from ' + left + ' balls'
  const animated = last?.seq === freshSeq
  const pair = [c.batters[c.striker], c.batters[c.partner]]
  const bowler = c.bowlers[(c.overRuns.length - 1) % c.bowlers.length]
  const overTotal = over.reduce((n, b) => n + b.runs, 0)
  return (
    <section className="pinned" aria-label="India versus Australia live scoreboard">
      <div className="hero">
        <div className="meta">
          <strong className={'badge ' + (status === 'Live' ? '' : 'muted')}>
            <i />
            {status}
          </strong>
          {status !== 'Live' && last ? (
            <span>
              Last ball{' '}
              {new Date(last.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          ) : (
            <>
              <b>T20</b>
              <span>•</span>Demo match
              <span className="venue">
                <MapPin size={14} />
                Wankhede Stadium, Mumbai
              </span>
            </>
          )}
          {status === 'Live' && <EffectSettings />}
        </div>
        <div className="scores">
          {teams.map((team, i) => {
            const active = innings === i + 1
            const card = active ? score : i === 0 ? s.cards[0] : null
            return (
              <div key={team} className={active ? 'team active' : 'team'}>
                <Flag india={!i} />
                <b aria-label={team}>{team.slice(0, 3).toUpperCase()}</b>
                {card ? (
                  <>
                    <strong
                      key={active ? last?.seq : team}
                      className={active && animated && (last.runs || last.wicket) ? 'changed' : ''}
                    >
                      {card.runs}/{card.wickets}
                    </strong>
                    <span>({card.overs})</span>
                    {active && !ended && <span className="bat" aria-label="Batting" />}
                  </>
                ) : (
                  <span className="yet">Yet to bat</span>
                )}
              </div>
            )
          })}
        </div>
        <div className="rates">
          <span>
            CRR <b>{score.runRate.toFixed(2)}</b>
          </span>
          {innings === 1 ? (
            <span>
              Projected <b>{ended ? score.runs : Math.round(score.runRate * 20)}</b>
            </span>
          ) : (
            <>
              <span>
                RRR <b>{ended ? '—' : rate(need, left).toFixed(2)}</b>
              </span>
              <span>
                Target <b>{target}</b>
              </span>
            </>
          )}
        </div>
        <div className="situation">
          {line}
          {c.freeHit && !ended && <b>Free hit</b>}
        </div>
        <div className="over">
          <span>This over</span>
          <div className="dots">
            {over.map((b) => (
              <Marker key={b.seq} b={b} />
            ))}
            {Array.from({ length: Math.max(0, 6 - over.filter((b) => b.legal).length) }, (_, i) => (
              <Marker key={'empty' + i} />
            ))}
          </div>
          <em />
          <b>
            {overTotal} {overTotal === 1 ? 'run' : 'runs'}
          </b>
        </div>
      </div>
      <button
        className="players"
        onClick={onDetails}
        aria-label="Expand player stats"
        aria-haspopup="dialog"
      >
        {pair.map((b, i) => (
          <span key={b.name}>
            <span>
              {b.name.split(' ').at(-1)}
              {!i && !c.ended && <i className="bat" />}
            </span>
            <strong>
              {b.runs} <small>({b.balls})</small>
            </strong>
          </span>
        ))}
        {bowler && (
          <span className="bowling">
            <span>{bowler.name.split(' ').at(-1)}</span>
            <strong>
              {bowler.wickets}/{bowler.runs} <small>({overs(bowler.balls)})</small>
            </strong>
          </span>
        )}
        <ChevronDown size={16} />
      </button>
      {last && <Latest ball={last} animated={animated} winner={winner} />}
      <span className="sr" aria-live="polite" aria-atomic="true">
        {last && (last.wicket || last.bat >= 4 || last.milestones?.length || last.overEnd || ended)
          ? [winner, last.milestones?.join(' '), last.commentary, score.runs + ' for ' + score.wickets]
              .filter(Boolean)
              .join('. ')
          : ''}
      </span>
    </section>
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
  const [team, pick] = useState('')
  return (
    <>
      <label className="teamSwitch">
        Batting team
        <select aria-label="Batting team" value={team} onChange={(e) => pick(e.target.value)}>
          <option value="">Current innings</option>
          {teams.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      {team && !data.state.cards.some((c) => c.team === team) && (
        <p className="empty">{team} have yet to bat.</p>
      )}
      {data.state.cards
        .filter((c) => (team ? c.team === team : c === data.state.cards.at(-1)))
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
const DeliveryRow = memo(function DeliveryRow({ b }: { b: Ball }) {
  return (
    <article data-ball={b.seq}>
      <b>
        {b.over - 1}.{b.ballInOver}
      </b>
      <Marker b={b} />
      <div>
        <strong>
          {b.bowler} <span>to</span> {b.striker}
        </strong>
        <p>{b.commentary}</p>
        {b.milestones?.length || b.inningsEnd ? (
          <small className="milestone">
            {[...(b.milestones ?? []), b.inningsEnd ? 'Innings complete' : '']
              .filter(Boolean)
              .join(' · ')}
          </small>
        ) : null}
      </div>
      <small>
        {b.score.runs}/{b.score.wickets}
      </small>
    </article>
  )
})

export function Feed({ data }: { data: Centre }) {
  const [filter, setFilter] = useState('All balls')
  const view = useRef<HTMLDivElement>(null)
  // Freeze only the history while reading. The pinned delivery stays live on every tab.
  const [reading, hold] = useState<Ball[] | null>(null)
  const [earlier, append] = useState<Ball[]>([])
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const recent = reading ?? data.balls
  const head = recent[0]
  const unseen = head ? Math.max(0, data.balls[0].seq - head.seq) : 0
  const oldest = recent.at(-1)?.seq ?? 0
  const older = earlier.filter((b) => b.seq < oldest)
  const history = older[0]?.seq === oldest - 1 ? recent.concat(older) : recent
  const tail = history.at(-1)
  const list = history.filter(
    (b, i) =>
      b.loop === head.loop &&
      (filter === 'All balls' ? i > 0 : filter === 'Wickets' ? b.wicket : b.bat >= 4),
  )
  function jump() {
    if (view.current) view.current.scrollTop = 0
    hold(null)
  }
  async function more() {
    if (!tail || busy) return
    wait(true)
    fail(false)
    try {
      const rows: Ball[] = (
        await api('/balls?since=' + Math.max(0, tail.seq - 41) + '&before=' + tail.seq)
      ).balls
      const page = rows.reverse()
      append((prev) => [...prev.filter((b) => b.seq >= tail.seq), ...page])
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  return (
    <section className="feed" aria-label="Commentary">
      <div className="heading">
        <h2>
          <Activity size={20} />
          Ball by ball
        </h2>
        <label className="filter">
          <select
            aria-label="Filter commentary"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              jump()
            }}
          >
            {['All balls', 'Boundaries', 'Wickets'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      <div
        className="history"
        ref={view}
        tabIndex={0}
        role="region"
        aria-label="Earlier commentary"
        onScroll={(e) => {
          if (e.currentTarget.scrollTop <= 1) hold(null)
          else if (!reading) hold(data.balls)
        }}
      >
        {!list.length && (
          <p className="empty">
            {filter === 'All balls' ? 'The first ball is above.' : 'No matches in these deliveries.'}
          </p>
        )}
        {list.map((b) => (
          <DeliveryRow key={b.seq} b={b} />
        ))}
        {tail &&
          tail.seq > 1 &&
          tail.loop === head.loop &&
          !(
            tail.innings === 1 &&
            tail.score.legalBalls === 1 &&
            tail.legal &&
            tail.score.runs === tail.runs
          ) && (
            <button className="more" disabled={busy} onClick={more}>
              {busy ? 'Loading…' : error ? 'Retry earlier deliveries' : 'Earlier deliveries'}{' '}
              <ChevronRight size={15} />
            </button>
          )}
      </div>
      {reading && (
        <button className="jump" onClick={jump}>
          <ArrowUp size={15} />
          {unseen > 0 && <span>{unseen} new</span>} Jump to latest
        </button>
      )}
    </section>
  )
}
