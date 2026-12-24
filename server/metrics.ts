import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { DB } from './db.ts'
import type { Fan } from '../shared/game.ts'
import type { hub } from './hub.ts'
import { z } from 'zod'
const day = 86400000
const round = (n: number) => Math.round(n * 10) / 10
const average = (values: number[]) =>
  values.length ? round(values.reduce((a, b) => a + b, 0) / values.length) : null
const unique = (rows: any[], k = 'visitor') => new Set(rows.map((x) => x[k])).size
function group(rows: any[], k: string) {
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(row[k], (counts.get(row[k]) || 0) + 1)
  return Object.fromEntries(counts)
}
export function metrics(
  app: FastifyInstance,
  db: DB,
  bus: Awaited<ReturnType<typeof hub>>,
  auth: (req: FastifyRequest) => Promise<Fan>,
) {
  let count = 0,
    errors = 0,
    ms = 0,
    peak = 0
  app.addHook('onResponse', async (req, reply) => {
    if (!req.url.startsWith('/api/')) return
    count++
    ms += reply.elapsedTime
    if (reply.statusCode >= 400) errors++
    peak = Math.max(peak, bus.count())
  })
  const health = () => ({
    online: bus.count(),
    peak: Math.max(peak, bus.count()),
    mean: count ? round(ms / count) : 0,
    errors,
    count,
  })
  const visit = z.object({
    id: z.string().uuid(),
    visitor: z.string().uuid(),
    page: z.string().regex(/^(home|demo|sample-[1-5]|[a-f0-9-]{36})$/),
    device: z.enum(['Mobile', 'Tablet', 'Desktop']),
    source: z.enum(['Direct', 'Internal', 'Referral']),
    region: z.string().regex(/^[a-zA-Z_-]{1,24}$/),
    view: z.boolean(),
    installed: z.boolean(),
    disconnects: z.number().int().min(0).max(1000),
    delay: z.number().int().min(0).max(60000).nullable(),
  })
  app.post('/api/visit', async (req) => {
    if (!(await bus.allow('visit:' + req.ip, 180, 60000))) return { ok: false }
    const v = visit.parse(req.body)
    await db.query(
      `insert into visits values($1,$2,$3,$4,$5,$6,$7,$7,$8,$9,$10,$11)
 on conflict(id,match_id) do update set touched=excluded.touched,views=visits.views+excluded.views,installed=excluded.installed,disconnections=greatest(visits.disconnections,excluded.disconnections),delay=coalesce(excluded.delay,visits.delay)
 where visits.visitor=excluded.visitor`,
      [
        v.id,
        v.visitor,
        v.page,
        v.device,
        v.source,
        v.region,
        Date.now(),
        Number(v.view),
        v.disconnects,
        v.installed,
        v.delay,
      ],
    )
    return { ok: true }
  })
  app.get('/api/admin/analytics', async (req, res) => {
    if ((await auth(req)).role !== 'admin')
      return res.code(403).send({ error: { code: 403, message: 'Administrator only.' } })
    const { days, match } = z
      .object({
        days: z.coerce.number().int().min(1).max(30).default(7),
        match: z.string().max(50).default(''),
      })
      .parse(req.query)
    const now = Date.now(),
      from = now - days * day
    const all = await db.query("select * from visits where touched>=$1 and ($2='' or match_id=$2)", [
      now - Math.max(30, days * 2) * day,
      match,
    ])
    const rows = all.filter((v) => +v.touched >= from),
      previous = all.filter((v) => +v.touched < from && +v.touched >= from - days * day)
    const totals = new Map<string, Set<string>>()
    for (const row of rows) {
      if (!totals.has(row.visitor)) totals.set(row.visitor, new Set())
      totals.get(row.visitor)!.add(row.id)
    }
    const returns = [...totals.values()].filter((x) => x.size > 1).length
    const [ai] = await db.query(
      `select count(*)::int as calls,count(*) filter(where outcome='ok')::int as ok,round(avg(latency))::int as mean,sum(tokens)::float8 as tokens from ai_usage_logs where at>=$1 and ($2='' or match_id=$2)`,
      [from, match],
    )
    const logs = await db.query(
      `select match_id as id,revision,at::float8 as at,coalesce(requested,provider) as requested,provider,latency,tokens,outcome,detail from ai_usage_logs where at>=$1 and ($2='' or match_id=$2) order by at desc limit 50`,
      [from, match],
    )
    const geminiLogs = await db.query(
      `select match_id as id,revision,at::float8 as at,coalesce(requested,provider) as requested,provider,latency,tokens,outcome,detail from ai_usage_logs where at>=$1 and ($2='' or match_id=$2) and coalesce(requested,provider)='gemini' order by at desc limit 50`,
      [from, match],
    )
    const [{ size }] = await db.query('select pg_database_size(current_database())::float8 size')
    const [{ n, corrections }] = await db.query(
      "select count(*)::int n,count(*) filter(where action in ('edit','undo'))::int corrections from scoring_events where at>=$1 and ($2='' or match_id=$2)",
      [from, match],
    )
    const devices = group(rows, 'device'),
      sources = group(rows, 'source'),
      regions = group(rows, 'region')
    const titles = await db.query("select id,setup->>'title' title from fixtures where not draft")
    const matches = Object.fromEntries([
      ['home', 'Home'],
      ['demo', 'India vs Australia · Demo'],
      ...titles.map((t) => [t.id, t.title]),
    ])
    const engagement = Object.keys(group(rows, 'match_id'))
      .map((id) => {
        const r = rows.filter((v) => v.match_id === id)
        return {
          id,
          title: matches[id] ?? 'Unknown',
          views: r.reduce((n, v) => n + v.views, 0),
          seconds: round(r.reduce((n, v) => n + (v.touched - v.started), 0) / 1000),
        }
      })
      .sort((a, b) => b.views - a.views)
    const trend = Array.from({ length: days }, (_, i) =>
      unique(rows.filter((v) => v.touched >= from + i * day && v.touched < from + (i + 1) * day)),
    )

    const active = (n: number) => unique(all.filter((v) => v.touched >= now - n))
    const sessions = new Map<string, { start: number; end: number; drops: number }>()
    for (const r of rows) {
      const prev = sessions.get(r.id)
      sessions.set(r.id, {
        start: Math.min(prev?.start ?? now, +r.started),
        end: Math.max(prev?.end ?? 0, +r.touched),
        drops: Math.max(prev?.drops ?? 0, r.disconnections),
      })
    }
    const spans = [...sessions.values()]
    const hourly = Array.from(
      { length: 24 },
      (_, i) => spans.filter((s) => s.start >= from && new Date(s.start).getUTCHours() === i).length,
    )
    const prior = new Set(previous.map((r) => r.visitor))
    const returning = [...totals.keys()].filter((v) => prior.has(v)).length
    const h = health()
    return {
      audience: {
        'Active in last minute': active(60000),
        'Unique visitors': unique(rows),
        'Daily active': active(day),
        'Weekly active': active(7 * day),
        'Monthly active': active(30 * day),
        Sessions: unique(rows, 'id'),
        'Mean session seconds': average(spans.map((s) => (s.end - s.start) / 1000)),
        'Previous period retained %': prior.size ? round((100 * returning) / prior.size) : null,
        'New vs previous period': totals.size - returning,
        'Mean page seconds': average(rows.map((r) => (r.touched - r.started) / 1000)),
        'Returning visitors': returns,
        'Single-session visitors': totals.size - returns,
        'Page views': rows.reduce((s, x) => s + x.views, 0),
        'Repeat visitor %': totals.size ? round((returns * 100) / totals.size) : null,
        'Standalone users': unique(rows.filter((r) => r.installed)),
        'Previous period visitors': unique(previous),
        'Previous period views': previous.reduce((s, v) => s + v.views, 0),
        'Most viewed match': engagement.find((x) => x.id !== 'home')?.title ?? null,
        'Engaged ≥30s': rows.filter((r) => r.touched - r.started >= 30000).length,
      },
      system: {
        'Live sockets': h.online,
        'Peak sockets sampled': h.peak,
        'API requests': h.count,
        'Mean API ms': h.mean,
        'Request errors': h.errors,
        'Observed sync ms': average(rows.filter((v) => v.delay != null).map((v) => v.delay)),
        'Socket drops': spans.reduce((s, v) => s + v.drops, 0),
        'Sessions with drops %': spans.length
          ? round((100 * spans.filter((s) => s.drops).length) / spans.length)
          : null,
        'Scoring changes': n,
        Corrections: corrections,
        'Correction %': n ? round((100 * corrections) / n) : null,
        'Database MiB': round(size / 1048576),
        'AI calls': ai.calls,
        'AI success %': ai.calls ? round((100 * ai.ok) / ai.calls) : null,
        'Mean AI ms': ai.mean,
        'Reported AI tokens': ai.tokens,
      },
      logs,
      geminiLogs,
      measuredAt: now,
      trend,
      hourly,
      devices,
      sources,
      regions,
      engagement,
      matches,
    }
  })
  return health
}
