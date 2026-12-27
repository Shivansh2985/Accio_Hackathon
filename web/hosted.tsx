import { ChatRoom, Ask, Prediction, Leaders } from './social'
import type { Session } from './data'
import { nextHosted } from '../shared/host'
import type { Chat, Leader } from '../shared/game'
import { MessagesSquare, Target, Sparkles, Trophy, Table2 } from 'lucide-react'
import { Burst, EffectSettings } from './burst'
import { bannerFor } from '../shared/host'
import { useEffect, useState, useRef } from 'react'
import { ArrowUp, Radio } from 'lucide-react'
import {
  type Fixture,
  type Delivery,
  type Period,
  type Setup,
  type Board,
  situation,
} from '../shared/host'
import { overs, rate } from '../shared/game'
import { emblem, watch } from './discovery'
import { api, read, save, forgetFixture } from './data'
import { DeliveryTiming, useConditions } from './network'
import { Insights } from './insights'
function Innings({ p, c }: { p: Period; c: Setup }) {
  return (
    <section className="sheet">
      <div className="heading">
        <h2>
          {c.teams[p.team].name} {p.super ? '· Super over' : ''}
        </h2>
        <b>
          {p.runs}/{p.lost} ({p.overs})
        </b>
      </div>
      <table className="figures">
        <thead>
          <tr>
            <th>Batter</th>
            <th>R</th>
            <th>B</th>
            <th>4s</th>
            <th>6s</th>
            <th>SR</th>
          </tr>
        </thead>
        <tbody>
          {p.bat.map((a) => (
            <tr key={a.name}>
              <td>
                {a.name}
                <small>{a.out || 'Not out'}</small>
              </td>
              <td>{a.runs}</td>
              <td>{a.balls}</td>
              <td>{a.fours}</td>
              <td>{a.sixes}</td>
              <td>{a.balls ? ((a.runs * 100) / a.balls).toFixed(1) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Extras {Object.values(p.extras).reduce((a, v) => a + v, 0)} ·{' '}
        {Object.entries(p.extras)
          .map(([k, v]) => k + ' ' + v)
          .join(' · ') || 'None'}
      </p>
      <table className="figures">
        <thead>
          <tr>
            <th>Bowler</th>
            <th>O</th>
            <th>M</th>
            <th>R</th>
            <th>W</th>
            <th>Econ</th>
          </tr>
        </thead>
        <tbody>
          {p.bowl.map((a) => (
            <tr key={a.name}>
              <td>{a.name}</td>
              <td>{overs(a.balls)}</td>
              <td>{a.maidens}</td>
              <td>{a.runs}</td>
              <td>{a.wickets}</td>
              <td>{rate(a.runs, a.balls).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
function dot(d: Delivery) {
  return d.cmd.out ? 'W' : d.cmd.extra ? d.runs + d.cmd.extra : d.runs
}
function History({ board: b }: { board: Board }) {
  const [held, pause] = useState<Delivery[] | null>(null),
    ref = useRef<HTMLDivElement>(null)
  const rows = held ?? b.deliveries
  const unread = b.deliveries.filter((d) => d.id > (rows.at(-1)?.id ?? 0)).length
  return (
    <section className="feed">
      <div
        className="history"
        ref={ref}
        tabIndex={0}
        aria-label="Earlier deliveries"
        onScroll={(e) => {
          if (e.currentTarget.scrollTop < 2) pause(null)
          else if (!held) pause(b.deliveries)
        }}
      >
        {rows.length < 2 && <p className="empty">Earlier deliveries will appear here.</p>}
        {rows
          .slice(0, -1)
          .reverse()
          .map((d) => (
            <article key={d.id}>
              <b>{overs(d.num)}</b>
              <span className={'marker m' + dot(d)}>{dot(d)}</span>
              <div>
                {(!d.text.includes(d.bowler) || !d.text.includes(d.striker)) && (
                  <strong>
                    {d.bowler} to {d.striker}
                  </strong>
                )}
                <p>{d.text}</p>
              </div>
              <small>
                {d.total}/{d.lost}
              </small>
            </article>
          ))}
      </div>
      {held && (
        <button
          className="jump"
          onClick={() => {
            pause(null)
            ref.current!.scrollTop = 0
          }}
        >
          <ArrowUp size={14} />
          {unread > 0 ? unread + ' new · ' : ''}Jump to latest
        </button>
      )}
    </section>
  )
}
function PastMeetings({ id }: { id: string }) {
  const [games, set] = useState<{ id: string; date: string; result: string }[]>([])
  useEffect(() => {
    void api('/api/matches/' + encodeURIComponent(id) + '/head-to-head')
      .then(set)
      .catch(() => {})
  }, [id])
  if (!games.length) return null
  return (
    <section className="sheet">
      <h3>Head to head · recent meetings</h3>
      {games.map((m) => (
        <a className="eventRow" key={m.id} href={'#/match/' + m.id}>
          {new Date(m.date).toLocaleDateString()} · {m.result}
        </a>
      ))}
    </section>
  )
}
function Forecast({ id }: { id: string }) {
  const [info, set] = useState<{ bucket?: string; source: string; context: string }>()
  const [error, fail] = useState(false)
  useEffect(() => {
    let active = true
    void api('/api/matches/' + id + '/forecast')
      .then((v) => {
        if (active) set(v)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [id])
  return (
    <div className="forecast" role="status">
      <Sparkles size={19} />
      <div>
        <strong>{info?.bucket ? info.source + ' · ' + info.bucket + ' runs' : 'Over forecast'}</strong>
        <p>
          {error
            ? 'Forecast unavailable. You can still make a pick.'
            : !info
              ? 'Checking the innings…'
              : info.bucket
                ? info.context + ' · Estimate only'
                : 'Available after the first legal delivery.'}
        </p>
      </div>
    </div>
  )
}
function TeamCard({ b, c }: { b: Board; c: Setup }) {
  const [team, pick] = useState('')
  const chosen = team === '' ? (b.periods.at(-1)?.team ?? c.first) : Number(team)
  const periods = b.periods.filter((p) => p.team === chosen)
  return (
    <>
      <label className="teamSwitch">
        Batting team
        <select aria-label="Batting team" value={team} onChange={(e) => pick(e.target.value)}>
          <option value="">Current innings</option>
          {c.teams.map((t, i) => (
            <option key={t.code} value={i}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {!periods.length ? (
        <p className="empty">{c.teams[chosen].name} have yet to bat.</p>
      ) : (
        periods.map((p, i) => (
          <div key={i}>
            {periods.length > 1 && <h3 className="periodHeading">Innings {b.periods.indexOf(p) + 1}</h3>}
            <Innings p={p} c={c} />
          </div>
        ))
      )}
    </>
  )
}
function mergeChats(old: Chat[], added: Chat[]) {
  return [...new Map([...old, ...added].map((m) => [m.id, m])).values()]
    .sort((a, b) => b.created - a.created)
    .slice(0, 60)
}
export default function Hosted({
  id,
  session,
  login,
}: {
  id: string
  session: Session | null
  login: () => void
}) {
  const [chats, chat] = useState<Chat[]>([]),
    [leaders, rank] = useState<Leader[]>([]),
    [rankRev, refreshRank] = useState(0),
    [socialError, socialFail] = useState('')

  const key = 'fixture:' + id
  const [fixture, set] = useState<Fixture | null>(() => read(key)),
    [online, link] = useState(false),
    [issue, fail] = useState(''),
    [tab, select] = useState('Live'),
    [fresh, mark] = useState(0)
  const { quiet, limited, effects } = useConditions()
  const [reset, resetFeed] = useState(0)
  const [slow, lag] = useState(false)
  useEffect(() => {
    document.documentElement.dataset.effects = effects
    document.documentElement.dataset.scenery = online && !limited && !slow ? 'on' : 'off'
    document.documentElement.dataset.motion = online && !quiet ? 'on' : 'off'
    if (!online || quiet) mark(0)
    return () => {
      document.documentElement.dataset.motion = 'off'
    }
  }, [quiet, online, slow, limited, effects])
  useEffect(() => {
    let active = true,
      latest: Fixture | null = read(key)
    const clock = new DeliveryTiming()
    let removed = false
    function unavailable() {
      if (!active || removed) return
      removed = true
      latest = null
      forgetFixture(id)
      set(null)
      link(false)
      fail('This match is no longer available.')
    }
    function replace(f: Fixture) {
      if (removed || !active || !f || (latest && latest.version > f.version)) return
      latest = f
      set(f)
      fail('')
    }
    async function refresh() {
      try {
        const f = await api('/api/matches/' + encodeURIComponent(id))
        if (!latest || f.version > latest.version) replace(f)
      } catch (e: any) {
        if (e.status === 404) unavailable()
        else if (active && !removed) fail('Unable to retrieve this match.')
      }
    }
    if (!latest) void refresh()
    let connected = false
    const stop = watch(
      id,
      (msg) => {
        if (msg.type === 'removed') return unavailable()
        if (removed) return
        if (msg.type === 'chat') {
          chat((old) => mergeChats(old, [msg]))
          return
        }
        if (msg.type === 'leaderboard') {
          rank(msg.leaders)
          refreshRank(msg.version)
          return
        }
        if (msg.type === 'ready') {
          clock.sync(msg.handshake, msg.serverTime)
          lag(clock.slow)
          resetFeed((x) => x + 1)
          mark(0)
          latest = null
          replace(msg.fixture)
          return
        }
        if (!latest) return
        if (msg.type === 'line' && msg.version === latest.version)
          replace({
            ...latest,
            board: {
              ...latest.board,
              deliveries: latest.board.deliveries.map((d) =>
                d.id === msg.id ? { ...d, text: msg.text } : d,
              ),
            },
          })
        if (msg.type !== 'revision' || msg.version <= latest.version) return
        if (msg.fixture) {
          resetFeed((x) => x + 1)
          mark(0)
          replace(msg.fixture)
          return
        }
        if (msg.version !== latest.version + 1) {
          mark(0)
          resetFeed((x) => x + 1)
          void refresh()
          return
        }
        const prev = latest.board.deliveries
        const more = msg.count === prev.length + 1
        const deliveries = more
          ? [...prev, msg.latest]
          : msg.count === 1 && prev.length > 1
            ? [msg.latest]
            : prev
        const play =
          (more || (msg.count === 1 && prev.length > 1 && msg.latest?.id > (prev.at(-1)?.id ?? 0))) &&
          clock.accept(msg.updated) &&
          !document.hidden &&
          document.documentElement.dataset.effects !== 'off'
        lag(clock.slow)
        mark(play ? msg.version : 0)
        replace({
          ...latest,
          board: { ...msg.board, deliveries },
          version: msg.version,
          updated: msg.updated,
        })
      },
      (on) => {
        connected = on
        link(on)
      },
    )
    const poll = setInterval(() => {
      if (!removed && !connected && navigator.onLine && !document.hidden) void refresh()
    }, 2500)
    return () => {
      clearInterval(poll)
      active = false
      stop()
    }
  }, [id])
  useEffect(() => {
    if (fixture) save(key, fixture)
  }, [key, fixture])
  useEffect(() => {
    if (!online) return
    let active = true
    const base = '/api/matches/' + encodeURIComponent(id)
    socialFail('')
    if (tab === 'Fan chat')
      void api(base + '/chat')
        .then((r) => {
          if (active) chat((old) => mergeChats(old, r.messages))
        })
        .catch(() => {
          if (active) socialFail('Chat unavailable. Reopen the tab to retry.')
        })
    if (tab === 'Leaderboard')
      void api(base + '/leaderboard')
        .then((r) => {
          if (active) rank(r.leaderboard)
        })
        .catch(() => {
          if (active) socialFail('Rankings unavailable. Reopen the tab to retry.')
        })
    return () => {
      active = false
    }
  }, [online, id, tab, rankRev])
  if (!fixture)
    return (
      <main className="empty" role="status">
        {issue && (
          <p>
            <a href="#/">Back to matches</a>
          </p>
        )}
        {issue || (!navigator.onLine ? 'Offline · this match has not been cached.' : 'Loading match…')}
      </main>
    )
  const { setup: c, board: b } = fixture,
    p = b.periods.at(-1),
    last = b.deliveries.at(-1),
    bowler = p?.bowl.find((x) => x.name === p.bowler)
  const animated = fresh === fixture.version && !quiet && online
  const outcome =
    last &&
    (b.status === 'completed'
      ? 'win'
      : last.moment === 'Hat-trick'
        ? 'hat-trick'
        : last.moment === '100'
          ? 'hundred'
          : last.moment
            ? 'fifty'
            : last.cmd.out
              ? 'wicket'
              : last.cmd.bat === 4
                ? 'four'
                : last.cmd.bat === 6
                  ? 'six'
                  : 'standard')
  const was = last && last.innings < b.periods.length
  const target = nextHosted(b)
  const mainTabs = ['Live', 'Scorecard', 'Fan chat', 'Predict', 'Ask']
  const icons = [Radio, Table2, MessagesSquare, Target, Sparkles]
  const tabs = ['Overs', 'Partnerships', 'Statistics', 'Playing XI', 'Match info', 'Leaderboard']
  return (
    <main className="wrap hosted">
      {animated && outcome && <Burst key={fixture.version} kind={was ? 'innings' : outcome} />}
      <div className="pinned">
        <section className="matchScore" data-banner={bannerFor(id, c.banner)}>
          <div className="eyebrow">
            <b className={'state ' + (online ? b.status : '')}>
              {online ? b.status : 'Offline · saved'}
            </b>
            <span className="matchCup">
              {c.format} {fixture.sample ? '· Demo' : ''} ·{' '}
              {online ? c.tournament : new Date(fixture.updated).toLocaleString()}
            </span>
            {online && <EffectSettings />}
          </div>
          {c.teams.map((t, i) => (
            <div className="fixtureRow" key={t.code}>
              {emblem(t.code)}
              <strong>{t.code}</strong>
              <span
                key={i === p?.team ? fresh : 'idle'}
                className={animated && i === p?.team ? 'changed' : ''}
              >
                {b.periods
                  .filter((v) => v.team === i)
                  .map((v) => v.runs + '/' + v.lost + ' (' + v.overs + ')')
                  .join(' & ') || 'Yet to bat'}
              </span>
            </div>
          ))}
          <div className="situation">{p ? situation(b, c) : new Date(c.date).toLocaleString()}</div>
          {p && (p.target > 0 || p.free) && (
            <div className="chase">
              {p.target > 0 ? 'CRR ' + p.rate.toFixed(2) : ''}{' '}
              {p.target > 0 && (
                <>
                  {' '}
                  · Target {p.target}{' '}
                  {p.limit && !p.closed
                    ? ' · RRR ' + rate(Math.max(0, p.target - p.runs), p.limit * 6 - p.balls).toFixed(2)
                    : ''}
                </>
              )}{' '}
              {p.free && ' · Free hit'}
            </div>
          )}
        </section>
        {p && !p.closed && (
          <button className="players" onClick={() => select('Scorecard')}>
            {[p.striker, p.partner].map((x, i) => {
              const a = p.bat.find((v) => v.name === x)
              return (
                <span key={i}>
                  <span>
                    {x.split(' ').at(-1) || 'Next in'}
                    {!i && x && <i className="bat" />}
                  </span>
                  <strong>
                    {a?.runs ?? 0} <small>({a?.balls ?? 0})</small>
                  </strong>
                </span>
              )
            })}
            <span>
              <span>{p.bowler.split(' ').at(-1) || 'New over'}</span>
              <strong>
                {bowler?.wickets ?? 0}/{bowler?.runs ?? 0}
              </strong>
            </span>
          </button>
        )}
        {last && (
          <div
            className={'latest ' + (animated ? 'arrived' : '')}
            data-event={was ? 'innings' : outcome}
            key={last.id}
          >
            <div className="stamp">
              <span className={'marker m' + dot(last)}>{dot(last)}</span>
            </div>
            <div className="latestText">
              <div className="latestHead">
                <strong>
                  {was ? 'Innings break' : last.moment || (outcome === 'standard' ? 'Latest' : outcome)}
                </strong>
                <b>{overs(last.num)}</b>
                <span>
                  {last.text.includes(last.bowler) && last.text.includes(last.striker)
                    ? 'Innings ' + last.innings
                    : last.bowler + ' to ' + last.striker}
                </span>
              </div>
              <p aria-live="polite">{last.text}</p>
            </div>
          </div>
        )}
      </div>
      <section className="panel hostContent">
        <div className="fanNav">
          {mainTabs.map((t, i) => {
            const Icon = icons[i]
            return (
              <button key={t} aria-pressed={tab === t} onClick={() => select(t)}>
                <Icon size={18} />
                {t}
              </button>
            )
          })}
        </div>
        {!['Fan chat', 'Predict', 'Ask', 'Leaderboard'].includes(tab) && (
          <div className="switches">
            {tabs.map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => select(t)}>
                {t === 'Leaderboard' && <Trophy size={14} />}
                {t}
              </button>
            ))}
          </div>
        )}
        {socialError && <p role="alert">{socialError}</p>}
        {tab === 'Fan chat' ? (
          <ChatRoom session={session} login={login} chats={chats} matchId={id} />
        ) : tab === 'Ask' ? (
          <Ask matchId={id} />
        ) : tab === 'Leaderboard' ? (
          <section className="sheet">
            <Leaders rows={leaders} hosted />
          </section>
        ) : tab === 'Predict' ? (
          <div className="fanPicks">
            {target ? (
              <>
                <Prediction
                  key={session?.user.id}
                  session={session}
                  login={login}
                  leaders={() => select('Leaderboard')}
                  hosted={{ id, target, refresh: rankRev, team: c.teams[p?.team ?? c.first].name }}
                />
                <Forecast key={JSON.stringify(target) + ':' + !!p?.balls + ':' + rankRev} id={id} />
              </>
            ) : (
              <p className="empty">
                {b.status === 'completed' ? 'Match completed.' : 'No open over to predict right now.'}
              </p>
            )}
            <button className="openRanks" onClick={() => select('Leaderboard')}>
              <Trophy size={16} />
              View leaderboard
            </button>
          </div>
        ) : tab === 'Live' ? (
          <History key={reset} board={b} />
        ) : tab === 'Scorecard' ? (
          <TeamCard b={b} c={c} />
        ) : (
          <>
            <Insights board={b} setup={c} section={tab} />
            {tab === 'Statistics' && !fixture.sample && <PastMeetings id={id} />}
          </>
        )}
      </section>
    </main>
  )
}
