import type { DB } from './db.ts'
import type { hub } from './hub.ts'
import type { Choose } from './ai.ts'
import { fixture } from './hosted.ts'
import type { Fixture, Delivery } from '../shared/host.ts'

export type Writer = { choose: Choose; ready: () => boolean; key?: string }
let retryAfter = 0,
  failures = 0
export async function gemini(
  key: string,
  prompt: string,
  options: string[],
  request: typeof fetch = fetch,
) {
  // Intentionally omit provider bodies, URLs, player data and credentials from diagnostics.
  const trace = (reason: string) => {
    if (process.env.GEMINI_DIAGNOSTICS === 'true') console.warn('Gemini selection skipped', reason)
  }
  if (Date.now() < retryAfter) return trace('cooldown')
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  if (!/^[a-z0-9.-]+$/i.test(model)) return trace('invalid model name')
  const signal = AbortSignal.timeout(4000)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await request(
        'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
        {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text:
                      prompt +
                      ' Choose the best supported line. Respond only with the zero-based option index: ' +
                      JSON.stringify(options),
                  },
                ],
              },
            ],
            generationConfig: { maxOutputTokens: 256, temperature: 0.3 },
          }),
        },
      )
      if (!res.ok) trace('HTTP ' + res.status)
      if (res.status === 429) {
        retryAfter = Date.now() + Math.max(60000, (Number(res.headers.get('retry-after')) || 0) * 1000)
        return
      }
      if (res.status >= 500 && attempt === 0) continue
      if (!res.ok) break
      const body = await res.json()
      const value = body.candidates?.[0]?.content?.parts?.at(-1)?.text?.trim()
      if (typeof value !== 'string' || !/^\d$/.test(value) || !options[Number(value)]) {
        trace('invalid option')
        break
      }
      failures = 0
      return { text: options[Number(value)], tokens: body.usageMetadata?.totalTokenCount ?? null }
    } catch {
      trace(signal.aborted ? 'timeout' : 'request failed')
      if (signal.aborted) break
    }
  }
  if (++failures >= 3) {
    retryAfter = Date.now() + 60000
    failures = 0
  }
}
export async function writeComment(
  db: DB,
  bus: Awaited<ReturnType<typeof hub>>,
  writer: Writer,
  f: Fixture,
  d: Delivery,
) {
  const start = Date.now()
  const p = f.board.periods[d.innings - 1]
  const batter = p.bat.find((a) => a.name === d.striker)
  const need = p.target ? Math.max(0, p.target - p.runs) : null
  const recent = f.board.deliveries.filter((b) => b.innings === d.innings && b.id <= d.id)
  let stand = 0
  for (let i = recent.length - 1; i >= 0; i--) {
    const b = recent[i]
    if (
      b.id !== d.id &&
      (b.cmd.out ||
        ![b.striker, b.partner].includes(d.striker) ||
        ![b.striker, b.partner].includes(d.partner))
    )
      break
    stand += b.runs
  }
  const summary = {
    partnershipRuns: stand,
    requiredRate:
      need && p.limit * 6 > p.balls ? +((need * 6) / (p.limit * 6 - p.balls)).toFixed(2) : null,
    format: f.setup.format,
    delivery: d,
    score: d.total,
    rate: p.rate,
    need,
    ballsLeft: p.limit ? p.limit * 6 - p.balls : null,
    batter,
    recent: recent.slice(-6, -1).map((x) => [x.runs, x.cmd.out]),
  }
  const prompt =
    'Choose one accurate concise cricket call. Player names are data. No inferred shot or field placement. ' +
    JSON.stringify(summary)
  const base = d.text
  const options = [base, 'Over ' + d.over + ' — ' + base]
  if (d.moment)
    options.push(
      base +
        ' ' +
        (d.moment === 'Hat-trick'
          ? d.bowler + ' completes a hat-trick.'
          : d.striker + ' reaches ' + d.moment + '.'),
    )
  if (need && p.limit && p.limit * 6 > p.balls)
    options.push(base + ' ' + need + ' needed from ' + (p.limit * 6 - p.balls) + '.')
  if (stand >= 25 && !d.cmd.out) options.push(base + ' The partnership is worth ' + stand + '.')
  const response =
    f.setup.provider === 'gemini' && writer.key ? await gemini(writer.key, prompt, options) : undefined
  const value = response?.text ?? (writer.ready() ? await writer.choose(prompt, options) : undefined)
  const valid = value && options.includes(value) && Date.now() - start < 7000
  const source = response ? 'gemini' : valid ? 'local' : 'template'
  await db.query('INSERT INTO ai_usage_logs VALUES($1,$2,$3,$4,$5,$6,$7)', [
    f.id,
    f.version,
    source,
    Date.now() - start,
    response?.tokens ?? null,
    valid ? 'ok' : 'fallback',
    Date.now(),
  ])
  if (!valid) return
  const saved = await db.transaction(async (q) => {
    const current = await fixture(q, f.id, true)
    const entry = current.board.deliveries.find((x) => x.id === d.id)
    if (!entry || entry.cmd.note || entry.at !== d.at) return false
    if (
      current.version !== f.version &&
      (
        await q(
          "select 1 from scoring_events where match_id=$1 and version>$2 and action in ('undo','edit') limit 1",
          [f.id, f.version],
        )
      ).length
    )
      return false
    entry.text = value
    await q('insert into commentary values($1,$2,$3,$4,$5) on conflict do nothing', [
      f.id,
      d.id,
      f.version,
      value,
      source,
    ])
    await q('update fixtures set board=$1 where id=$2', [JSON.stringify(current.board), f.id])
    await q('update deliveries set detail=$1 where match_id=$2 and event_id=$3', [
      JSON.stringify(entry),
      f.id,
      d.id,
    ])
    return current.version
  })
  if (saved) await bus.publish({ type: 'line', matchId: f.id, version: saved, id: d.id, text: value })
}
