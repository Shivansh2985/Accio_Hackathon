import { canonicalQuestion, scorecardQuestion } from './questions.ts'
import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { DB, Query } from './db.ts'
import type { hub } from './hub.ts'
import { abusive, moderate, type Choose } from './ai.ts'
import { buckets, points, type Fan } from '../shared/game.ts'
import { nextHosted, type Fixture, type Board } from '../shared/host.ts'
import { requireRule } from './scoring.ts'
import { fixture } from './hosted.ts'
type Bus = Awaited<ReturnType<typeof hub>>
export const fanSchema = [
  `create table if not exists fixture_chat(id uuid primary key,match_id text references fixtures,user_id uuid references users,body text not null,created bigint not null)`,
  'create index if not exists fixture_chat_recent on fixture_chat(match_id,created desc)',
  `create table if not exists fixture_picks(match_id text references fixtures,user_id uuid references users,loop integer,innings integer,over_no integer,bucket text not null,points integer,primary key(match_id,user_id,loop,innings,over_no))`,
  'create index if not exists fixture_over on fixture_picks(match_id,loop,innings,over_no)',
  'create table if not exists sample_archive(match_id text references fixtures,seq integer,detail jsonb not null,primary key(match_id,seq))',
  'create table if not exists sample_blocks(match_id text references fixtures,first_seq integer,last_seq integer,payload bytea not null,primary key(match_id,first_seq))',
  "insert into migrations(name) values('003_fans') on conflict do nothing",
]
export function overTotals(b: Board) {
  const grouped = new Map<string, { innings: number; over: number; runs: number; legal: number }>()
  for (const d of b.deliveries) {
    const key = d.innings + '-' + d.over
    const g = grouped.get(key) ?? { innings: d.innings, over: d.over, runs: 0, legal: 0 }
    g.runs += d.runs
    g.legal += Number(d.legal)
    grouped.set(key, g)
  }
  return [...grouped.values()].filter((g) => g.legal === 6)
}
export async function settle(q: Query, f: Fixture, rebuild = false) {
  const loop = f.board.loop ?? 1
  const last = f.board.deliveries.at(-1)
  if (!rebuild && (!last?.legal || last.num % 6)) return false
  if (rebuild) {
    const changed = await q(
      'update fixture_picks set points=null where match_id=$1 and loop=$2 returning 1',
      [f.id, loop],
    )
    if (!changed.length) return false
  }
  const completed = overTotals(f.board)
  for (const g of rebuild ? completed : completed.slice(-1)) {
    await q(
      `update fixture_picks set points=case bucket when '0-5' then $5::int when '6-10' then $6::int else $7::int end where match_id=$1 and loop=$2 and innings=$3 and over_no=$4`,
      [f.id, loop, g.innings, g.over, ...buckets.map((b) => points(g.runs, b))],
    )
  }
  return true
}
const ranks = `select p.user_id as id,u.name,sum(p.points)::int points,count(*) filter(where p.points=10)::int correct, rank() over(order by sum(p.points) desc)::int rank from fixture_picks p join users u on p.user_id=u.id where p.match_id=$1 and p.points is not null group by p.user_id,u.name`
async function leaders(q: Query, id: string) {
  return q(ranks + ' order by rank,name,id limit 20', [id])
}
export async function publishRanks(bus: Bus, q: Query, f: Fixture) {
  await bus.publish({
    type: 'leaderboard',
    matchId: f.id,
    version: f.version,
    leaders: await leaders(q, f.id),
  })
}
export async function askFixture(question: string, f: Fixture, choose: Choose) {
  const refusal = 'I can only answer questions supported by this match scorecard.'
  const stat = scorecardQuestion(question, f)
  if (stat) return stat
  const q = canonicalQuestion(question)
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[?.!,]+$/g, '')
    .trim()
  const b = f.board,
    p = b.periods.at(-1)
  if (!p) return 'Play has not started yet.'
  const team = f.setup.teams[p.team].name
  const last = b.deliveries.at(-1)
  let fact = ''
  if (
    /^(?:(?:who is|whos|who was|show me) )?(?:the )?(?:top scorer|highest scorer|leading scorer|best batter)(?: so far)?$|^who (?:has )?scored (?:the )?most runs$/.test(
      q,
    )
  ) {
    const a = p.bat.slice().sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
    fact = a
      ? a.name +
        ' leads ' +
        team +
        ' with ' +
        a.runs +
        (a.runs === 1 ? ' run' : ' runs') +
        ' from ' +
        a.balls +
        (a.balls === 1 ? ' ball.' : ' balls.')
      : 'No batting figures yet for ' + team + '.'
  } else if (/^(?:what is |whats |show )?(?:the )?(?:current )?(?:run rate|crr)$/.test(q))
    fact = team + ' have a run rate of ' + p.rate.toFixed(2) + ' runs per over.'
  else if (/^(?:what is |whats |show )?(?:the )?(?:current |live )?score(?: now)?$/.test(q))
    fact = team + ' are ' + p.runs + '/' + p.lost + ' in ' + p.overs + ' overs.'
  else if (/^(how many |total )?(sixes|fours|wickets)( so far| in this innings)?$/.test(q)) {
    const metric = q.includes('six') ? 'sixes' : q.includes('four') ? 'fours' : 'wickets'
    const n = metric === 'wickets' ? p.lost : p.bat.reduce((n, x) => n + x[metric], 0)
    fact = team + ' have recorded ' + n + ' ' + metric + ' in this innings.'
  } else if (/^(?:what happened (?:on |off )?(?:the )?)?(?:last|previous) (?:ball|delivery)$/.test(q)) {
    if (!last) return 'No deliveries yet.'
    fact =
      last.bowler +
      ' to ' +
      last.striker +
      ' — ' +
      last.runs +
      ' runs' +
      (last.cmd.out
        ? ', ' +
          (last.cmd.nonStriker ? last.partner + ' ' : '') +
          last.cmd.out +
          (last.cmd.fielder ? ' by ' + last.cmd.fielder : '')
        : '') +
      '. Score ' +
      last.total +
      '/' +
      last.lost +
      '.'
  } else if (
    /^(?:what is |whats )?(?:the )?(?:target|runs needed|required run rate|rrr)$|^how many runs (?:are )?needed(?: to win)?$/.test(
      q,
    )
  ) {
    if (!p.target) return 'There is no chase target in this innings.'
    const left = p.limit * 6 - p.balls,
      n = Math.max(0, p.target - p.runs)
    fact =
      'Target ' +
      p.target +
      '. ' +
      n +
      ' runs needed' +
      (left > 0 && !p.closed
        ? ' from ' + left + ' balls at ' + ((6 * n) / left).toFixed(2) + ' per over'
        : '') +
      '.'
  } else if (/^(?:who (?:is|has) |whos )?(?:the )?(?:top bowler|best bowler|most wickets)$/.test(q)) {
    const a = p.bowl.slice().sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0]
    fact = a
      ? a.name + ' has ' + a.wickets + ' wickets for ' + a.runs + ' runs.'
      : 'No bowling figures yet.'
  } else if (/^(?:who (?:is )?(?:on strike|batting|bowling)|current bowler)$/.test(q) && !p.closed) {
    fact = q.includes('bowl')
      ? p.bowler + ' is bowling.'
      : p.striker + ' is on strike with ' + p.partner + ' at the other end.'
    if (!p.striker || !p.partner || !p.bowler) return 'The scorer is selecting the next players.'
  } else if (/^(?:who (?:took the (?:last )?catch|ran .* out)|last fielder)$/.test(q)) {
    const d = b.deliveries
      .slice()
      .reverse()
      .find((d) =>
        q.includes('catch')
          ? d.cmd.out === 'caught'
          : q.includes('ran')
            ? d.cmd.out === 'run out'
            : !!d.cmd.fielder,
      )
    if (
      !d?.cmd.fielder ||
      (q.includes('ran') &&
        q !== 'who ran ' + (d.cmd.nonStriker ? d.partner : d.striker).toLowerCase() + ' out')
    )
      return refusal
    fact = d.cmd.fielder + ' was credited with the ' + d.cmd.out + ' dismissal.'
  } else return refusal
  const choices = [fact, 'From the scorecard — ' + fact]
  const answer = await choose(
    'Choose a concise, verified cricket answer for ' + JSON.stringify(question),
    choices,
  )
  return answer && choices.includes(answer) ? answer : fact
}
export function fanRoutes(
  app: FastifyInstance,
  db: DB,
  bus: Bus,
  auth: (req: FastifyRequest) => Promise<Fan>,
  choose: Choose,
  classify?: (text: string) => Promise<number[]>,
) {
  const root = '/api/matches/:id/'
  const q = db.query
  async function load(req: FastifyRequest, query = q, lock = false) {
    const f = await fixture(query, (req.params as { id: string }).id, lock)
    requireRule(!f.draft, 'Match not found.', 404)
    return f
  }
  app.get(root + 'chat', async (req) => {
    const f = await load(req)
    return {
      messages: await q(
        'select c.id,u.name,c.body as text,c.created::float8 created from fixture_chat c join users u on u.id=c.user_id where match_id=$1 order by c.created desc limit 60',
        [f.id],
      ),
    }
  })
  app.post(root + 'chat', async (req) => {
    const user = await auth(req),
      f = await load(req)
    const { text } = z.object({ text: z.string().trim().min(1).max(300) }).parse(req.body)
    requireRule(!abusive(text), 'Please keep chat respectful.', 422)
    requireRule(
      await bus.allow('chat:' + user.id, 5, 10000),
      'Five messages per 10 seconds. Please wait.',
      429,
    )
    requireRule(await moderate(text, choose, classify), 'Please keep chat respectful.', 422)
    const msg = { id: randomUUID(), text, created: Date.now(), name: user.name }
    const inserted = await q(
      'insert into fixture_chat select $1,id,$3,$4,$5 from fixtures where id=$2 and not draft and deleted_at is null returning id',
      [msg.id, f.id, user.id, text, msg.created],
    )
    requireRule(inserted.length, 'Match not found.', 404)
    await bus.publish({ type: 'chat', matchId: f.id, ...msg })
    return msg
  })
  app.post(root + 'ask', async (req) => {
    requireRule(await bus.allow('ask:' + req.ip, 60, 60000), 'Too many questions. Please wait.', 429)
    const { question } = z.object({ question: z.string().trim().min(1).max(220) }).parse(req.body)
    return { answer: await askFixture(question, await load(req), choose) }
  })
  app.get(root + 'leaderboard', async (req) => ({ leaderboard: await leaders(q, (await load(req)).id) }))
  app.get(root + 'predictions', async (req) => {
    const fan = await auth(req),
      f = await load(req)
    const predictions = await q(
      'select loop,innings,over_no as "over",bucket,points from fixture_picks where user_id=$1 and match_id=$2 order by loop desc,innings desc,over_no desc limit 20',
      [fan.id, f.id],
    )
    const [me] = await q('select * from (' + ranks + ') r where id=$2', [f.id, fan.id])
    return { predictions, me, nextOver: nextHosted(f.board) }
  })
  app.post(root + 'predictions', async (req) => {
    const fan = await auth(req)
    const body = z
      .object({
        innings: z.number().int().positive(),
        over: z.number().int().positive(),
        loop: z.number().int().optional(),
        bucket: z.enum(buckets),
      })
      .parse(req.body)
    return db.transaction(async (tx) => {
      const f = await load(req, tx, true),
        next = nextHosted(f.board)
      requireRule(
        next &&
          next.innings === body.innings &&
          next.over === body.over &&
          (body.loop === undefined || body.loop === next.loop),
        'That over is locked. Check the live score.',
        409,
      )
      const rows = await tx(
        'insert into fixture_picks values($1,$2,$3,$4,$5,$6,null) on conflict do nothing returning bucket',
        [f.id, fan.id, next.loop, next.innings, next.over, body.bucket],
      )
      requireRule(rows.length, 'You already predicted this over.', 409)
      return { ...next, bucket: body.bucket }
    })
  })
  app.get(root + 'forecast', async (req) => {
    requireRule(await bus.allow('forecast:' + req.ip, 90, 60000), 'Please wait before refreshing.', 429)
    const f = await load(req),
      next = nextHosted(f.board)
    if (!next) return { next: null }
    const recent = overTotals(f.board)
      .filter((g) => g.innings === next.innings)
      .slice(-5)
      .map((g) => g.runs)
    const p = f.board.periods.at(-1)
    if (!recent.length && !p?.balls) return { next }
    const mean = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : p!.rate
    const estimate = Math.round(mean)
    const baseline = buckets[estimate <= 5 ? 0 : estimate <= 10 ? 1 : 2]
    const selected = await choose(
      'Predict a possible next-over runs bucket given these verified numbers. ' +
        JSON.stringify({
          recentOverRuns: recent,
          rate: p?.rate,
          wickets: p?.lost,
          format: f.setup.format,
        }),
      [...buckets],
    )
    const valid = selected && buckets.some((b) => b === selected)
    return {
      next,
      bucket: valid ? selected : baseline,
      source: valid ? 'Local AI' : 'Run-rate estimate',
      context: recent.length
        ? 'Recent overs · ' + recent.join(', ')
        : 'Current rate · ' + mean.toFixed(2),
    }
  })
  app.post(root + 'simulate', async (req) => {
    requireRule((await auth(req)).role === 'admin', 'Admin access required.', 403)
    await load(req)
    requireRule(false, 'This match is controlled by the scoring console.', 409)
  })
}
