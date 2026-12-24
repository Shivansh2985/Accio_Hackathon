import pg from 'pg'
import { initial, applyBall, simulate, type State } from '../shared/game.ts'
import { lines } from './ai.ts'

export type Query = <T = any>(sql: string, args?: unknown[]) => Promise<T[]>
type Client = { query: (sql: string, args: any[]) => Promise<{ rows: any[] }> }
const wrap =
  (client: Client): Query =>
  async (sql, args = []) =>
    (await client.query(sql, args)).rows
export async function openDb(path: string) {
  const pool = /^postgres(ql)?:/.test(path)
    ? new pg.Pool({
        connectionString: path,
        max: process.env.COMPACT_CLOUD === 'true' ? 5 : 10,
        connectionTimeoutMillis: 8000,
        ...(process.env.PG_CA_BASE64
          ? {
              ssl: {
                ca: Buffer.from(process.env.PG_CA_BASE64, 'base64').toString(),
                rejectUnauthorized: true,
              },
            }
          : {}),
      })
    : null
  pool?.on('error', () => console.warn('Postgres connection lost. Reconnecting on next use.'))
  const local = pool ? null : new (await import('@electric-sql/pglite')).PGlite(path)
  const query = wrap(pool ?? local!)
  async function transaction<T>(fn: (q: Query) => Promise<T>) {
    if (local) return local.transaction((tx) => fn(wrap(tx)))
    const client = await pool!.connect()
    try {
      await client.query('BEGIN')
      const value = await fn(wrap(client))
      await client.query('COMMIT')
      return value
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }
  await transaction(async (q) => {
    if (pool) await q('SELECT pg_advisory_xact_lock(946102)')
    for (const sql of [
      'CREATE TABLE IF NOT EXISTS users(id uuid PRIMARY KEY,email text UNIQUE NOT NULL,name text NOT NULL,password text NOT NULL,role text NOT NULL)',
      'CREATE TABLE IF NOT EXISTS matches(id text PRIMARY KEY,state jsonb NOT NULL,last_tick bigint NOT NULL)',
      'CREATE TABLE IF NOT EXISTS balls(seq bigint PRIMARY KEY,ball jsonb NOT NULL)',
      'CREATE TABLE IF NOT EXISTS ball_blocks(first_seq bigint primary key,last_seq bigint unique not null,payload bytea not null)',
      'CREATE TABLE IF NOT EXISTS predictions(user_id uuid REFERENCES users(id),loop integer,innings integer,over_no integer,bucket text NOT NULL,points integer,PRIMARY KEY(user_id,loop,innings,over_no))',
      'CREATE INDEX IF NOT EXISTS pending ON predictions(loop,innings,over_no) WHERE points IS NULL',
      'CREATE TABLE IF NOT EXISTS chat(id uuid PRIMARY KEY,user_id uuid REFERENCES users(id),body text NOT NULL,created bigint NOT NULL)',
      'CREATE INDEX IF NOT EXISTS recent ON chat(created DESC)',
      'CREATE TABLE IF NOT EXISTS subscriptions(endpoint text PRIMARY KEY,data jsonb NOT NULL,last_sent bigint DEFAULT 0)',
    ])
      await q(sql)
    if (!(await q("SELECT id FROM matches WHERE id='demo'")).length) {
      let s = initial()
      for (let i = 0; i < 76; i++) {
        const { state, ball } = applyBall(s, simulate(s), Date.now() - (76 - i) * 2500)
        ball.commentary = lines(ball)[i % 3]
        s = state
        await q('INSERT INTO balls VALUES($1,$2)', [ball.seq, JSON.stringify(ball)])
      }
      await q("INSERT INTO matches VALUES('demo',$1,0)", [JSON.stringify(s)])
    }
  })
  return {
    query,
    postgres: !!pool,
    transaction,
    close: async () => {
      await pool?.end()
      await local?.close()
    },
  }
}
export type DB = Awaited<ReturnType<typeof openDb>>
export async function snapshot(q: Query, lock = false): Promise<State> {
  return (await q("SELECT state FROM matches WHERE id='demo'" + (lock ? ' FOR UPDATE' : '')))[0].state
}
export const leaderboard = (q: Query) =>
  q(`SELECT u.id,u.name,sum(p.points)::int points,count(*) FILTER(WHERE p.points=10)::int correct,
 rank() OVER(ORDER BY sum(p.points) DESC)::int rank FROM predictions p JOIN users u ON p.user_id=u.id
 WHERE p.points IS NOT NULL GROUP BY u.id ORDER BY points DESC,u.id LIMIT 20`)
export const messages = (q: Query) =>
  q(
    'SELECT c.id,u.name,c.body AS text,c.created::float8 created FROM chat c JOIN users u ON c.user_id=u.id ORDER BY c.created DESC LIMIT 60',
  )
