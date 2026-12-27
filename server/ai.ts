import { canonicalQuestion, scorecardQuestion } from './questions.ts'
import { fork } from 'node:child_process'
import { existsSync } from 'node:fs'
import {
  bestBowler,
  topScorer,
  rate,
  overs,
  players,
  type State,
  type Ball,
  type Card,
} from '../shared/game.ts'

export type Choose = (prompt: string, choices: string[]) => Promise<string | undefined>
export function createAI(enabled = true) {
  let serial = 0,
    ready = false
  const waiting = new Map<number, (value?: string) => void>()
  const child =
    enabled && existsSync(process.env.MODEL_PATH || '.data/model.gguf')
      ? fork(new URL('./worker.ts', import.meta.url))
      : null
  child?.on('message', (m: any) => {
    if (m.ready) {
      ready = true
      console.log('Local model ready')
    } else waiting.get(m.id)?.(m.value)
  })
  child?.on('exit', () => {
    ready = false
    for (const finish of waiting.values()) finish()
  })
  const choose: Choose = async (prompt, choices) => {
    if (!ready || waiting.size >= 8) return
    const id = ++serial
    const deadline = process.env.COMPACT_CLOUD === 'true' ? 4800 : 2200
    return new Promise((resolve) => {
      const timer = setTimeout(() => waiting.get(id)?.(), deadline)
      waiting.set(id, (value) => {
        clearTimeout(timer)
        waiting.delete(id)
        resolve(value && choices.includes(value) ? value : undefined)
      })
      child?.send({ id, prompt, choices, expires: Date.now() + deadline - 100 })
    })
  }
  return { choose, ready: () => ready, close: () => child?.kill() }
}
export function lines(b: Ball) {
  const { striker: a, bowler: d, bat: r, extra, wicket } = b
  const pair = d + ' to ' + a + ' — '
  if (wicket) {
    const how = wicket + (b.fielder ? ' by ' + b.fielder : '')
    return [pair + how + '!', 'Wicket! ' + pair + how + '.', a + ' is ' + how + ' off ' + d + '.']
  }
  if (extra) {
    const total = b.runs + ' run' + (b.runs === 1 ? '' : 's')
    const detail =
      extra === 'wd'
        ? b.inningsEnd
          ? 'Wide.'
          : 'Wide. The ball must be bowled again.'
        : extra === 'nb'
          ? 'No-ball' +
            (r ? ' plus ' + r + ' off the bat' : '') +
            (b.inningsEnd ? '.' : '. Free hit next.')
          : (extra === 'b' ? 'Bye' : 'Leg bye') + (b.runs === 1 ? '' : 's') + '. No runs off the bat.'
    return [pair + detail, pair + total + '. ' + detail, d + ' bowls to ' + a + '. ' + detail]
  }
  if (r === 6)
    return [
      'Six! ' + a + ' clears the rope off ' + d + '.',
      a + ' sends ' + d + ' over the boundary for six!',
      pair + 'over the rope for six!',
    ]
  if (r === 4)
    return [
      'Four! ' + a + ' finds the boundary off ' + d + '.',
      a + ' beats the field for four off ' + d + '!',
      pair + 'to the rope for four!',
    ]
  if (!r)
    return [
      d + ' keeps ' + a + ' quiet. No run.',
      pair + 'a dot ball.',
      'No run for ' + a + ' off ' + d + '.',
    ]
  const label = r === 1 ? 'a single' : r + ' runs'
  return [
    a + ' takes ' + label + ' off ' + d + '.',
    pair + label + '.',
    d + ' bowls to ' + a + ' for ' + label + '.',
  ]
}
export const commentary = (b: Ball, choose: Choose) =>
  choose(
    'Write one lively cricket commentary line using only ' +
      JSON.stringify({
        striker: b.striker,
        bowler: b.bowler,
        runs: b.runs,
        wicket: b.wicket,
        fielder: b.fielder,
        bat: b.bat,
        extra: b.extra,
        over: b.over,
        ball: b.ballInOver,
      }),
    lines(b),
  )
export async function summarize(c: Card, choose: Choose) {
  const title = c.team + ' ' + c.runs + '/' + c.wickets
  const options = [
    c.summary,
    title + ' after ' + c.overs + ' overs. ' + c.highlights[0],
    title + ' at the close. ' + c.highlights[2],
  ]
  return (
    (await choose(
      'Summarize this cricket innings: ' + JSON.stringify([c.summary, ...c.highlights]),
      options,
    )) ?? c.summary
  )
}
export function abusive(text: string) {
  const s = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/[53$]/g, (x) => (x === '3' ? 'e' : 's'))
    .replace(/[\u200b-\u200f]/g, '')
  return (
    /\b(f+u+c+k\w*|sh[i]+t\w*|bitch\w*|bastards?|morons?|stupid|idiots?|assholes?|worthless|trash|losers?|cunt\w*|dickhead\w*|scumbag\w*|retard\w*|nigg\w*|kill (yourself|you)|go die|kys|hate you|you suck|chutiya\w*|madarchod|bhenchod|behenchod|gandu|abuse|abusive)\b/i.test(
      s.trim(),
    ) || /f[\W_]*u[\W_]*c[\W_]*k|f\*+k|sh\*t/i.test(s)
  )
}
export async function moderate(
  text: string,
  choose: Choose,
  classify?: (text: string) => Promise<number[]>,
) {
  if (abusive(text)) return false
  if (classify) {
    const scores = await classify(text)
    if (scores.some((score) => score >= 0.5)) return false
    // Defer borderline content to the instruction model.
    if (scores.every((score) => score < 0.15)) return true
  }
  const verdict = await choose(
    'Is the following message an insult or threat directed at a person? Answer Yes for hostile personal attacks or No for ordinary cricket chat. Message: ' +
      JSON.stringify(text) +
      ' Answer:',
    ['Yes', 'No'],
  )
  return verdict !== 'Yes'
}
export const refusal = "I can't answer that from this match's data."
const vocabulary = new Set(
  'a an the what who whom how is are was were has have did does of for on in at to this that so far today now please tell me give show my us there i can you get current match live team batting bowling score scored runs run scoring leading most highest top scorer best batter batsman bowler wickets wicket taken lost fallen many much total tally rate crr rrr need needs needed required target chase left remaining balls overs over last previous completed boundaries boundary fours sixes extras partnership stand india australia first second 1st 2nd innings it looking look like doing going along pace made making got game from off conceded figures out ahead big any and with hit been gone chasing update situation number way more fast quickly board playing crease strike facing ball happened delivery stats scored economy win ind aus right four six players batters difference yet result'.split(
    ' ',
  ),
)
export async function answer(question: string, s: State, choose: Choose, last?: Ball) {
  const stat = scorecardQuestion(question, s)
  if (stat) return stat
  const q = canonicalQuestion(question)
    .trim()
    .toLowerCase()
    .replace(/[?!.]+$/, '')
    .replace(/['’]s\b/g, '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
  if (q === 'who is bowling') {
    const card = s.cards.at(-1)!
    if (card.ended) return 'The innings has ended.'
    return card.bowlers[Math.floor(card.legalBalls / 6) % 5].name + ' is bowling.'
  }
  if (/^who took (?:the )?(?:last )?catch$/.test(q))
    return last?.wicket === 'caught' && last.fielder
      ? last.fielder + ' caught ' + last.striker + ' off ' + last.bowler + '.'
      : refusal
  if (/\bwin\b/.test(q) && !/(need|required|target)/.test(q)) return refusal
  const words = q.split(' ')
  const player = players.flat().filter((name) =>
    name
      .toLowerCase()
      .split(' ')
      .some((word) => words.includes(word)),
  )
  if (
    player.length > 1 ||
    words.some((w) => !vocabulary.has(w) && !player[0]?.toLowerCase().split(' ').includes(w))
  )
    return refusal
  const i = /\b(first|1st|india|ind)\b/.test(q)
    ? 0
    : /\b(second|2nd|australia|aus)\b/.test(q)
      ? 1
      : s.innings - 1
  let c = s.cards[i]
  if (!c || !c.overRuns.length) return refusal
  if (player.length) {
    const name = player[0]
    const bowl = /bowl|wicket|figure|economy/.test(q)
    if (!/first|second|india|australia|1st|2nd/.test(q))
      c = s.cards.find((card) => (bowl ? card.bowlers : card.batters).some((x) => x.name === name)) ?? c
    const b = c.batters.find((x) => x.name === name),
      d = c.bowlers.slice(0, c.overRuns.length).find((x) => x.name === name)
    if (bowl && d)
      return (
        name +
        ' has ' +
        d.wickets +
        ' wickets for ' +
        d.runs +
        ' in ' +
        overs(d.balls) +
        ' overs, economy ' +
        rate(d.runs, d.balls).toFixed(2) +
        '.'
      )
    if (
      !bowl &&
      b &&
      (b.balls || b.out) &&
      /scor|runs|bat|stats|fours|sixes|how many|how is|strike/.test(q)
    )
      return (
        name +
        ' has ' +
        b.runs +
        ' runs from ' +
        b.balls +
        ' balls, with ' +
        b.fours +
        ' fours and ' +
        b.sixes +
        ' sixes. Strike rate ' +
        (b.balls ? (100 * b.runs) / b.balls : 0).toFixed(2) +
        '.'
      )
    return refusal
  }
  const top = topScorer(c),
    best = bestBowler(c),
    required = s.cards[0].runs + 1 - c.runs,
    left = 120 - c.legalBalls
  const fours = c.batters.reduce((n, b) => n + b.fours, 0),
    sixes = c.batters.reduce((n, b) => n + b.sixes, 0)
  const prev = Math.floor(c.legalBalls / 6) - 1
  const boundaryType = q.includes('six') ? 'sixes' : 'fours'
  const max = Math.max(...c.batters.map((b) => b[boundaryType]))
  const facts = {
    top:
      top.name +
      ' is the top scorer for ' +
      c.team +
      ' with ' +
      top.runs +
      ' runs off ' +
      top.balls +
      ' ball' +
      (top.balls === 1 ? '' : 's') +
      '.',
    bowler: best.name + ' leads the bowling with ' + best.wickets + ' wickets for ' + best.runs + '.',
    target:
      i === 1 && !c.ended
        ? c.team +
          ' need ' +
          required +
          ' runs from ' +
          left +
          ' balls. Target ' +
          (s.cards[0].runs + 1) +
          ', required rate ' +
          ((required * 6) / left).toFixed(2) +
          '.'
        : i === 0 && c.ended
          ? 'Australia’s target is ' + (c.runs + 1) + '.'
          : refusal,
    rate: c.team + ' are scoring at ' + c.runRate.toFixed(2) + ' runs per over.',
    extras: c.extras + ' extras in this innings.',
    boundaries:
      c.team +
      ' have hit ' +
      (fours + sixes) +
      ' boundaries, including ' +
      fours +
      ' fours and ' +
      sixes +
      ' sixes.',
    mostBoundaries: max
      ? c.batters
          .filter((b) => b[boundaryType] === max)
          .map((b) => b.name)
          .join(', ') +
        ' — ' +
        max +
        ' ' +
        boundaryType +
        '.'
      : 'No ' + boundaryType + ' yet.',
    last: prev >= 0 ? 'Over ' + (prev + 1) + ' produced ' + c.overRuns[prev] + ' runs.' : refusal,
    ball: last && last.loop === s.loop && last.innings === i + 1 ? last.commentary : refusal,
    partnership: c.ended ? refusal : 'The current partnership is worth ' + c.partnership + ' runs.',
    batting: c.ended
      ? refusal
      : c.batters[c.striker].name +
        ' is on strike, with ' +
        c.batters[c.partner].name +
        ' at the other end.',
    wickets: c.team + ' have lost ' + c.wickets + ' wickets.',
    score: c.team + ' are ' + c.runs + '/' + c.wickets + ' after ' + c.overs + ' overs.',
    unknown: refusal,
  }
  const rules: [RegExp, keyof typeof facts][] = [
    [/(last|previous).*(ball|delivery)/, 'ball'],
    [/(last|previous).*over/, 'last'],
    [/target|need|required|rrr|chase|chasing/, 'target'],
    [/most (sixes|fours)/, 'mostBoundaries'],
    [/best bowl|most wicket|leading bowl|bowling figures/, 'bowler'],
    [/top|highest|most runs|leading (scorer|batter)|best (batter|batsman)/, 'top'],
    [/rate|crr|pace|fast|quickly/, 'rate'],
    [/extra/, 'extras'],
    [/boundar|four|sixe/, 'boundaries'],
    [/partnership|stand/, 'partnership'],
    [/wicket/, 'wickets'],
    [/score|total|how many runs|situation|update|tally/, 'score'],
    [/strike|batting|crease|facing/, 'batting'],
  ]
  const candidate = rules.find(([p]) => p.test(q))?.[1]
  if (!candidate && !/how (are|is)|leading the way|board/.test(q)) return refusal
  const permitted = candidate ? [candidate, 'unknown'] : ['score', 'top', 'unknown']
  const intent = await choose(
    'Classify this cricket question as ' +
      permitted.join(' or ') +
      '. Question: ' +
      JSON.stringify(question),
    permitted,
  )
  // Deterministic matches take priority over a weak model or a timeout.
  const key = intent && permitted.includes(intent) && intent !== 'unknown' ? intent : candidate
  return facts[(key ?? 'unknown') as keyof typeof facts]
}
