export const teams = ['India', 'Australia']
export const players = [
  [
    'Rohit Sharma',
    'Yashasvi Jaiswal',
    'Virat Kohli',
    'Suryakumar Yadav',
    'Rishabh Pant',
    'Hardik Pandya',
    'Ravindra Jadeja',
    'Axar Patel',
    'Kuldeep Yadav',
    'Jasprit Bumrah',
    'Arshdeep Singh',
  ],
  [
    'Travis Head',
    'David Warner',
    'Mitchell Marsh',
    'Glenn Maxwell',
    'Marcus Stoinis',
    'Tim David',
    'Matthew Wade',
    'Pat Cummins',
    'Mitchell Starc',
    'Adam Zampa',
    'Josh Hazlewood',
  ],
]
export const buckets = ['0-5', '6-10', '11+'] as const
export type Bucket = (typeof buckets)[number]
export function points(runs: number, pick: Bucket) {
  return [10, 3, 0][Math.abs((runs <= 5 ? 0 : runs <= 10 ? 1 : 2) - buckets.indexOf(pick))]
}
export const overs = (balls: number) => Math.floor(balls / 6) + '.' + (balls % 6)
export const rate = (runs: number, balls: number) => (balls ? +((6 * runs) / balls).toFixed(2) : 0)
export type Outcome = {
  bat: number
  extra?: 'wd' | 'nb' | 'b' | 'lb'
  extras?: number
  fielder?: string
  wicket?: 'caught' | 'bowled' | 'run out' | 'lbw'
}
export function innings(index: number) {
  return {
    team: teams[index],
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    extras: 0,
    partnership: 0,
    freeHit: false,
    chargedThisOver: 0,
    striker: 0,
    partner: 1,
    overRuns: [] as number[],
    ended: false,
    batters: players[index].map((name) => ({ name, runs: 0, balls: 0, fours: 0, sixes: 0, out: '' })),
    bowlers: [10, 8, 9, 7, index === 0 ? 3 : 6].map((i) => ({
      name: players[1 - index][i],
      runs: 0,
      wickets: 0,
      balls: 0,
      maidens: 0,
      streak: 0,
    })),
    highlights: [] as string[],
    summary: '',
  }
}
export type Card = ReturnType<typeof innings>
export const initial = (seq = 0, loop = 1) => ({ seq, loop, innings: 1, cards: [innings(0)] })
export type State = ReturnType<typeof initial>
export function nextOver(s: State) {
  const c = s.cards.at(-1)!
  const change = c.ended || c.overRuns.length === 20
  const wrap = change && s.innings === 2
  return {
    loop: s.loop + Number(wrap),
    innings: change ? (wrap ? 1 : 2) : s.innings,
    over: change ? 1 : c.overRuns.length + 1,
  }
}
export function simulate(s: State): Outcome {
  // Each delivery uses a fresh draw. We never expose upcoming results.
  const x = Math.random()
  const choose = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)]
  if (x < 0.025) return { bat: 0, extra: 'wd', extras: 1 }
  if (x < 0.038) return { bat: choose([0, 1, 2, 4]), extra: 'nb', extras: 1 }
  if (x < 0.065) return { bat: 0, extra: choose(['lb', 'b']), extras: choose([1, 2]) }
  if (x < 0.112 && (!s.cards.at(-1)?.freeHit || s.cards.at(-1)?.ended)) {
    const wicket = choose<NonNullable<Outcome['wicket']>>([
      'caught',
      'bowled',
      'run out',
      'lbw',
      'caught',
    ])
    const batting = (s.innings - 1 + Number(s.cards.at(-1)!.ended)) % 2
    const fielder =
      wicket === 'caught' || wicket === 'run out' ? choose(players[1 - batting]) : undefined
    return { bat: 0, wicket, fielder }
  }
  return { bat: choose([0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2, 2, 4, 4, 4, 6]) }
}
export function applyBall(previous: State, input: Outcome, timestamp = Date.now()) {
  let s = structuredClone(previous)
  if (s.cards.at(-1)!.ended) {
    if (s.innings === 2) s = initial(s.seq, s.loop + 1)
    else {
      s.innings = 2
      s.cards.push(innings(1))
    }
  }
  const c = s.cards.at(-1)!,
    index = Math.floor(c.legalBalls / 6)
  const batter = c.batters[c.striker],
    bowler = c.bowlers[index % 5]
  const { bat, extra, wicket } = input
  const legal = extra !== 'wd' && extra !== 'nb'
  const extras = input.extras ?? (legal ? 0 : 1),
    runs = bat + extras
  const ballInOver = (c.legalBalls % 6) + 1
  const charged = extra === 'b' || extra === 'lb' ? 0 : runs
  c.overRuns[index] = (c.overRuns[index] ?? 0) + runs
  c.runs += runs
  c.extras += extras
  c.partnership += runs
  const milestones: string[] = []
  for (const mark of [50, 100]) {
    if (batter.runs < mark && batter.runs + bat >= mark)
      milestones.push(mark === 50 ? 'Fifty' : 'Hundred')
  }
  batter.runs += bat
  if (extra !== 'wd') batter.balls++
  if (bat === 4) batter.fours++
  if (bat === 6) batter.sixes++
  bowler.runs += charged
  c.chargedThisOver = (c.chargedThisOver ?? 0) + charged
  if (legal) c.freeHit = false
  if (extra === 'nb') c.freeHit = true
  if (legal) {
    c.legalBalls++
    bowler.balls++
  }
  // Follow a bowler across overs. Run-outs do not count towards their hat-trick.
  bowler.streak = wicket && wicket !== 'run out' ? (bowler.streak ?? 0) + 1 : 0
  if (bowler.streak === 3) milestones.push('Hat-trick')
  if (wicket) {
    batter.out =
      wicket +
      (input.fielder ? ' (' + input.fielder + ')' : '') +
      (wicket === 'run out' ? '' : ' b ' + bowler.name)
    c.partnership = 0
    if (wicket !== 'run out') bowler.wickets++
    if (++c.wickets < 10) c.striker = c.wickets + 1
  }
  const overEnd = legal && ballInOver === 6
  if ((runs - Number(!legal)) % 2 !== Number(overEnd)) [c.striker, c.partner] = [c.partner, c.striker]
  if (overEnd) {
    if (!c.chargedThisOver) bowler.maidens++
    c.chargedThisOver = 0
  }
  c.overs = overs(c.legalBalls)
  c.runRate = rate(c.runs, c.legalBalls)
  c.ended = c.wickets === 10 || c.legalBalls === 120 || (s.innings === 2 && c.runs > s.cards[0].runs)
  if (c.ended) {
    const top = topScorer(c),
      best = bestBowler(c)
    c.highlights = [
      top.name + ' led with ' + top.runs + ' from ' + top.balls + ' balls.',
      best.name + ' finished with ' + best.wickets + ' for ' + best.runs + '.',
      'Over ' +
        (c.overRuns.indexOf(Math.max(...c.overRuns)) + 1) +
        ' brought ' +
        Math.max(...c.overRuns) +
        ' runs.',
    ]
    c.summary = c.team + ' finished on ' + c.runs + '/' + c.wickets + ' in ' + c.overs + ' overs.'
  }
  const ball = {
    type: 'ball' as const,
    matchId: 'demo',
    seq: ++s.seq,
    loop: s.loop,
    innings: s.innings,
    over: index + 1,
    ballInOver,
    striker: batter.name,
    bowler: bowler.name,
    bat,
    extra,
    extras,
    runs,
    legal,
    wicket,
    fielder: input.fielder,
    overEnd,
    inningsEnd: c.ended,
    milestones,
    timestamp,
    // Freeze facts at release so a later AI response never uses a newer scorecard.
    figures: {
      runs: batter.runs,
      balls: batter.balls,
      fours: batter.fours,
      sixes: batter.sixes,
      overRuns: c.overRuns[index],
      wickets: bowler.wickets,
      conceded: bowler.runs,
      needed: s.innings === 2 ? Math.max(0, s.cards[0].runs + 1 - c.runs) : null,
    },
    score: {
      runs: c.runs,
      wickets: c.wickets,
      overs: c.overs,
      runRate: c.runRate,
      legalBalls: c.legalBalls,
    },
    commentary: '',
  }
  return { state: s, ball }
}
export type Ball = ReturnType<typeof applyBall>['ball']
export function topScorer(c: Card) {
  return c.batters
    .slice(0, Math.min(11, c.wickets + 2))
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
}
export function bestBowler(c: Card) {
  return c.bowlers
    .slice(0, c.overRuns.length)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0]
}
export type Fan = { id: string; name: string; email: string; role: 'admin' | 'fan' }
export type Chat = { id: string; name: string; text: string; created: number; demo?: boolean }
export type Leader = { id: string; name: string; points: number; correct: number; rank: number }
export type PickRow = {
  loop: number
  innings: number
  over: number
  bucket: Bucket
  points: number | null
}
