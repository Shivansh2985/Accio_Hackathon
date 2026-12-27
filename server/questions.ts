import { overs, teams, type State } from '../shared/game.ts'
import type { Fixture, Person, Bowling } from '../shared/host.ts'

type Innings = {
  side: number
  bat: Person[]
  bowl: Bowling[]
  runs: number
  wickets: number
  extras: number
  balls: number
  rate: number
}

function view(match: State | Fixture) {
  if ('cards' in match)
    return {
      sides: teams.map((name) => ({ name, code: name.slice(0, 3).toUpperCase() })),
      innings: match.cards.map((c, side): Innings => ({
        side,
        bat: c.batters.filter((b) => b.balls || b.out || b.runs),
        bowl: c.bowlers.slice(0, c.overRuns.length),
        runs: c.runs,
        wickets: c.wickets,
        extras: c.extras,
        balls: c.legalBalls,
        rate: c.runRate,
      })),
    }
  return {
    sides: match.setup.teams,
    innings: match.board.periods.map((p): Innings => ({
      side: p.team,
      bat: p.bat,
      bowl: p.bowl,
      runs: p.runs,
      wickets: p.lost,
      extras: Object.values(p.extras).reduce((a, b) => a + b, 0),
      balls: p.balls,
      rate: p.rate,
    })),
  }
}
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/[^\p{L}\p{M}\d]+/gu, ' ')
    .trim()
const count = (n: number, label: string) =>
  n +
  ' ' +
  (n === 1 ? label : label === 'six' ? 'sixes' : label === 'boundary' ? 'boundaries' : label + 's')
const singular = {
  wickets: 'wicket',
  maidens: 'maiden',
  fours: 'four',
  sixes: 'six',
  runs: 'run',
  boundaries: 'boundary',
} as const
const which = new Map([
  ['first', 0],
  ['1st', 0],
  ['second', 1],
  ['2nd', 1],
  ['third', 2],
  ['3rd', 2],
  ['fourth', 3],
  ['4th', 3],
])
const stop = new Set(
  (
    'a an the who whom which what whats right leading leads list how many much please ' +
    'can could you show tell give me us has have is are was were had did ' +
    'does do in of for by on at from so far today now currently overall till ' +
    'as during across this that match game whole entire both innings inning current live up player ' +
    'players team number with taken takes take taking took get got gets picked picking bagged grabbed ' +
    'claimed secured scored scores score made makes making hit hitting smashed struck conceded bowled bowling batting ' +
    'batter batsman bowler wickets run runs sixes fours boundaries extras maidens most more highest top best ' +
    'maximum max taker takers figures stats economy strike rate total kisne kon kaun ne li liye ' +
    'liya hai hain sabse kiske paas mein iss kitne kitni banaye maare kis abhi tak aaj ' +
    'bhi '
  )
    .trim()
    .split(' '),
)

// Only resolve requests whose entities and metrics can be bound to stored facts.
// The model never writes numbers, and a tie must not be broken by batting order.
export function scorecardQuestion(question: string, match: State | Fixture): string | undefined {
  let q = normalize(question)
    .replace(/\b(?:number of|as of now|so far|at the moment|right now|today s)\b/g, ' ')
    .replace(/\b(?:wkts?|wicket)\b/g, 'wickets')
    .replace(/\b(?:jyada|zyada|adhik)\b/g, 'most')
    .replace(/\bsix\b/g, 'sixes')
    .replace(/\bfour\b/g, 'fours')
    .replace(/\brun\b(?! rate)/g, 'runs')
    .replace(/\bboundary\b/g, 'boundaries')
    .replace(/\bmaiden\b/g, 'maidens')
    .replace(/\b(?:who s|whos)\b/g, 'who')
    .replace(/\s+/g, ' ')
    .trim()
  const { sides, innings } = view(match)
  if (!innings.length) return
  const ordinal = q.match(/\b(first|second|third|fourth|1st|2nd|3rd|4th) innings?\b/)
  const index = ordinal
    ? which.get(ordinal[1])
    : /\b(?:this|current) innings?\b/.test(q)
      ? innings.length - 1
      : undefined
  if (ordinal) q = q.replace(ordinal[0], 'innings')
  const scope = index !== undefined ? 'innings ' + (index + 1) : 'the match'
  const selected = index === undefined ? innings : innings.slice(index, index + 1)
  const bySide = sides.findIndex((t) =>
    [t.name, t.code].some((s) => (' ' + q + ' ').includes(' ' + normalize(s) + ' ')),
  )
  if (bySide >= 0) {
    for (const name of [sides[bySide].name, sides[bySide].code])
      q = (' ' + q + ' ').replace(' ' + normalize(name) + ' ', ' ').trim()
  }
  if (bySide >= 0 || /\b(?:match|game|innings)\b/.test(q))
    q = q.replace(/\b(?:run scorer|runs scorer|scorer)\b/g, 'runs')
  const tokens = q.split(' ')
  const has = (...words: string[]) => words.some((w) => tokens.includes(w))
  const leader = has('most', 'highest', 'top', 'leading', 'maximum', 'max', 'best', 'leads')
  const bowling = has('wickets', 'bowler', 'bowling', 'economy', 'maidens', 'conceded', 'bowled')
  const metric = has('wickets')
    ? 'wickets'
    : has('maidens')
      ? 'maidens'
      : has('sixes')
        ? 'sixes'
        : has('fours')
          ? 'fours'
          : has('boundaries')
            ? 'boundaries'
            : has('runs', 'scored', 'score')
              ? 'runs'
              : bowling
                ? 'wickets'
                : undefined
  const unknown = tokens.filter((t) => !stop.has(t))
  if (
    !unknown.length &&
    has('wickets') &&
    has('many', 'total', 'kitne', 'kitni') &&
    has('take', 'takes', 'taken', 'took', 'got', 'claimed', 'picked') &&
    !leader
  ) {
    const bowlingSides = selected.filter((p) => bySide < 0 || p.side !== bySide)
    if (!bowlingSides.length) return 'No bowling figures for that side yet.'
    const taken = bowlingSides.reduce((sum, p) => sum + p.bowl.reduce((n, r) => n + r.wickets, 0), 0)
    return (
      (bySide < 0 ? 'Bowlers' : sides[bySide].name) +
      ' have taken ' +
      count(taken, 'wicket') +
      ' in ' +
      scope +
      '.'
    )
  }
  if (!unknown.length && !leader) {
    const explicit =
      index !== undefined || bySide >= 0 || has('match', 'game', 'both', 'entire', 'whole')
    const list = explicit ? selected.filter((i) => bySide < 0 || i.side === bySide) : innings.slice(-1)
    if (!list.length) return 'That batting innings has not started yet.'
    if (
      has('runs') &&
      !has('who', 'which', 'bowler', 'batter', 'conceded') &&
      has('many', 'total', 'kitne', 'kitni', 'scored', 'score')
    ) {
      return list
        .map(
          (i) =>
            sides[i.side].name + ' scored ' + count(i.runs, 'run') + ' in ' + overs(i.balls) + ' overs.',
        )
        .join(' ')
    }
    if (has('extras'))
      return list.map((i) => sides[i.side].name + ' have ' + count(i.extras, 'extra') + '.').join(' ')
    if (has('run') && has('rate') && !has('strike'))
      return list
        .map((i) => sides[i.side].name + ' have a run rate of ' + i.rate.toFixed(2) + ' runs per over.')
        .join(' ')
    if (
      has('wickets') &&
      !has('who', 'which', 'bowler', 'taker') &&
      has('many', 'total', 'kitne', 'kitni') &&
      !has('taken', 'took', 'got', 'claimed', 'picked')
    ) {
      return list.map((i) => sides[i.side].name + ' lost ' + count(i.wickets, 'wicket') + '.').join(' ')
    }
    if (
      has('score') &&
      !has('who', 'which', 'batter', 'bowler', 'scored', 'runs') &&
      !has('strike', 'rate', 'wickets')
    ) {
      return list
        .map(
          (i) =>
            sides[i.side].name +
            ' are ' +
            i.runs +
            '/' +
            i.wickets +
            ' after ' +
            overs(i.balls) +
            ' overs.',
        )
        .join(' ')
    }
    if (has('sixes', 'fours', 'boundaries') && !has('who', 'which', 'batter', 'bowler', 'kisne')) {
      return list
        .map((i) => {
          const total = i.bat.reduce(
            (n, b) =>
              n + (metric === 'boundaries' ? b.fours + b.sixes : metric === 'sixes' ? b.sixes : b.fours),
            0,
          )
          return sides[i.side].name + ' hit ' + count(total, singular[metric!]) + '.'
        })
        .join(' ')
    }
  }
  if (!metric && !has('stats', 'rate', 'figures', 'batting')) return
  const rows = new Map<
    string,
    {
      name: string
      side: number
      balls: number
      runs: number
      fours: number
      sixes: number
      boundaries: number
      wickets: number
      maidens: number
    }
  >()
  for (const p of selected) {
    const side = bowling ? 1 - p.side : p.side
    if (bySide >= 0 && bySide !== side) continue
    for (const item of bowling ? p.bowl : p.bat) {
      const key = side + ':' + item.name
      const r = rows.get(key) ?? {
        name: item.name,
        side,
        balls: 0,
        runs: 0,
        fours: 0,
        sixes: 0,
        boundaries: 0,
        wickets: 0,
        maidens: 0,
      }
      r.runs += item.runs
      r.balls += item.balls
      if ('wickets' in item) {
        r.wickets += item.wickets
        r.maidens += item.maidens
      } else {
        r.fours += item.fours
        r.sixes += item.sixes
        r.boundaries += item.sixes + item.fours
      }
      rows.set(key, r)
    }
  }
  const people = [...rows.values()]
  if (leader) {
    if (
      unknown.length ||
      !metric ||
      has('economy', 'rate') ||
      (bowling && !['wickets', 'maidens'].includes(metric))
    )
      return
    if (!selected.length) return 'That innings has not started yet.'
    if (bySide >= 0 && !selected.some((i) => (bowling ? 1 - i.side : i.side) === bySide))
      return 'No ' + (bowling ? 'bowling' : 'batting') + ' figures for that side yet.'
    const label = bySide < 0 ? '' : ' for ' + sides[bySide].name
    const high = Math.max(0, ...people.map((p) => p[metric]))
    if (!high)
      return metric === 'wickets'
        ? 'No bowler has taken a wicket' + label + ' in ' + scope + ' yet.'
        : 'No ' + metric + label + ' in ' + scope + ' yet.'
    const winners = people.filter((p) => p[metric] === high)
    const names = winners.map((p) => p.name + ' (' + sides[p.side].code + ')').join(', ')
    const stat = count(high, singular[metric])
    return (
      names +
      (winners.length > 1 ? ' are tied for the lead' : ' leads') +
      ' with ' +
      stat +
      (winners.length > 1 ? ' each' : '') +
      ' in ' +
      scope +
      '.'
    )
  }
  if (!unknown.length) return
  const name = unknown.join(' ')
  const full = people.filter((p) => normalize(p.name) === name)
  const found = full.length
    ? full
    : people.filter((p) => (' ' + normalize(p.name) + ' ').includes(' ' + name + ' '))
  if (found.length > 1) return 'Please use the full player name and team to distinguish these players.'
  if (!found.length) return
  const r = found[0]
  if (has('maidens')) return r.name + ' has bowled ' + count(r.maidens, 'maiden') + ' in ' + scope + '.'
  if (bowling)
    return (
      r.name +
      ' has ' +
      count(r.wickets, 'wicket') +
      ' for ' +
      count(r.runs, 'run') +
      ' in ' +
      overs(r.balls) +
      ' overs.' +
      (r.balls ? ' Economy ' + ((r.runs * 6) / r.balls).toFixed(2) + '.' : '')
    )
  return (
    r.name +
    ' has ' +
    count(r.runs, 'run') +
    ' from ' +
    count(r.balls, 'ball') +
    ', with ' +
    count(r.fours, 'four') +
    ' and ' +
    count(r.sixes, 'six') +
    '.' +
    (r.balls ? ' Strike rate ' + ((100 * r.runs) / r.balls).toFixed(2) + '.' : '')
  )
}

// Common spoken variants that map to the existing single-innings facts.
export function canonicalQuestion(question: string) {
  const q = normalize(question)
    .replace(/^(?:please |can you |could you |tell me |show me )+/, '')
    .replace(/ (?:please|right now|at the moment|currently)$/, '')
    .replace(/\bcurrently /g, '')
  if (/^(?:(?:what|whats|what is) (?:the )?)?(?:current |live )?(?:run rate|crr)$/.test(q))
    return 'Current run rate?'
  if (
    /^(?:who|which player) (?:is |currently )?(?:batting|on strike|facing|at the crease)(?: now)?$/.test(
      q,
    )
  )
    return 'Who is batting?'
  if (/^(?:who|which player) (?:is )?bowling(?: now)?$/.test(q)) return 'Who is bowling?'
  if (
    /^(?:how many runs (?:do (?:we|they) need|are (?:left|required|needed))|runs (?:remaining|needed|required))(?: to win)?$/.test(
      q,
    )
  )
    return 'Runs needed'
  if (
    /^(?:who (?:is )?(?:the )?)?(?:top scorer|highest run scorer|leading run scorer|best batsman)$/.test(
      q,
    )
  )
    return 'Who is the top scorer?'
  return question
}
