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
export type Team = { name: string; code: string; players: string[] }
export type Setup = {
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
