import { execFileSync } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
const expected = execFileSync(process.execPath, ['server/revision.mjs'], { encoding: 'utf8' })
const base = new URL(process.argv[2])
if (base.protocol !== 'https:' && base.hostname !== '127.0.0.1')
  throw Error('Use an HTTPS deployment URL')
async function json(path) {
  return (
    await fetch(new URL(path, base), { signal: AbortSignal.timeout(6000), redirect: 'error' })
  ).json()
}
for (let i = 0; i < (base.hostname === '127.0.0.1' ? 2 : 60); i++) {
  try {
    if (
      (await json('/api/version')).revision === expected &&
      (await json('/api/health')).status === 'ok'
    ) {
      const before = await json('/api/matches/demo')
      await wait(3300)
      if ((await json('/api/matches/demo')).seq > before.seq) {
        console.log('Verified new build and live demo', expected)
        process.exit(0)
      }
    }
  } catch {
    /* The host may still be replacing its instance. */
  }
  await wait(8000)
}
throw Error('Release did not become live. Check host logs and roll back if needed.')
