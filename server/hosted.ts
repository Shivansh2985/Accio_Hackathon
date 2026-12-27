import { Readable } from 'node:stream'
import { archiveSample, samplePage } from './history.ts'
import { fanRoutes, fanSchema, settle, publishRanks } from './fans.ts'
import { nextHosted, wireBall } from '../shared/host.ts'
import { squads } from './squads.ts'
import { isDeepStrictEqual } from 'node:util'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { DB, Query } from './db.ts'
import type { Fan } from '../shared/game.ts'
import {
  demoListing,
  emptySetup,
  bannerFor,
  listing,
  type Setup,
  type Fixture,
  type Entry,
  type Command,
  type Listing,
  type Board,
} from '../shared/host.ts'
import { applyEvent, blank, project, setup, team, command, validate, requireRule } from './scoring.ts'
import type { CommentaryQueue } from './commentary.ts'
import { writeComment, type Writer } from './writer.ts'
import type { hub } from './hub.ts'
import { metrics } from './metrics.ts'
type Bus = Awaited<ReturnType<typeof hub>>
const migration = [
  'CREATE TABLE IF NOT EXISTS migrations(name text primary key, applied_at timestamptz default now())',
  'CREATE TABLE IF NOT EXISTS tournaments(id uuid primary key,name text unique not null)',
  'CREATE TABLE IF NOT EXISTS teams(id uuid primary key,name text unique not null,code text not null)',
  'CREATE TABLE IF NOT EXISTS players(id uuid primary key,team_id uuid references teams, name text not null, position int not null,active boolean default true,unique(team_id,name))',
  'CREATE TABLE IF NOT EXISTS fixtures(id text primary key,setup jsonb not null,board jsonb not null,version int not null,updated bigint not null,draft boolean not null,sample boolean not null,owner_id uuid references users,tournament_id uuid references tournaments)',
  'CREATE TABLE IF NOT EXISTS playing_elevens(match_id text references fixtures,player_id uuid references players,side int,position int,primary key(match_id,player_id))',
  "CREATE TABLE IF NOT EXISTS match_members(match_id text references fixtures,user_id uuid references users,role text check(role in ('manager','scorer','viewer')),primary key(match_id,user_id))",
  'CREATE TABLE IF NOT EXISTS scoring_events(match_id text references fixtures,version int,actor uuid references users,action text not null,payload jsonb not null,at bigint not null,request_id uuid not null,primary key(match_id,version),unique(match_id,request_id))',
  'CREATE TABLE IF NOT EXISTS commentary(match_id text references fixtures,event_id int,revision int,body text,source text,primary key(match_id,event_id,revision))',
  'CREATE TABLE IF NOT EXISTS innings(match_id text references fixtures,num int,score jsonb not null,primary key(match_id,num))',
  'CREATE TABLE IF NOT EXISTS deliveries(match_id text references fixtures,event_id int,num int,detail jsonb not null,primary key(match_id,event_id),foreign key(match_id,num) references innings)',
  'CREATE TABLE IF NOT EXISTS access_log(id uuid primary key,match_id text references fixtures,actor uuid references users,subject uuid references users,role text,at bigint)',
  'CREATE TABLE IF NOT EXISTS ai_usage_logs(match_id text,revision int,provider text,latency int,tokens int,outcome text,at bigint)',
  'alter table ai_usage_logs add column if not exists requested text',
  'alter table ai_usage_logs add column if not exists detail text',
  'create table if not exists demo_ai_budget(day text primary key,used int not null)',
  'CREATE TABLE IF NOT EXISTS visits(id uuid,visitor uuid,match_id text,device text,source text,region text,started bigint,touched bigint,views int,disconnections int,installed boolean,delay int,primary key(id,match_id))',
  ...fanSchema,
  'alter table fixtures add column if not exists deleted_at bigint',
  "create index if not exists fixture_save_request on scoring_events(actor, request_id) where action in ('draft','publish')",
  "insert into migrations(name) values('005_match_management') on conflict do nothing",
  'CREATE INDEX IF NOT EXISTS memberships_user ON match_members(user_id,match_id)',
  'CREATE INDEX IF NOT EXISTS fixture_date ON fixtures(updated DESC) WHERE NOT draft',
  'CREATE INDEX IF NOT EXISTS scored_at ON scoring_events(at)',
  'CREATE INDEX IF NOT EXISTS ai_usage_time ON ai_usage_logs(at)',
  'CREATE INDEX IF NOT EXISTS visit_time ON visits(touched)',
  "INSERT INTO migrations(name) VALUES('001_hosting') ON CONFLICT DO NOTHING",
]
function cycle(b: Board, c: Setup, at: number, id = (b.deliveries.at(-1)?.id ?? 0) + 1) {
  const p = b.periods.at(-1)!
  if (!p.bowler || !p.striker || !p.partner) {
    const names = b.squads[p.team].filter(
      (x) => x !== p.striker && x !== p.partner && !p.bat.some((a) => a.name === x && a.out),
    )
    const bowler = p.bowler || b.squads[1 - p.team][Math.floor(p.balls / 6) % 5]
    applyEvent(b, c, {
      id: 0,
      at,
      cmd: {
        kind: 'select',
        striker: p.striker || names.shift(),
        partner: p.partner || names.shift(),
        bowler,
      },
    })
  }
  const n = Math.random()
  applyEvent(b, c, {
    id,
    at,
    cmd:
      n < 0.047
        ? {
            kind: 'ball',
            out: 'caught',
            fielder: b.squads[1 - p.team][Math.floor(Math.random() * b.squads[1 - p.team].length)],
          }
        : { kind: 'ball', bat: [0, 0, 0, 1, 1, 1, 2, 4, 6][Math.floor(Math.random() * 9)] },
  })
}
function samples() {
  const pairs = [
    ['Mumbai', 'Pune', 'Coastal Cup', 'T10', 'Mumbai'],
    ['Delhi', 'Jaipur', 'Metro League', 'T20', 'Delhi'],
    ['Chennai', 'Kolkata', 'City Shield', 'ODI', 'Chennai'],
    ['Bengaluru', 'Hyderabad', 'Metro League', 'T20', 'Bengaluru'],
    ['Indore', 'Surat', 'Coastal Cup', 'T10', 'Surat'],
  ]
  return pairs.map(([a, b, cup, format, venue], i) => {
    const teams = [a, b].map((name, t) => ({
      name,
      code: name.slice(0, 3).toUpperCase(),
      players: [
        'Mehta',
        'Rao',
        'Patel',
        'Kapoor',
        'Singh',
        'Das',
        'Shah',
        'Iyer',
        'Ali',
        'Roy',
        'Jain',
      ].map((s, j) => String.fromCharCode(65 + ((j + t * 11 + i) % 26)) + '. ' + s),
    }))
    const setup: Setup = {
      ...emptySetup(),
      teams,
      superOver: false,
      banner: bannerFor('sample-' + (i + 1)),
      title: a + ' vs ' + b,
      tournament: cup,
      venue,
      format: format as Setup['format'],
      overs: format === 'T10' ? 10 : format === 'ODI' ? 50 : 20,
      openers: teams[0].players.slice(0, 2),
      bowler: teams[1].players[0],
      date: new Date(Date.now() + (i === 3 ? 86400000 : -3600000)).toISOString(),
      featured: i === 0,
      provider: 'template',
    }
    const board = blank(setup)
    if (i !== 3) {
      applyEvent(board, setup, { id: 0, at: 0, cmd: { kind: 'start' } })
      for (let n = 0; n < (i === 4 ? 130 : [25, 73, 102][i]); n++) {
        if (board.status === 'completed') break
        cycle(board, setup, Date.now() - (140 - n) * 2500)
      }
    }
    return { id: 'sample-' + (i + 1), setup, board }
  })
}
async function migrate(db: DB) {
  await db.transaction(async (q) => {
    if (db.postgres) await q('SELECT pg_advisory_xact_lock(946103)')
    for (const sql of migration) await q(sql)
    if (!(await q("select 1 from migrations where name='002_rosters'")).length) {
      await q(
        "alter table players add column if not exists role text check(role in ('Bowler','Batter','Keeper','Allrounder'))",
      )
      for (const t of squads) await storeTeam(q, t, false)
      await q("insert into migrations(name) values('002_rosters')")
    }
    await q('delete from visits where touched < $1', [Date.now() - 60 * 86400000])
    if (!(await q("select 1 from migrations where name='004_banner_samples'")).length) {
      for (const f of samples())
        await q(
          'insert into fixtures(id,setup,board,version,updated,draft,sample) values($1,$2,$3,1,$4,false,true) on conflict do nothing',
          [f.id, JSON.stringify(f.setup), JSON.stringify(f.board), Date.now()],
        )
      await q("insert into migrations(name) values('004_banner_samples')")
    }
  })
}
export async function fixture(q: Query, id: string, lock = false): Promise<Fixture> {
  const [v] = await q(
    'select id,setup,board,version,updated::float8 updated,sample,draft from fixtures where id=$1 and deleted_at is null' +
      (lock ? ' for update' : ''),
    [id],
  )
  requireRule(v, 'Match not found.', 404)
  return v
}
async function permission(q: Query, id: string, user: Fan) {
  if (user.role === 'admin') return 'admin'
  const [r] = await q('select role from match_members where match_id=$1 and user_id=$2', [id, user.id])
  requireRule(r && r.role !== 'viewer', 'Access denied.', 403)
  return r.role as string
}
async function storeTeam(q: Query, t: Setup['teams'][number], replace = true) {
  const [{ id }] = await q(
    'insert into teams(id,name,code) values($1,$2,$3) on conflict(name) do update set code=case when $4 then excluded.code else teams.code end returning id',
    [randomUUID(), t.name, t.code, replace],
  )
  if (replace) await q('update players set active=false where team_id=$1', [id])
  // One database round trip for the entire roster. RETURNING order is unspecified.
  const roster = t.players.map((name, position) => ({
    id: randomUUID(),
    name,
    position,
    role: t.roles?.[name] ?? null,
  }))
  const rows = await q(
    `insert into players(id,team_id,name,position,role)
      select p.id,$1,p.name,p.position,p.role from jsonb_to_recordset($2::jsonb) as p(id uuid,name text,position integer,role text)
      on conflict(team_id,name) do update set
      position=case when $3 then excluded.position else players.position end,
      active=players.active or $3,
      role=case when $3 then coalesce(excluded.role,players.role) else coalesce(players.role,excluded.role) end returning id,name`,
    [id, JSON.stringify(roster), replace],
  )
  const ids = new Map<string, string>(rows.map((p) => [p.name, p.id]))
  return t.players.map((n) => ids.get(n)!)
}
function reduceLog(rows: any[]) {
  const entries: Entry[] = []
  for (const e of rows) {
    if (e.action === 'record') entries.push({ id: e.version, at: +e.at, cmd: e.payload.cmd })
    if (e.action === 'undo') entries.splice(-e.payload.target)
    if (e.action === 'edit') {
      const entry = entries.find((a) => a.id === e.payload.target)
      if (entry) entry.cmd = e.payload.cmd
    }
  }
  return entries
}
async function events(q: Query, id: string) {
  return q(
    'select version,action,payload,at::float8 at,u.name from scoring_events e join users u on u.id=e.actor where match_id=$1 order by version',
    [id],
  )
}
async function details(q: Query, f: Fixture, role: string) {
  const rows = await events(q, f.id)
  return { ...f, role, entries: reduceLog(rows), audit: rows.reverse() }
}
async function persist(q: Query, f: Fixture, rebuild: boolean) {
  const { board: b, id } = f
  if (rebuild) {
    await q('delete from deliveries where match_id=$1', [id])
    await q('delete from innings where match_id=$1', [id])
  }
  for (const [i, p] of b.periods.entries())
    await q(
      'insert into innings values($1,$2,$3) on conflict(match_id,num) do update set score=excluded.score',
      [id, i + 1, JSON.stringify(p)],
    )
  for (const d of rebuild ? b.deliveries : b.deliveries.slice(-1))
    await q(
      'insert into deliveries values($1,$2,$3,$4) on conflict(match_id,event_id) do update set detail=excluded.detail',
      [id, d.id, d.innings, JSON.stringify(d)],
    )
  await q('update fixtures set board=$1,version=$2,updated=$3 where id=$4', [
    JSON.stringify(b),
    f.version,
    f.updated,
    id,
  ])
}
const param = (req: FastifyRequest) => (req.params as { id: string }).id
const superOnly = (u: Fan) => requireRule(u.role === 'admin', 'Administrator access required.', 403)
const envelope = z.object({
  expected: z.number().int().positive(),
  key: z.string().uuid(),
  action: z.enum(['record', 'undo', 'edit']),
  cmd: command.optional(),
  target: z.number().int().positive().optional(),
})
export async function hosting(
  app: FastifyInstance,
  db: DB,
  bus: Bus,
  auth: (req: FastifyRequest) => Promise<Fan>,
  writer: Writer,
  queue: CommentaryQueue,
  interval: number,
  classify?: (text: string) => Promise<number[]>,
) {
  await migrate(db)
  fanRoutes(app, db, bus, auth, writer.choose, classify)
  const q = db.query
  const health = metrics(app, db, bus, auth)
  const lobby = async (f: Fixture) =>
    bus.publish({ type: 'listing', matchId: 'lobby', item: listing(f) })
  async function announce(f: Fixture, action: string) {
    const publicMatch = {
      id: f.id,
      version: f.version,
      sample: f.sample,
      setup: f.setup,
      board: f.board,
      updated: f.updated,
    }
    const { deliveries, ...board } = f.board
    const delta = action === 'record' || action === 'sample'
    const ball = deliveries.at(-1)
    if (ball && (action === 'sample' || (action === 'record' && ball.id === f.version)))
      await bus.publish({ ...wireBall(f.id, ball), version: f.version })
    await bus.publish({
      type: 'revision',
      matchId: f.id,
      version: f.version,
      action,
      ...(delta
        ? { board, updated: f.updated, count: deliveries.length, latest: deliveries.at(-1) }
        : { fixture: publicMatch }),
    })
    await lobby(f)
  }
  app.get('/api/schedule', async () => {
    const [demo] = await q("select state from matches where id='demo'")
    return [
      demoListing(demo.state),
      ...(
        await q(
          "select id,setup,board - 'deliveries' as board,sample,version from fixtures where not draft and deleted_at is null order by id",
        )
      ).map(listing),
    ]
  })
  app.get('/api/matches/:id', async (req) => {
    const f = await fixture(q, param(req))
    requireRule(!f.draft, 'Match not found.', 404)
    return { ...f, nextOver: nextHosted(f.board), seq: f.board.deliveries.at(-1)?.id ?? 0 }
  })
  app.get('/api/matches/:id/head-to-head', async (req) => {
    const f = await fixture(q, param(req))
    requireRule(!f.draft, 'Match not found.', 404)
    if (f.sample) return []
    return q(
      `select id,setup->>'date' as date,board->>'result' as result from fixtures
      where not draft and deleted_at is null and not sample and id<>$1 and board->>'status'='completed'
      and setup->'teams'->0->>'name' in ($2,$3) and setup->'teams'->1->>'name' in ($2,$3)
      order by updated desc limit 10`,
      [f.id, ...f.setup.teams.map((t) => t.name)],
    )
  })
  app.get('/api/matches/:id/balls', async (req, reply) => {
    const f = await fixture(q, param(req))
    requireRule(!f.draft, 'Match not found.', 404)
    const { since } = z
      .object({ since: z.coerce.number().int().nonnegative().default(0) })
      .parse(req.query)
    const first = f.board.deliveries[0]?.id ?? 0
    const tail = f.board.deliveries.filter((d) => d.id > since).map((d) => wireBall(f.id, d))
    if (!f.sample || since >= first - 1) return { version: f.version, balls: tail }
    // Use the pinned fixture as the replay boundary even if a loop ends mid-request.
    async function* history() {
      let cursor = since
      yield '{"version":' + f.version + ',"balls":['
      while (cursor < first - 1) {
        const page = await samplePage(q, f.id, cursor, first)
        if (!page.length) throw Error('Sample history unavailable')
        yield JSON.stringify(page.map((d) => wireBall(f.id, d))).slice(1, -1) + ','
        cursor = page.at(-1)!.id
      }
      yield JSON.stringify(tail).slice(1)
      yield '}'
    }
    return reply.type('application/json').send(Readable.from(history(), { objectMode: false }))
  })
  app.get('/api/admin', async (req) => {
    const u = await auth(req),
      root = u.role === 'admin'
    const matches = await q(
      "select id,setup,board,version,draft,sample,updated::float8 updated from fixtures where deleted_at is null and not sample and ($1 or id in (select match_id from match_members where user_id=$2 and role!='viewer')) order by updated desc",
      [root, u.id],
    )
    const teams = root
      ? await q(
          "select t.name,t.code,coalesce(json_object_agg(p.name,p.role) filter(where p.role is not null),'{}'::json) roles,json_agg(p.name order by p.position,p.name) players from teams t join players p on p.team_id=t.id and p.active group by t.id order by t.name",
        )
      : []
    return {
      matches,
      library: {
        teams,
        tournaments: root
          ? (await q('select name from tournaments order by name')).map((v) => v.name)
          : [],
      },
      health: root
        ? { ...health(), ai: writer.ready() ? 'ready' : 'fallback', gemini: !!writer.key }
        : {},
    }
  })
  app.post('/api/admin/teams', async (req) => {
    superOnly(await auth(req))
    const t = team.parse(req.body)
    await db.transaction((tx) => storeTeam(tx, t))
    return { ok: true }
  })
  app.post('/api/admin/tournaments', async (req) => {
    superOnly(await auth(req))
    const { name } = z.object({ name: z.string().trim().min(1).max(100) }).parse(req.body)
    await q('insert into tournaments values($1,$2) on conflict do nothing', [randomUUID(), name])
    return { ok: true }
  })
  app.post('/api/admin/matches', async (req) => {
    const u = await auth(req)
    superOnly(u)
    const input = z
      .object({
        setup,
        id: z.string().uuid().optional(),
        expected: z.number().int().positive().optional(),
        publish: z.boolean(),
        key: z.string().uuid().optional(),
      })
      .parse(req.body)
    const id = input.id || randomUUID(),
      c = input.setup
    if (input.publish) validate(c)
    const f = await db.transaction(async (tx) => {
      const action = input.publish ? 'publish' : 'draft'
      // Serialize retries before assigning a server-generated fixture ID.
      if (input.key) {
        if (db.postgres) await tx('select pg_advisory_xact_lock(hashtext($1))', [u.id + ':' + input.key])
        const [saved] = await tx(
          "select match_id,action,payload,version from scoring_events where actor=$1 and request_id=$2 and action in ('draft','publish')",
          [u.id, input.key],
        )
        if (saved) {
          requireRule(
            saved.action === action &&
              isDeepStrictEqual(saved.payload.setup, c) &&
              (input.id
                ? saved.match_id === id && saved.version === Number(input.expected) + 1
                : saved.version === 1),
            'Request already used for another save.',
            409,
          )
          return fixture(tx, saved.match_id)
        }
      }
      let version = 1
      if (input.id) {
        const old = await fixture(tx, id, true)
        requireRule(
          old.draft && old.version === input.expected,
          'Draft changed. Reload before saving.',
          409,
        )
        version = old.version + 1
      }
      let cup = null
      if (input.publish)
        cup = (
          await tx(
            'insert into tournaments values($1,$2) on conflict(name) do update set name=excluded.name returning id',
            [randomUUID(), c.tournament],
          )
        )[0].id
      await tx(
        'insert into fixtures(id,setup,board,version,updated,draft,sample,owner_id,tournament_id) values($1,$2,$3,$4,$5,$6,false,$7,$8) on conflict(id) do update set setup=excluded.setup,board=excluded.board,updated=excluded.updated,draft=excluded.draft,version=excluded.version,tournament_id=excluded.tournament_id',
        [
          id,
          JSON.stringify(c),
          JSON.stringify(blank(c)),
          version,
          Date.now(),
          !input.publish,
          u.id,
          cup,
        ],
      )
      if (input.publish) {
        const lineup = []
        for (const [side, t] of c.teams.entries()) {
          const players = await storeTeam(tx, t, false)
          for (const [position, player] of players.slice(0, c.size).entries())
            lineup.push({ side, position, player })
        }
        await tx(
          `insert into playing_elevens(match_id,player_id,side,position)
          select $1,player,side,position from jsonb_to_recordset($2::jsonb) as xi(player uuid,side int,position int)`,
          [id, JSON.stringify(lineup)],
        )
      }
      await tx('insert into scoring_events values($1,$2,$3,$4,$5,$6,$7)', [
        id,
        version,
        u.id,
        action,
        JSON.stringify({ setup: c }),
        Date.now(),
        input.key ?? randomUUID(),
      ])
      return fixture(tx, id)
    })
    if (!f.draft) await lobby(f).catch(() => console.warn('Published match awaiting schedule refresh'))
    return f
  })
  app.delete('/api/admin/matches/:id', async (req) => {
    const user = await auth(req)
    superOnly(user)
    const id = param(req)
    requireRule(id !== 'demo' && !id.startsWith('sample-'), 'Demo matches are protected.', 403)
    const { expected } = z.object({ expected: z.coerce.number().int().positive() }).parse(req.query)
    const deleted = await db.transaction(async (tx) => {
      const f = await fixture(tx, id, true)
      requireRule(!f.sample, 'Demo matches are protected.', 403)
      requireRule(f.version === expected, 'Match changed. Review the latest score before deleting.', 409)
      const now = Date.now()
      // Keep history for recovery. Mark private as well for compatibility during rolling deploys.
      await tx('update fixtures set deleted_at=$1,updated=$1,draft=true,version=version+1 where id=$2', [
        now,
        id,
      ])
      await tx("insert into scoring_events values($1,$2,$3,'delete',$4,$5,$6)", [
        id,
        f.version + 1,
        user.id,
        JSON.stringify({ wasDraft: f.draft }),
        now,
        randomUUID(),
      ])
      return f
    })
    if (!deleted.draft) {
      const event = { type: 'removed', id, version: deleted.version + 1 }
      await Promise.all([id, 'lobby'].map((matchId) => bus.publish({ ...event, matchId }))).catch(() =>
        console.warn('Removed match awaiting refresh'),
      )
    }
    return { id, deleted: true }
  })
  app.get('/api/admin/matches/:id', async (req) => {
    const id = param(req),
      user = await auth(req)
    return db.transaction(async (tx) => {
      const role = await permission(tx, id, user)
      const f = await fixture(tx, id, true)
      requireRule(!f.sample, 'Automatic sample.', 403)
      return details(tx, f, role)
    })
  })
  app.post('/api/admin/matches/:id/members', async (req) => {
    const id = param(req),
      u = await auth(req)
    const { email, role } = z
      .object({
        email: z.string().trim().toLowerCase().email(),
        role: z.enum(['scorer', 'manager', 'viewer']),
      })
      .parse(req.body)
    await db.transaction(async (tx) => {
      const f = await fixture(tx, id, true)
      requireRule(!f.sample && !f.draft, 'Publish a match first.')
      const r = await permission(tx, id, u)
      requireRule(
        r === 'admin' || (r === 'manager' && role !== 'manager'),
        'Only an administrator can grant this role.',
        403,
      )
      const [target] = await tx('select id,role from users where email=$1', [email])
      requireRule(target && target.role === 'fan', 'Registered fan required.', 404)
      if (r === 'manager')
        requireRule(
          !(
            await tx("select 1 from match_members where match_id=$1 and user_id=$2 and role='manager'", [
              id,
              target.id,
            ])
          ).length,
          'Only an administrator can change managers.',
          403,
        )
      await tx(
        'insert into match_members values($1,$2,$3) on conflict(match_id,user_id) do update set role=excluded.role',
        [id, target.id, role],
      )
      await tx('insert into access_log values($1,$2,$3,$4,$5,$6)', [
        randomUUID(),
        id,
        u.id,
        target.id,
        role,
        Date.now(),
      ])
    })
    return { ok: true }
  })
  app.post('/api/admin/matches/:id/events', async (req) => {
    const id = param(req),
      u = await auth(req),
      input = envelope.parse(req.body)
    requireRule(await bus.allow('score:' + u.id, 120, 60000), 'Scoring too quickly. Please wait.', 429)
    const { action, cmd, target, key, expected } = input
    const out = await db.transaction(async (tx) => {
      const f = await fixture(tx, id, true),
        role = await permission(tx, id, u)
      requireRule(!f.draft && !f.sample, 'Only published manual matches can be scored.', 403)
      const [sent] = await tx(
        'select actor,action,payload from scoring_events where match_id=$1 and request_id=$2',
        [id, key],
      )
      if (sent) {
        requireRule(
          sent.actor === u.id &&
            sent.action === action &&
            isDeepStrictEqual(sent.payload.cmd, cmd) &&
            sent.payload.target === target,
          'Request key already used.',
          409,
        )
        return { value: await details(tx, f, role), changed: false }
      }
      requireRule(
        expected === f.version,
        'Another scorer updated the match. Check the latest score.',
        409,
      )
      const rows = await events(tx, id),
        entries = reduceLog(rows)
      if (action !== 'undo') requireRule(cmd, 'Missing command.')
      if (action === 'undo') requireRule(target && target <= entries.length, 'Invalid undo count.')
      if (role === 'scorer') {
        const restricted = ['abandon', 'draw', 'declare', 'forfeit', 'target']
        requireRule(
          !(cmd && restricted.includes(cmd.kind)) &&
            !(action === 'undo' && entries.slice(-target!).some((e) => restricted.includes(e.cmd.kind))),
          'A match administrator must approve this change.',
          403,
        )
      }
      if (action === 'edit')
        requireRule(
          target && entries.some((a) => a.id === target && a.cmd.kind === cmd?.kind),
          'Invalid correction.',
        )
      const at = Date.now(),
        version = f.version + 1
      if (action === 'record') applyEvent(f.board, f.setup, { cmd: cmd!, id: version, at })
      else
        f.board = project(
          f.setup,
          reduceLog([...rows, { action, payload: { cmd, target }, at, version }]),
        )
      f.version = version
      f.updated = at
      await tx('insert into scoring_events values($1,$2,$3,$4,$5,$6,$7)', [
        id,
        version,
        u.id,
        action,
        JSON.stringify({ cmd, target }),
        at,
        key,
      ])
      await persist(tx, f, action !== 'record')
      const ranked =
        action !== 'record' || cmd?.kind === 'ball' ? await settle(tx, f, action !== 'record') : false
      return { value: await details(tx, f, role), changed: true, ranked }
    })
    if (out.changed) {
      const f = out.value
      await announce(f, action)
      if (out.ranked) await publishRanks(bus, q, f)
      const d = f.board.deliveries.find((v) => v.id === (action === 'edit' ? target : f.version))
      if (
        d &&
        d === f.board.deliveries.at(-1) &&
        !d.cmd.note &&
        f.setup.provider !== 'template' &&
        f.setup.language !== 'hi'
      )
        if (!queue.enqueue(() => writeComment(db, bus, writer, f, d)))
          console.warn('Commentary queue full. Kept instant call.')
    }
    return out.value
  })
  let ticking = false
  const compact = process.env.COMPACT_CLOUD === 'true'
  let slot = 0
  const timer = interval
    ? setInterval(async () => {
        if (ticking) return
        ticking = true
        try {
          // Stagger extra rooms on the small cloud instance. The primary demo has its own clock.
          const due = compact
            ? [{ id: 'sample-' + (1 + (slot++ % 3)) }]
            : await q(
                "select id from fixtures where sample and id in ('sample-1','sample-2','sample-3') and updated<=$1",
                [Date.now() - interval],
              )
          for (const { id } of due) {
            const f = await db.transaction(async (tx) => {
              const row = await fixture(tx, id, true)
              if (!row.sample || Date.now() - row.updated < interval) return
              const seq = (row.board.deliveries.at(-1)?.id ?? 0) + 1
              if (row.board.status === 'completed') {
                await archiveSample(tx, id, row.board.deliveries)
                row.board = { ...blank(row.setup), loop: (row.board.loop ?? 1) + 1 }
                applyEvent(row.board, row.setup, { id: 0, cmd: { kind: 'start' }, at: Date.now() })
              }
              cycle(row.board, row.setup, Date.now(), seq)
              await settle(tx, row)
              row.version++
              row.updated = Date.now()
              await tx('update fixtures set board=$1,version=$2,updated=$3 where id=$4', [
                JSON.stringify(row.board),
                row.version,
                row.updated,
                id,
              ])
              return row
            })
            if (f) {
              await announce(f, 'sample')
              if (f.board.deliveries.at(-1)!.num % 6 === 0) await publishRanks(bus, q, f)
            }
          }
        } catch {
          console.warn('Sample update deferred')
        } finally {
          ticking = false
        }
      }, interval)
    : null
  return () => {
    if (timer) clearInterval(timer)
  }
}
