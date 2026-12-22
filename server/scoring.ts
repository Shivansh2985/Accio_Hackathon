import { z } from 'zod'
import {
  formats,
  banners,
  roles,
  sortedPlayers,
  dismissals,
  operations,
  type Setup,
  type Period,
  type Command,
  type Board,
  type Entry,
  type Delivery,
} from '../shared/host.ts'
import { rate, overs } from '../shared/game.ts'
const word = z.string().trim().min(1).max(48)
const small = z.number().int().min(0).max(99)
const playerRoles = z
  .record(word, z.enum(roles))
  .refine((x) => Object.keys(x).length <= 30, 'Too many player roles.')
  .optional()
export const team = z
  .object({
    name: word,
    code: z
      .string()
      .trim()
      .regex(/^[A-Z0-9]{2,5}$/),
    roles: playerRoles,
    players: z.array(word).min(2).max(30),
  })
  .refine((t) => new Set(t.players).size === t.players.length)
export const setup = z.object({
  banner: z.enum(banners).optional(),
  title: z.string().trim().max(100),
  venue: z.string().trim().max(100),
  date: z.string().max(40),
  tournament: z.string().trim().max(100),
  format: z.enum(formats),
  overs: z.number().int().min(1).max(500),
  teams: z
    .array(
      z.object({
        roles: playerRoles,
        name: z.string().trim().max(48),
        code: z.string().trim().toUpperCase().max(5),
        players: z.array(z.string().trim().max(48)).max(30),
      }),
    )
    .length(2),
  size: z.number().int().min(2).max(11),
  first: z.number().int().min(0).max(1),
  toss: z.number().int().min(0).max(1),
  openers: z.array(z.string().max(48)).max(2),
  bowler: z.string().max(48),
  subs: z.boolean(),
  superOver: z.boolean(),
  featured: z.boolean(),
  provider: z.enum(['gemini', 'local', 'template']),
  language: z.enum(['en', 'hi']),
})
export const command = z
  .object({
    kind: z.enum(operations),
    bat: small.optional(),
    extra: z.enum(['wd', 'nb', 'b', 'lb']).optional(),
    extras: small.optional(),
    out: z.enum(dismissals).optional(),
    fielder: word.optional(),
    nonStriker: z.boolean().optional(),
    note: z.string().trim().max(300).optional(),
    amount: z.number().int().positive().max(9999).optional(),
    striker: word.optional(),
    partner: word.optional(),
    bowler: word.optional(),
    who: word.optional(),
    replacement: word.optional(),
    overthrows: small.optional(),
    ends: small.optional(),
  })
  .strict()
export function requireRule(condition: unknown, message: string, statusCode = 400): asserts condition {
  if (!condition) throw Object.assign(new Error(message), { statusCode })
}
export function validate(c: Setup) {
  requireRule(
    c.title && c.venue && c.tournament && Number.isFinite(Date.parse(c.date)),
    'Complete the match details.',
  )
  for (const t of c.teams) {
    requireRule(/^[A-Z0-9]{2,5}$/.test(t.code), 'Use 2–5 letters or numbers for the team code.')
    requireRule(
      new Set(t.players.map((n) => n.toLowerCase())).size === t.players.length,
      'Each player needs a distinct name in ' + t.name + '.',
    )
    team.parse(t)
    requireRule(t.players.length >= c.size, 'Complete the playing sides.')
  }
  requireRule(
    c.teams[0].code !== c.teams[1].code &&
      c.teams[0].name.toLowerCase() !== c.teams[1].name.toLowerCase(),
    'Teams need distinct names and codes.',
  )
  requireRule(
    c.openers.length === 2 &&
      c.openers[0] !== c.openers[1] &&
      c.openers.every((x) => c.teams[c.first].players.slice(0, c.size).includes(x)) &&
      c.teams[1 - c.first].players.slice(0, c.size).includes(c.bowler),
    'Choose eligible opening players.',
  )
}
export function blank(c: Setup): Board {
  return {
    status: 'upcoming',
    result: '',
    periods: [],
    deliveries: [],
    squads: c.teams.map((t) => t.players.slice(0, c.size)),
    tied: false,
  }
}
function begin(b: Board, c: Setup, side: number, target = 0, superOver = false) {
  const squad = b.squads[side]
  const opening = !b.periods.length
  b.status = 'live'
  b.result = ''
  b.tied = false
  b.periods.push({
    team: side,
    super: superOver,
    runs: 0,
    lost: 0,
    balls: 0,
    overs: '0.0',
    rate: 0,
    limit: superOver ? 1 : c.format === 'Test' ? 0 : c.overs,
    target,
    striker: opening ? c.openers[0] : squad[0],
    partner: opening ? c.openers[1] : squad[1],
    bowler: opening ? c.bowler : sortedPlayers(c.teams[1 - side], b.squads[1 - side], 'Bowler')[0],
    prev: '',
    charged: 0,
    free: false,
    closed: false,
    bat: [],
    bowl: [],
    extras: {},
    reason: '',
  })
}
function finish(b: Board, c: Setup, p: Period, why: string) {
  p.closed = true
  p.reason = why
  p.free = false
  const next = 1 - p.team
  if (c.format === 'Test' && !p.super && b.periods.length < 4) {
    const lead = b.periods.reduce((sum, v) => sum + (v.team === p.team ? v.runs : -v.runs), 0)
    if (b.periods.length === 3 && lead < 0) {
      b.status = 'completed'
      b.result = c.teams[next].name + ' won by an innings and ' + -lead + ' runs'
      return
    }
    begin(b, c, next, b.periods.length === 3 ? lead + 1 : 0)
    return
  }
  if (!p.target) {
    begin(b, c, next, p.runs + 1, p.super)
    return
  }
  const difference = p.target - 1 - p.runs
  b.tied = difference === 0
  b.status = 'completed'
  b.result =
    difference === 0
      ? 'Match tied'
      : difference > 0
        ? c.teams[next].name + ' won by ' + difference + ' run' + (difference === 1 ? '' : 's')
        : c.teams[p.team].name + ' won by ' + (wicketLimit(c, p) - p.lost) + ' wickets'
}
function wicketLimit(c: Setup, p: Period) {
  return Math.min(c.size - 1, p.super ? 2 : 10)
}
function batter(p: Period, name: string) {
  let a = p.bat.find((v) => v.name === name)
  if (!a) {
    a = { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: '' }
    p.bat.push(a)
  }
  return a
}
function add(p: Period, key: string, n: number) {
  p.extras[key] = (p.extras[key] || 0) + n
}
export function describe(d: Delivery, c: Setup, side: number) {
  const x = d.cmd
  if (x.note) return x.note
  const extra = x.extra ? { wd: 'wide', nb: 'no-ball', b: 'bye', lb: 'leg bye' }[x.extra] : ''
  const dismissed = x.nonStriker ? d.partner : d.striker
  const score = c.teams[side].code + ' ' + d.total + '/' + d.lost + '.'
  const names = d.bowler + ' to ' + d.striker
  const out = x.out
    ? dismissed +
      ' ' +
      x.out +
      (x.fielder ? (x.out === 'run out' ? ' (' + x.fielder + ')' : ' by ' + x.fielder) : '')
    : ''
  if (c.language === 'hi')
    return [d.bowler + ' की गेंद पर ' + d.striker, out, extra, d.runs + ' रन', score]
      .filter(Boolean)
      .join(' · ')
  const runs = d.runs + ' run' + (d.runs === 1 ? '' : 's')
  const detail = extra
    ? x.extra === 'nb' && x.bat
      ? x.bat + ' off the bat plus a no-ball'
      : runs + ' (' + extra + ')'
    : x.overthrows
      ? runs + ' including ' + x.overthrows + ' in overthrows'
      : d.runs
        ? runs
        : 'No run'
  if (x.out) {
    if (['retired hurt', 'retired out', 'timed out'].includes(x.out)) return out + '. ' + score
    return (
      d.bowler +
      ' to ' +
      d.striker +
      ' — ' +
      (x.nonStriker ? out : out.slice(d.striker.length + 1)) +
      (d.runs ? ', ' + detail : '') +
      '. ' +
      score
    )
  }
  if (!extra && !x.overthrows && (x.bat === 4 || x.bat === 6))
    return (
      (x.bat === 6 ? 'Six! ' : 'Four! ') +
      d.striker +
      ' takes ' +
      runs +
      ' off ' +
      d.bowler +
      '. ' +
      score
    )
  const context =
    x.extra === 'wd'
      ? ' Re-bowl this delivery.'
      : x.extra === 'nb' && c.format !== 'Test'
        ? ' Free hit next.'
        : ''
  return names + ' — ' + detail + '.' + context + ' ' + score
}
export function applyEvent(b: Board, c: Setup, e: Entry) {
  const x = e.cmd,
    k = x.kind
  const p = b.periods.at(-1)
  if (x.fielder)
    requireRule(
      k === 'ball' &&
        !!x.out &&
        ['caught', 'run out', 'stumped'].includes(x.out) &&
        p &&
        b.squads[1 - p.team].includes(x.fielder),
      'Select a current fielder for a catch, stumping or run-out.',
    )
  if (k === 'start') {
    requireRule(b.status === 'upcoming', 'Already started.')
    begin(b, c, c.first)
    return
  }
  if (k === 'super') {
    requireRule(b.tied && c.superOver && c.format !== 'Test', 'Super over unavailable.')
    begin(b, c, b.periods.at(-1)!.team, 0, true)
    return
  }
  requireRule(p && (b.status === 'live' || b.status === 'paused'), 'Match is not live.')
  if (k === 'resume') {
    requireRule(b.status === 'paused', 'Play is already live.')
    b.status = 'live'
    b.result = ''
    return
  }
  if (k === 'abandon' || k === 'draw') {
    requireRule(k === 'abandon' || c.format === 'Test', 'Draw requires Test format.')
    b.status = 'completed'
    p.closed = true
    b.result = k === 'abandon' ? 'Match abandoned' : 'Match drawn'
    return
  }
  requireRule(b.status === 'live', 'Resume play before scoring.')
  if (k === 'pause') {
    b.status = 'paused'
    b.result = x.note || 'Play suspended'
    return
  }
  if (k === 'declare' || k === 'forfeit') {
    requireRule(
      c.format === 'Test' && (k === 'declare' || (!p.balls && !p.runs && !p.lost)),
      'Check Test innings rules.',
    )
    finish(b, c, p, k)
    return
  }
  if (k === 'substitute') {
    const i = b.squads.findIndex(
      (s, j) => s.includes(x.who!) && c.teams[j].players.slice(c.size).includes(x.replacement!),
    )
    requireRule(
      c.subs &&
        i >= 0 &&
        !b.squads[i].includes(x.replacement!) &&
        !p.bat.some((a) => a.name === x.who && a.out),
      'Select an eligible substitute from the same team.',
    )
    b.squads[i][b.squads[i].indexOf(x.who!)] = x.replacement!
    for (const key of (i === p.team ? ['striker', 'partner'] : ['bowler']) as (
      'striker' | 'partner' | 'bowler'
    )[])
      if (p[key] === x.who) p[key] = x.replacement!
    return
  }
  if (k === 'select') {
    const a = x.striker ?? p.striker,
      n = x.partner ?? p.partner,
      o = x.bowler ?? p.bowler
    requireRule(
      a !== n &&
        [a, n].every(
          (name) =>
            b.squads[p.team].includes(name) &&
            !p.bat.some((v) => v.name === name && v.out && v.out !== 'retired hurt'),
        ),
      'Choose two eligible batters.',
    )
    requireRule(
      b.squads[1 - p.team].includes(o) && o !== p.prev,
      'Choose an eligible bowler, different from the previous over.',
    )
    if (p.limit >= 5 && !p.super)
      requireRule(
        (p.bowl.find((v) => v.name === o)?.balls || 0) < Math.ceil(p.limit / Math.min(5, c.size)) * 6,
        'Bowler has finished their spell limit.',
      )
    if (b.deliveries.at(-1)?.innings === b.periods.length) {
      requireRule(
        [p.striker, p.partner].every((name) => !name || name === a || name === n),
        'Retire or substitute the outgoing batter first.',
      )
      requireRule(
        !p.bowler || p.bowler === o,
        'Change the bowler at the end of the over or correct the selection.',
      )
    }
    p.striker = a
    p.partner = n
    p.bowler = o
    for (const name of [a, n]) {
      const active = p.bat.find((v) => v.name === name)
      if (active?.out === 'retired hurt') active.out = ''
    }
    return
  }
  if (k === 'target' || k === 'penalty') {
    requireRule(x.amount, 'Enter a positive number.')
    if (k === 'target') {
      requireRule(p.target && c.format !== 'Test', 'A revised target requires a chase.')
      p.target = x.amount
    } else {
      p.runs += x.amount
      add(p, 'penalty', x.amount)
      p.rate = rate(p.runs, p.balls)
    }
    if (p.target && p.runs >= p.target) finish(b, c, p, 'target')
    return
  }
  requireRule(k === 'ball' && p.striker && p.partner && p.bowler, 'Choose players first.')
  const bat = x.bat ?? 0,
    ext = x.extras ?? 0,
    ot = x.overthrows ?? 0
  const wd = x.extra === 'wd',
    nb = x.extra === 'nb',
    byes = x.extra === 'b' || x.extra === 'lb'
  const retired = x.out === 'retired hurt' || x.out === 'retired out' || x.out === 'timed out'
  const legal = !wd && !nb && !retired
  requireRule(
    (x.extra ? ext > 0 : ext === 0) && (!(wd || byes) || !bat) && (!nb || ext === 1 || !bat),
    'Invalid bat runs or extras.',
  )
  requireRule(!retired || !(bat + ext + ot), 'Retirement or timeout cannot score runs.')
  requireRule(!x.nonStriker || x.out === 'run out', 'Only a run-out may dismiss the non-striker.')
  if (x.out && !retired) {
    requireRule(
      !(nb || p.free) || ['run out', 'obstructing the field', 'hit ball twice'].includes(x.out),
      'Dismissal invalid on a no-ball or free hit.',
    )
    requireRule(
      !wd || ['stumped', 'run out', 'hit wicket', 'obstructing the field'].includes(x.out),
      'Invalid wide dismissal.',
    )
    requireRule(
      ['run out', 'obstructing the field'].includes(x.out) || !(bat + ot + (wd ? 0 : ext)),
      'Invalid runs on dismissal.',
    )
  }
  const runs = bat + ext + ot,
    completed = x.ends ?? bat + ext + ot - Number(wd || nb)
  requireRule(completed <= runs - Number(wd || nb), 'Completed runs exceed the delivery total.')
  const who = x.nonStriker ? p.partner : p.striker
  const a = batter(p, p.striker)
  batter(p, p.partner)
  let o = p.bowl.find((v) => v.name === p.bowler)
  if (!o) {
    o = { name: p.bowler, runs: 0, balls: 0, wickets: 0, maidens: 0, streak: 0 }
    p.bowl.push(o)
  }
  const credit = bat + (byes || wd ? 0 : ot)
  const charged = byes ? 0 : runs
  const moment = [50, 100, 150, 200, 250, 300].find((v) => a.runs < v && a.runs + credit >= v)
  if (x.extra) add(p, x.extra, ext + (wd || byes ? ot : 0))
  a.runs += credit
  if (!wd && !retired) a.balls++
  if (!ot && bat === 4) a.fours++
  if (!ot && bat === 6) a.sixes++
  const over = Math.floor(p.balls / 6) + 1
  const d: Delivery = {
    id: e.id,
    at: e.at,
    innings: b.periods.length,
    over,
    legal,
    num: p.balls + Number(legal),
    striker: p.striker,
    partner: p.partner,
    bowler: p.bowler,
    total: p.runs + runs,
    runs,
    lost: p.lost,
    cmd: x,
    text: '',
    moment: moment ? String(moment) : '',
  }
  p.runs += runs
  o.runs += charged
  p.charged += charged
  if (legal) {
    p.balls++
    o.balls++
    p.free = false
  }
  if (nb && c.format !== 'Test') p.free = true
  const credited = x.out && ['caught', 'bowled', 'lbw', 'stumped', 'hit wicket'].includes(x.out)
  if (!retired) o.streak = credited ? o.streak + 1 : 0
  if (credited) o.wickets++
  if (o.streak === 3 && credited) d.moment = 'Hat-trick'
  if (x.out) {
    requireRule(!(p.target && p.runs >= p.target), 'Target reached before this dismissal.')
    batter(p, who).out = x.out + (x.fielder ? ' (' + x.fielder + ')' : '')
    if (x.out !== 'retired hurt') p.lost++
    if (x.nonStriker) p.partner = ''
    else p.striker = ''
  }
  const overEnd = legal && p.balls % 6 === 0
  if (completed % 2 !== Number(overEnd)) [p.striker, p.partner] = [p.partner, p.striker]
  if (overEnd) {
    if (!p.charged) o.maidens++
    p.charged = 0
    p.prev = p.bowler
    p.bowler = ''
  }
  p.overs = overs(p.balls)
  p.rate = rate(p.runs, p.balls)
  d.lost = p.lost
  d.text = describe(d, c, p.team)
  b.deliveries.push(d)
  if (p.target && p.runs >= p.target) finish(b, c, p, 'target')
  else if (p.lost >= wicketLimit(c, p)) finish(b, c, p, 'all out')
  else if (p.limit && p.balls >= p.limit * 6) finish(b, c, p, 'overs')
}
export function project(c: Setup, entries: Entry[]) {
  const board = blank(c)
  for (const e of entries) applyEvent(board, c, e)
  return board
}
