import { ChatRoom, Ask, Prediction, Leaders } from './social'
import type { Session } from './data'
import { nextHosted, bannerFor, situation, type Board, type Fixture, type Period } from '../shared/host'
import type { Chat, Leader } from '../shared/game'
import { Sparkles, Trophy } from 'lucide-react'
import { useEffect, useState, useMemo, type ReactNode } from 'react'
import { watch } from './discovery'
import { MatchCentre, type MatchDialogs } from './centre'
import { MatchHeader, Figures, ScoreBook, Feed, type DisplayBall } from './match'
import { api, read, save, forgetFixture } from './data'
import { DeliveryTiming, useConditions } from './network'
import { Insights } from './insights'

// Fixture IDs also count scoring actions. Keep those IDs for updates and derive
// the ball label from legal deliveries before this delivery (including extras).
function displayBalls(b: Board): DisplayBall[] {
  return b.deliveries
    .map((d, i) => {
      const milestone = d.moment === '50' ? 'Fifty' : d.moment === '100' ? 'Hundred' : d.moment
      const before = d.num - Number(d.legal)
      return {
        seq: d.id,
        loop: b.loop ?? 1,
        innings: d.innings,
        over: d.over,
        ballInOver: (before % 6) + 1,
        striker: d.striker,
        bowler: d.bowler,
        bat: d.cmd.bat ?? 0,
        extra: d.cmd.extra,
        runs: d.runs,
        wicket: d.cmd.out === 'retired hurt' ? undefined : d.cmd.out,
        legal: d.legal,
        overEnd: d.legal && d.num % 6 === 0,
        inningsEnd: b.periods[d.innings - 1].closed && b.deliveries[i + 1]?.innings !== d.innings,
        milestones: milestone ? [milestone] : [],
        timestamp: d.at,
        commentary: d.text,
        score: { runs: d.total, wickets: d.lost, legalBalls: d.num },
      }
    })
    .reverse()
}

function batting(p: Period) {
  return [p.striker, p.partner].map(
    (name) =>
      p.bat.find((v) => v.name === name) ?? { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: '' },
  )
}
function bowling(p: Period) {
  return (
    p.bowl.find((v) => v.name === p.bowler) ?? {
      name: p.bowler,
      runs: 0,
      balls: 0,
      wickets: 0,
      maidens: 0,
      streak: 0,
    }
  )
}
function FixtureHeader({
  fixture,
  online,
  animated,
  balls,
  onDetails,
}: {
  fixture: Fixture
  online: boolean
  animated: boolean
  balls: DisplayBall[]
  onDetails: () => void
}) {
  const { id, board: b, setup: c } = fixture
  const p = b.periods.at(-1)
  const status = online
    ? b.status[0].toUpperCase() + b.status.slice(1)
    : navigator.onLine
      ? 'Reconnecting'
      : 'Offline'
  const teams = c.teams.map(({ name, code }, i) => {
    const periods = b.periods.filter((x) => x.team === i)
    const latest = periods.at(-1)
    return {
      name,
      code,
      previous: periods
        .slice(0, -1)
        .map((x) => x.runs + '/' + x.lost + ' (' + x.overs + ')')
        .join(' & '),
      card: latest && {
        runs: latest.runs,
        wickets: latest.lost,
        overs: latest.overs,
        legalBalls: latest.balls,
        runRate: latest.rate,
      },
    }
  })
  const line =
    b.result ||
    (!p
      ? 'Starts ' +
        new Date(c.date).toLocaleString([], {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : p.target
        ? situation(b, c)
        : c.teams[p.team].name +
          (b.periods.length === 1 ? ' are batting first' : ' batting · Innings ' + b.periods.length))
  return (
    <MatchHeader
      status={status}
      format={p?.super ? 'Super over' : c.format}
      competition={fixture.sample ? 'Demo match' : c.tournament || c.title}
      venue={c.venue}
      banner={bannerFor(id, c.banner)}
      teams={teams}
      innings={b.periods.length}
      active={p?.team ?? -1}
      balls={balls}
      animated={animated}
      ended={!p || p.closed || b.status === 'completed'}
      line={line}
      winner={b.status === 'completed' ? 'Match over' : ''}
      target={p?.target ?? 0}
      limit={p?.limit ?? 0}
      freeHit={!!p?.free}
      pair={p ? batting(p).filter((a) => !p.closed || a.name) : []}
      bowler={p && (!p.closed || p.bowler) ? bowling(p) : undefined}
      onDetails={onDetails}
    />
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
function Innings({ p, full = false }: { p: Period; full?: boolean }) {
  const bat = full ? p.bat : batting(p).filter((x) => x.name)
  const bowl = full ? p.bowl : p.bowler ? [bowling(p)] : []
  const total = full
    ? {
        runs: p.runs,
        wickets: p.lost,
        overs: p.overs,
        extras: Object.values(p.extras).reduce((a, v) => a + v, 0),
        breakdown: Object.entries(p.extras)
          .map(([k, v]) => k + ' ' + v)
          .join(' · '),
      }
    : undefined
  return <Figures bat={bat} bowl={bowl} striker={p.closed ? '' : p.striker} total={total} />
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
  modal,
  show,
  control,
}: MatchDialogs & {
  control: ReactNode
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
    if (tab === 'Fan chat' && modal !== 'Leaderboard')
      void api(base + '/chat')
        .then((r) => {
          if (active) chat((old) => mergeChats(old, r.messages))
        })
        .catch(() => {
          if (active) socialFail('Chat unavailable. Reopen the tab to retry.')
        })
    if (modal === 'Leaderboard')
      void api(base + '/leaderboard')
        .then((r) => {
          if (active) rank(r.leaderboard)
        })
        .catch(() => {
          if (active) socialFail('Rankings unavailable. Reopen the leaderboard to retry.')
        })
    return () => {
      active = false
    }
  }, [online, id, tab, modal, rankRev])
  const balls = useMemo(() => (fixture ? displayBalls(fixture.board) : []), [fixture?.board])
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
  const { setup: c, board: b } = fixture
  const p = b.periods.at(-1)
  const target = nextHosted(b)
  const openRanks = () => show('Leaderboard')
  const error = socialError && <p role="alert">{socialError}</p>
  return (
    <MatchCentre
      tab={tab}
      select={select}
      modal={modal}
      show={show}
      control={control}
      banner={
        <FixtureHeader
          fixture={fixture}
          online={online}
          balls={balls}
          animated={fresh > 0 && fresh === fixture.version && !quiet && online}
          onDetails={() => show('Player stats')}
        />
      }
      feed={<Feed key={reset + ':' + (b.loop ?? 1)} balls={balls} />}
      figures={
        <ScoreBook
          sides={c.teams.map((t, i) => ({ name: t.name, code: t.code, value: String(i) }))}
          periods={b.periods.map((x) => ({
            team: String(x.team),
            super: x.super,
            runs: x.runs,
            wickets: x.lost,
            overs: x.overs,
            body: <Innings p={x} full />,
          }))}
        />
      }
      insights={(section) => (
        <>
          <Insights board={b} setup={c} section={section} />
          {section === 'Statistics' && !fixture.sample && <PastMeetings id={id} />}
        </>
      )}
      details={p && <Innings p={p} />}
      chat={
        <>
          {error}
          <ChatRoom session={session} login={login} chats={chats} matchId={id} />
        </>
      }
      rankings={
        <>
          {error}
          <Leaders rows={leaders} hosted />
        </>
      }
      prediction={
        target ? (
          <Prediction
            key={session?.user.id}
            session={session}
            login={login}
            leaders={openRanks}
            hosted={{ id, target, refresh: rankRev, team: c.teams[p?.team ?? c.first].name }}
          >
            <Forecast key={JSON.stringify(target) + ':' + !!p?.balls + ':' + rankRev} id={id} />
          </Prediction>
        ) : (
          <section className="panel widget predict">
            <p className="empty">
              {b.status === 'completed' ? 'Match completed.' : 'No open over to predict right now.'}
            </p>
            <button className="openRanks" onClick={openRanks}>
              <Trophy size={16} />
              View leaderboard
            </button>
          </section>
        )
      }
      ask={<Ask matchId={id} />}
    />
  )
}
