import { mkdirSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { generateVAPIDKeys } from 'web-push'
import { resolve } from 'node:path'
const file = resolve('.data/cloud.env')
mkdirSync('.data', { recursive: true })
const push = generateVAPIDKeys()
const entries = [
  '# Runtime only. Fill in the empty values before copying into the host secret settings.',
  'DATABASE_URL=',
  'PG_CA_BASE64=',
  'ADMIN_EMAIL=',
  'ADMIN_PASSWORD=' + randomBytes(24).toString('hex'),
  'JWT_SECRET=' + randomBytes(48).toString('hex'),
  'VAPID_SUBJECT=',
  'VAPID_PUBLIC_KEY=' + push.publicKey,
  'VAPID_PRIVATE_KEY=' + push.privateKey,
  '# Optional. Keep this unset to avoid all external commentary traffic.',
  'GEMINI_API_KEY=',
  'GEMINI_DEMO=false',
  'GEMINI_DEMO_LIMIT=10',
]
writeFileSync(file, entries.join('\n') + '\n', { mode: 0o600, flag: 'wx' })
console.log('Generated private hosting settings in ' + file + '. Do not commit or share this file.')
