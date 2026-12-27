import { Readable } from 'node:stream'
import { compact, streamBalls, blockSize } from './history.ts'
import { gzipSync } from 'node:zlib'
import { hosting } from './hosted.ts'
import { demoListing } from '../shared/host.ts'
import Fastify, { type FastifyRequest } from 'fastify'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { extname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { hash, verify } from '@node-rs/argon2'
import jwt from 'jsonwebtoken'
import * as push from 'web-push'
import {
  applyBall,
  simulate,
  nextOver,
  buckets,
  points,
  type Fan,
  type Outcome,
  type State,
} from '../shared/game.ts'
import { CommentaryQueue } from './commentary.ts'
import { writeDemo } from './writer.ts'
import { answer, createAI, lines, moderate, summarize, abusive } from './ai.ts'
import { openDb, leaderboard, messages, snapshot } from './db.ts'
import { hub } from './hub.ts'
import { classifier } from './moderation.ts'

type Config = {
  database: string
  secret: string
  interval: number
  redis?: string
  model?: boolean
  admin?: { email: string; password: string }
  vapid?: { publicKey: string; privateKey: string }
}
function fail(statusCode: number, message: string): never {
  throw Object.assign(new Error(message), { statusCode })
}
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
})
const userFields = 'id,name,email,role'
const protect = (password: string) => hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 })
const root = '/api/matches/demo'
export async function build(cfg: Config) {
  const app = Fastify({ bodyLimit: 16384 })
  if (process.env.LOG_REQUESTS === 'true')
    app.addHook('onResponse', async (req, res) => {
      console.info(
        JSON.stringify({
          request: req.id,
          method: req.method,
          route: req.routeOptions.url,
          status: res.statusCode,
          ms: Math.round(res.elapsedTime),
        }),
      )
    })
  const db = await openDb(cfg.database),
    q = db.query
  const bus = await hub(app.server, q, cfg.redis)
  const classify = cfg.model === false ? undefined : await classifier()
  const ai = createAI(cfg.model !== false)
  if (cfg.admin) {
    const admin = credentials.parse(cfg.admin)
    await q(
      "INSERT INTO users VALUES($1,$2,'Admin',$3,'admin') ON CONFLICT(email) DO UPDATE SET password=excluded.password WHERE users.role='admin'",
      [randomUUID(), admin.email, await protect(admin.password)],
    )
  }
  if (cfg.vapid)
    push.setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
      cfg.vapid.publicKey,
      cfg.vapid.privateKey,
    )
  async function notify(text: string) {
    if (!cfg.vapid) return
    const time = Date.now()
    const subscriptions = await q(
      'UPDATE subscriptions SET last_sent=$1 WHERE last_sent<$2 RETURNING data',
      [time, time - 120000],
    )
    for (const { data } of subscriptions)
      push.sendNotification(data, JSON.stringify({ text }), { TTL: 60 }).catch((err) => {
        if ([404, 410].includes(err.statusCode))
          void q('DELETE FROM subscriptions WHERE endpoint=$1', [data.endpoint])
      })
  }
  app.setErrorHandler((e: any, _, reply) => {
    const invalid = e instanceof z.ZodError
    const code = invalid ? 400 : (e.statusCode ?? 500)
    if (code >= 500)
      console.error(
        JSON.stringify({ event: 'request_failed', request: _.id, status: code, type: e.name }),
      )
    reply.code(code).send({
      error: {
        code,
        message: invalid
          ? _.url.startsWith('/api/admin/')
            ? e.issues
                .slice(0, 2)
                .map((i: z.core.$ZodIssue) => i.path.join('.') + ' — ' + i.message)
                .join('. ')
            : 'Check the form fields and try again.'
          : code >= 500
            ? 'Service unavailable. Please retry.'
            : e.message,
      },
    })
  })
  app.setNotFoundHandler((_, res) => res.code(404).send({ error: { code: 404, message: 'Not found' } }))
  app.addHook('onSend', async (_, reply) => {
    reply
      .header('X-Content-Type-Options', 'nosniff')
      .header(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data:; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      )
      .header(
        'Cache-Control',
        _.url.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-store',
      )
  })
  if (existsSync('web/dist/index.html')) {
    const mime: Record<string, string> = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'text/javascript',
      '.svg': 'image/svg+xml',
      '.jpg': 'image/jpeg',
      '.png': 'image/png',
      '.woff2': 'font/woff2',
      '.webmanifest': 'application/manifest+json',
    }
    for (const file of readdirSync('web/dist', { recursive: true }) as string[]) {
      const type = mime[extname(file)]
      if (!type) continue
      const data = readFileSync('web/dist/' + file)
      const gzip =
        data.length > 900 && /^(text|application)\//.test(type) ? gzipSync(data, { level: 9 }) : null
      app.get('/' + (file === 'index.html' ? '' : file), (req, reply) => {
        reply.type(type)
        if (gzip) {
          reply.header('Vary', 'Accept-Encoding')
          if (req.headers['accept-encoding']?.split(',').some((x) => x.trim() === 'gzip'))
            return reply.header('Content-Encoding', 'gzip').send(gzip)
        }
        return reply.send(data)
      })
    }
  }
  const revision = existsSync('release-id') ? readFileSync('release-id', 'utf8').trim() : 'development'
  app.get('/api/version', () => ({ revision }))
  app.get('/api/health', () => ({ status: 'ok' }))
  app.get('/api/time', () => ({ now: Date.now() }))
  async function auth(req: FastifyRequest): Promise<Fan> {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1]
    if (!token) fail(401, 'Sign in to continue.')
    let id
    try {
      id = jwt.verify(token, cfg.secret, { algorithms: ['HS256'] }).sub
    } catch {
      fail(401, 'Your session expired. Please sign in again.')
    }
    const [user] = await q<Fan>('SELECT ' + userFields + ' FROM users WHERE id=$1', [id])
    if (!user) fail(401, 'Unknown account.')
    return user
  }
  function session(user: Fan) {
    return {
      token: jwt.sign({ sub: user.id }, cfg.secret, { expiresIn: '12h', algorithm: 'HS256' }),
      user,
    }
  }
  app.post('/api/auth/signup', async (req) => {
    if (!(await bus.allow('signup:' + req.ip, 30, 60000))) fail(429, 'Try again in a minute.')
    const { email, password, name } = credentials
      .extend({ name: z.string().trim().min(1).max(36) })
      .parse(req.body)
    if (abusive(name)) fail(422, 'Choose another display name.')
    const [user] = await q(
      "INSERT INTO users VALUES($1,$2,$3,$4,'fan') ON CONFLICT DO NOTHING RETURNING " + userFields,
      [randomUUID(), email, name, await protect(password)],
    )
    if (!user) fail(409, 'That email is already registered.')
    return session(user)
  })
  app.post('/api/auth/login', async (req) => {
    if (!(await bus.allow('login:' + req.ip, 10, 60000))) fail(429, 'Try again in a minute.')
    const { email, password } = credentials.parse(req.body)
    const [row] = await q('SELECT * FROM users WHERE email=$1', [email])
    if (!row || !(await verify(row.password, password))) fail(401, 'Incorrect email or password.')
    const { password: _, ...user } = row
    return session(user)
  })
  function match(state: State) {
    return {
      id: 'demo',
      title: 'India vs Australia',
      status: 'live',
      format: 'T20',
      ...state,
      score: state.cards.at(-1),
      nextOver: nextOver(state),
    }
  }
  app.get('/api/matches', async () => ({
    matches: [
      match(await snapshot(q)),
      ...(await q(
        "SELECT id,setup->>'title' title,setup->>'format' format,board->>'status' status,sample FROM fixtures WHERE NOT draft AND deleted_at is null ORDER BY id",
      )),
    ],
  }))
  app.get(root, async () => match(await snapshot(q)))
  app.get(root + '/balls', async (req, reply) => {
    const { since, before } = z
      .object({
        since: z.coerce.number().int().nonnegative().default(0),
        before: z.coerce.number().int().positive().optional(),
      })
      .parse(req.query)
    const end = Math.min((await snapshot(q)).seq, (before ?? Number.MAX_SAFE_INTEGER) - 1)
    return reply
      .type('application/json')
      .send(Readable.from(streamBalls(q, since, end), { objectMode: false }))
  })
  app.get(root + '/centre', (req) => {
    const { limit } = z
      .object({ limit: z.coerce.number().int().min(1).max(320).default(320) })
      .parse(req.query)
    return db.transaction(async (query) => {
      const state = await snapshot(query)
      const balls = (
        await query('SELECT ball FROM balls WHERE seq<=$1 ORDER BY seq DESC LIMIT $2', [
          state.seq,
          limit,
        ])
      ).map((b) => b.ball)
      return {
        state,
        balls,
        chats: await messages(query),
        leaders: await leaderboard(query),
        key: cfg.vapid?.publicKey,
      }
    })
  })
  app.get(root + '/leaderboard', async () => ({ leaderboard: await leaderboard(q) }))
  app.get(root + '/predictions', async (req) => {
    const fan = await auth(req)
    const predictions = await q(
      'SELECT loop,innings,over_no AS "over",bucket,points FROM predictions WHERE user_id=$1 ORDER BY loop DESC,innings DESC,over_no DESC LIMIT 20',
      [fan.id],
    )
    const [me] = await q(
      `SELECT * FROM (SELECT user_id,sum(points)::int points,rank() OVER(ORDER BY sum(points) DESC)::int rank FROM predictions WHERE points IS NOT NULL GROUP BY user_id) x WHERE user_id=$1`,
      [fan.id],
    )
    return { predictions, me }
  })
  app.post(root + '/predictions', async (req) => {
    const fan = await auth(req)
    const body = z
      .object({
        innings: z.number().int().min(1).max(2),
        over: z.number().int().min(1).max(20),
        loop: z.number().int().optional(),
        bucket: z.enum(buckets),
      })
      .parse(req.body)
    return db.transaction(async (query) => {
      const next = nextOver(await snapshot(query, true))
      if (
        body.innings !== next.innings ||
        body.over !== next.over ||
        (body.loop !== undefined && next.loop !== body.loop)
      )
        fail(409, 'That over is locked. Try the next over.')
      const rows = await query(
        'INSERT INTO predictions VALUES($1,$2,$3,$4,$5,null) ON CONFLICT DO NOTHING RETURNING bucket',
        [fan.id, next.loop, next.innings, next.over, body.bucket],
      )
      if (!rows.length) fail(409, 'You already predicted this over.')
      return { ...next, bucket: body.bucket }
    })
  })
  app.get(root + '/chat', async () => ({ messages: await messages(q) }))
  app.post(root + '/chat', async (req) => {
    const fan = await auth(req)
    const { text } = z.object({ text: z.string().trim().min(1).max(300) }).parse(req.body)
    if (abusive(text)) fail(422, 'Please keep chat respectful.')
    if (!(await bus.allow('chat:' + fan.id, 5, 10000)))
      fail(429, 'Five messages per 10 seconds. Please wait.')
    if (!(await moderate(text, ai.choose, classify))) fail(422, 'Please keep chat respectful.')
    const msg = { id: randomUUID(), name: fan.name, text, created: Date.now() }
    await q('INSERT INTO chat VALUES($1,$2,$3,$4)', [msg.id, fan.id, text, msg.created])
    await bus.publish({ type: 'chat', ...msg })
    return msg
  })
  app.post(root + '/ask', async (req) => {
    const { question } = z.object({ question: z.string().trim().min(1).max(220) }).parse(req.body)
    if (!(await bus.allow('ask:' + req.ip, 60, 60000))) fail(429, 'Too many questions. Please wait.')
    const state = await snapshot(q)
    const last = /last|previous|catch/i.test(question)
      ? (await q('SELECT ball FROM balls WHERE seq=$1', [state.seq]))[0].ball
      : undefined
    return { answer: await answer(question, state, ai.choose, last) }
  })
  app.post(root + '/notifications', async (req) => {
    if (!cfg.vapid) fail(503, 'Notifications disabled')
    if (!(await bus.allow('alerts:' + req.ip, 10, 60000))) fail(429, 'Try again in a minute.')
    const sub = z
      .object({
        endpoint: z.string().url().max(2048),
        keys: z.object({
          p256dh: z.string().regex(/^[\w-]{87}$/),
          auth: z.string().regex(/^[\w-]{22}$/),
        }),
        remove: z.boolean().optional(),
      })
      .parse(req.body)
    const url = new URL(sub.endpoint)
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !/(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/.test(
        url.hostname,
      )
    )
      fail(400, 'Unsupported push service.')
    if (!sub.remove) {
      try {
        push.generateRequestDetails(sub, 'Wicket')
      } catch {
        fail(400, 'Invalid subscription.')
      }
    }
    if (sub.remove)
      await q("DELETE FROM subscriptions WHERE endpoint=$1 AND data->'keys'= $2::jsonb", [
        sub.endpoint,
        JSON.stringify(sub.keys),
      ])
    else
      await q('INSERT INTO subscriptions(endpoint,data) VALUES($1,$2) ON CONFLICT DO NOTHING', [
        sub.endpoint,
        JSON.stringify(sub),
      ])
    return { ok: true }
  })
  async function bowl(manual = true, outcome?: Outcome) {
    // The conditional UPDATE acquires the same row lock used by prediction writers.
    // A stale proposal (another scorer, replica or innings summary) writes nothing.
    // PostgreSQL commits the delivery, score and settlement in one round trip.
    let delivery
    for (let attempt = 0; attempt < 3; attempt++) {
      const old = await snapshot(q)
      const now = Date.now()
      const { ball, state } = applyBall(old, outcome ?? simulate(old), now)
      ball.commentary = lines(ball)[ball.seq % 3]
      const runs = state.cards.at(-1)!.overRuns.at(-1)!
      const saved = await q(
        `WITH advanced AS (
           UPDATE matches SET state=$1,last_tick=$2
           WHERE id='demo' AND state=$3::jsonb AND last_tick <= $4 RETURNING id
         ), settled AS (
           UPDATE predictions SET points=CASE bucket WHEN '0-5' THEN $5::int WHEN '6-10' THEN $6::int ELSE $7::int END
           FROM advanced WHERE $8::boolean AND loop=$9 AND innings=$10 AND over_no=$11 AND points IS NULL
         )
         INSERT INTO balls(seq,ball) SELECT $12::bigint,$13::jsonb FROM advanced RETURNING seq`,
        [
          JSON.stringify(state),
          now,
          JSON.stringify(old),
          manual ? Number.MAX_SAFE_INTEGER : now - cfg.interval,
          ...buckets.map((b) => points(runs, b)),
          ball.overEnd,
          ball.loop,
          ball.innings,
          ball.over,
          ball.seq,
          JSON.stringify(ball),
        ],
      )
      if (saved.length) {
        delivery = { state, ball }
        break
      }
      if (!manual) return
    }
    if (manual && !delivery) fail(409, 'The score changed. Please retry.')
    if (!delivery) return
    const { state, ball } = delivery
    await bus.publish(ball)
    await bus.publish({ type: 'snapshot', state })
    await bus.publish({ type: 'listing', matchId: 'lobby', item: demoListing(state) })
    if (ball.overEnd) await bus.publish({ type: 'leaderboard', leaders: await leaderboard(q) })
    if (process.env.COMPACT_CLOUD === 'true' && ball.seq % blockSize === 0) {
      void compact(db, ball.seq)
        .then(() =>
          q("delete from ai_usage_logs where match_id='demo' and requested='local' and at<$1", [
            Date.now() - 7 * 86400000,
          ]),
        )
        .catch(() => console.warn('Archive deferred'))
    }
    if (ball.wicket) void notify(ball.commentary).catch(console.error)
    if (cfg.model !== false && !queue.enqueue(() => writeDemo(db, bus, writer, ball)))
      console.warn('Commentary queue full. Kept instant call.')
    if (ball.inningsEnd) {
      const card = state.cards.at(-1)!
      void summarize(card, ai.choose)
        .then(async (summary) => {
          await q(
            "UPDATE matches SET state=jsonb_set(state,$1::text[],to_jsonb($2::text)) WHERE id='demo' AND state->>'loop'=$3",
            ['{cards,' + (ball.innings - 1) + ',summary}', summary, String(ball.loop)],
          )
          await bus.publish({
            type: 'summary',
            loop: ball.loop,
            innings: ball.innings,
            summary,
            highlights: card.highlights,
          })
        })
        .catch(console.error)
    }
    return ball
  }
  app.post(root + '/simulate', async (req) => {
    if ((await auth(req)).role !== 'admin') fail(403, 'Admin access required.')
    return bowl()
  })
  const queue = new CommentaryQueue()
  const writer = { ...ai, key: cfg.model === false ? undefined : process.env.GEMINI_API_KEY }
  const stopHosting = await hosting(app, db, bus, auth, writer, queue, cfg.interval, classify)
  let busy = false,
    due = 0
  const timer = cfg.interval
    ? setInterval(
        async () => {
          if (busy || Date.now() < due) return
          busy = true
          try {
            const sent = await bowl(false)
            if (sent) due = sent.timestamp + cfg.interval
          } catch (e) {
            console.error(e)
          } finally {
            busy = false
          }
        },
        Math.min(125, cfg.interval),
      )
    : null
  const close = async () => {
    if (timer) clearInterval(timer)
    stopHosting()
    await queue.close()
    ai.close()
    await bus.close()
    await app.close()
    await db.close()
  }
  return { app, db, bowl, close }
}
