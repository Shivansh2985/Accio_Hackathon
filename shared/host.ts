import type { State } from './game.ts'
export const formats = ['T10', 'T20', 'ODI', 'Test', 'Custom', 'Gully'] as const
export const dismissals = [
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'run out',
  'hit wicket',
  'retired hurt',
  'retired out',
  'obstructing the field',
  'timed out',
  'hit ball twice',
] as const
export const operations = [
  'start',
  'ball',
  'select',
  'substitute',
  'penalty',
  'pause',
  'resume',
  'target',
  'declare',
  'forfeit',
  'super',
  'abandon',
  'draw',
] as const
export type Command = {
  kind: (typeof operations)[number]
  bat?: number
  extra?: 'wd' | 'nb' | 'b' | 'lb'
  extras?: number
  out?: (typeof dismissals)[number]
  nonStriker?: boolean
  fielder?: string
  note?: string
  amount?: number
  striker?: string
  partner?: string
  bowler?: string
  replacement?: string
  who?: string
  overthrows?: number
  ends?: number
}
export const roles = ['Batter', 'Bowler', 'Allrounder', 'Keeper'] as const
export type PlayerRole = (typeof roles)[number]
export type Team = { name: string; code: string; players: string[]; roles?: Record<string, PlayerRole> }
export const banners = ['stadium', 'sunset', 'seam', 'violet'] as const
export type BannerId = (typeof banners)[number]
export const bannerLabels: Record<BannerId, string> = {
  stadium: 'Floodlights',
  sunset: 'Golden hour',
  seam: 'Red ball',
  violet: 'Night strike',
}
export function bannerFor(id: string, chosen?: BannerId): BannerId {
  return (
    chosen ??
    (
      {
        'sample-1': 'sunset',
        'sample-2': 'seam',
        'sample-3': 'violet',
        'sample-4': 'seam',
        'sample-5': 'sunset',
      } as Record<string, BannerId>
    )[id] ??
    'stadium'
  )
}
export function sortedPlayers(t: Team, names: string[], first: PlayerRole) {
  const rank = (x: string) => (t.roles?.[x] === first ? 0 : t.roles?.[x] === 'Allrounder' ? 1 : 2)
  return names.slice().sort((a, b) => rank(a) - rank(b))
}
export type Setup = {
  banner?: BannerId
  title: string
  tournament: string
  venue: string
  date: string
  format: (typeof formats)[number]
  overs: number
  teams: Team[]
  size: number
  toss: number
  first: number
  openers: string[]
  bowler: string
  superOver: boolean
  subs: boolean
  featured: boolean
  provider: 'local' | 'gemini' | 'template'
  language: 'en' | 'hi'
}
export function emptySetup(): Setup {
  return {
    title: '',
    tournament: '',
    venue: '',
    date: '',
    format: 'T20',
    overs: 20,
    size: 11,
    teams: [0, 1].map(() => ({ name: '', code: '', players: [] })),
    toss: 0,
    first: 0,
    openers: [],
    bowler: '',
    subs: true,
    superOver: true,
    featured: false,
    provider: 'local',
    language: 'en',
  }
}
export type Entry = { id: number; cmd: Command; at: number }
export type Person = {
  name: string
  runs: number
  balls: number
  fours: number
  sixes: number
  out: string
}
export type Bowling = {
  name: string
  runs: number
  balls: number
  wickets: number
  streak: number
  maidens: number
}
export type Period = {
  team: number
  runs: number
  lost: number
  balls: number
  overs: string
  rate: number
  limit: number
  target: number
  super: boolean
  striker: string
  partner: string
  bowler: string
  prev: string
  free: boolean
  closed: boolean
  charged: number
  bat: Person[]
  bowl: Bowling[]
  extras: Record<string, number>
  reason: string
}
export type Delivery = {
  id: number
  at: number
  innings: number
  over: number
  legal: boolean
  num: number
  striker: string
  partner: string
  bowler: string
  total: number
  runs: number
  lost: number
  cmd: Command
  text: string
  moment: string
}
export type Board = {
  loop?: number
  status: 'upcoming' | 'live' | 'paused' | 'completed'
  result: string
  periods: Period[]
  deliveries: Delivery[]
  squads: string[][]
  tied: boolean
}
export type Fixture = {
  id: string
  setup: Setup
  board: Board
  version: number
  sample: boolean
  updated: number
  role?: string
  draft?: boolean
}
export type Listing = {
  banner?: BannerId
  id: string
  title: string
  format: string
  tournament: string
  venue: string
  date: string
  teams: { name: string; code: string }[]
  scores: string[]
  status: string
  line: string
  featured: boolean
  sample: boolean
  version: number
}
export function situation(b: Board, c: Setup) {
  const p = b.periods.at(-1)
  if (!p || b.result) return b.result || 'Scheduled'
  const left = p.limit * 6 - p.balls
  return p.target
    ? c.teams[p.team].code +
        ' need ' +
        (p.target - p.runs) +
        (c.format === 'Test' && !p.super ? ' runs' : ' from ' + left + ' balls')
    : c.teams[p.team].name + ' batting · CRR ' + p.rate.toFixed(2)
}
export function listing(f: Fixture): Listing {
  const { id, setup: c, board: b, sample, version } = f
  return {
    id,
    version,
    sample,
    title: c.title,
    banner: bannerFor(id, c.banner),
    format: c.format,
    tournament: c.tournament,
    venue: c.venue,
    date: c.date,
    teams: c.teams.map(({ name, code }) => ({ name, code })),
    scores: c.teams.map(
      (_, i) =>
        b.periods
          .filter((p) => p.team === i)
          .map((p) => p.runs + '/' + p.lost + ' (' + p.overs + ')')
          .join(' & ') || 'Yet to bat',
    ),
    status: b.status,
    line: situation(b, c),
    featured: c.featured,
  }
}

// A wide or no-ball opens an over even when the count of legal balls is still zero.
export function nextHosted(board: Board) {
  const p = board.periods.at(-1)
  const loop = board.loop ?? 1
  if (board.status === 'upcoming') return { loop, innings: 1, over: 1 }
  if (!p || board.status !== 'live' || p.closed) return null
  const innings = board.periods.length
  const last = board.deliveries.at(-1)
  const over = last && last.innings === innings ? last.over + 1 : 1
  if (p.limit && over > p.limit) return null
  return { loop, innings, over }
}
export function wireBall(id: string, d: Delivery) {
  return {
    ...d,
    type: 'ball',
    matchId: id,
    seq: d.id,
    commentary: d.text,
    timestamp: d.at,
    score: {
      runs: d.total,
      wickets: d.lost,
      legalBalls: d.num,
      overs: Math.floor(d.num / 6) + '.' + (d.num % 6),
      runRate: d.num ? +((6 * d.total) / d.num).toFixed(2) : 0,
    },
  }
}

export function demoListing(s: State): Listing {
  const p = s.cards.at(-1)!,
    need = s.cards[0].runs + 1 - p.runs
  return {
    id: 'demo',
    title: 'India vs Australia',
    banner: 'stadium',
    sample: true,
    featured: true,
    format: 'T20',
    tournament: 'Krikbuzz Invitational',
    venue: 'Wankhede Stadium, Mumbai',
    date: '',
    version: s.seq,
    status: 'live',
    teams: [
      { name: 'India', code: 'IND' },
      { name: 'Australia', code: 'AUS' },
    ],
    scores: [0, 1].map((i) => {
      const a = s.cards[i]
      return a ? a.runs + '/' + a.wickets + ' (' + a.overs + ')' : 'Yet to bat'
    }),
    line:
      s.innings === 1
        ? 'India batting · CRR ' + p.runRate.toFixed(2)
        : p.ended
          ? need === 1
            ? 'Match tied'
            : need <= 0
              ? 'Australia won'
              : 'India won'
          : 'Australia need ' + need + ' from ' + (120 - p.legalBalls) + ' balls',
  }
}
