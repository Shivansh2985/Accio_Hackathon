import { useState, useEffect } from 'react'
import { players, teams, type Ball } from '../shared/game'
import { emptySetup, type Board, type Delivery } from '../shared/host'
import { api, type Centre } from './data'
import { Insights } from './insights'
const setup = {
  ...emptySetup(),
  toss: -1,
  title: 'India vs Australia',
  tournament: 'Krikbuzz Invitational',
  venue: 'Wankhede Stadium, Mumbai',
  teams: teams.map((name, i) => ({ name, players: players[i], code: i ? 'AUS' : 'IND' })),
}
function projectDemo(data: Centre, balls: Ball[]): Board {
  const active = players.map((x) => x.slice())
  const extras: Record<string, number>[] = [{}, {}]
  const deliveries = balls.map((d): Delivery => {
    const i = d.innings - 1
    const partner = active[i].slice(0, 2).find((x) => x !== d.striker)!
    if (d.wicket) active[i] = active[i].filter((x) => x !== d.striker)
    if (d.extra) extras[i][d.extra] = (extras[i][d.extra] ?? 0) + d.extras
    return {
      id: d.seq,
      at: d.timestamp,
      innings: d.innings,
      over: d.over,
      legal: d.legal,
      num: d.score.legalBalls,
      striker: d.striker,
      partner,
      bowler: d.bowler,
      total: d.score.runs,
      lost: d.score.wickets,
      runs: d.runs,
      cmd: { kind: 'ball', bat: d.bat, extra: d.extra, extras: d.extras, out: d.wicket },
      text: d.commentary,
      moment: d.milestones?.[0] || '',
    }
  })
  return {
    status: 'live',
    result: '',
    tied: false,
    squads: players,
    deliveries,
    periods: data.state.cards.map((c, i) => ({
      team: i,
      runs: c.runs,
      lost: c.wickets,
      balls: c.legalBalls,
      overs: c.overs,
      rate: c.runRate,
      limit: 20,
      target: i ? data.state.cards[0].runs + 1 : 0,
      super: false,
      striker: c.batters[c.striker]?.name,
      partner: c.batters[c.partner]?.name,
      bowler: c.bowlers[Math.floor(c.legalBalls / 6) % 5].name,
      prev: '',
      free: c.freeHit,
      closed: c.ended,
      charged: c.chargedThisOver,
      bat: c.batters,
      bowl: c.bowlers,
      extras: extras[i],
      reason: '',
    })),
  }
}
export default function DemoInsights({ data, section }: { data: Centre; section: string }) {
  const [history, set] = useState<Ball[]>([])
  const [error, fail] = useState(false)
  const { loop, seq, cards } = data.state
  const first = data.balls.at(-1)?.seq ?? seq + 1
  const latest = history.at(-1)?.seq ?? 0
  const missing = first > latest + 1
  useEffect(() => {
    let active = true
    if (!missing) return
    // Each illegal delivery adds at least one extra to the total.
    const since = Math.max(0, seq - cards.reduce((n, c) => n + c.legalBalls + c.extras, 0))
    api('/balls?since=' + since + '&before=' + (seq + 1))
      .then(({ balls }) => {
        if (active) {
          set(balls)
          fail(false)
        }
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [loop, missing])
  const rows = [...history.filter((x) => x.seq < first), ...data.balls.slice().reverse()].filter(
    (x) => x.loop === loop && x.seq <= seq,
  )
  if (missing || rows.at(-1)?.seq !== seq)
    return <p className="empty">{error ? 'Reconnect to load full innings data.' : 'Loading innings…'}</p>
  return <Insights board={projectDemo(data, rows)} setup={setup} section={section} />
}
