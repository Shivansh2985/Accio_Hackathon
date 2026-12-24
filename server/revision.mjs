// Stable identifier for the files that determine a deployment. No Git metadata required in Docker.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
function sources(root) {
  return readdirSync(root, { recursive: true })
    .filter((f) => !f.startsWith('dist/') && !f.startsWith('node_modules/'))
    .map((f) => root + '/' + f)
    .filter((f) => statSync(f).isFile())
}
const hash = createHash('sha256')
for (const path of [
  ...sources('web'),
  ...sources('server'),
  ...sources('shared'),
  'package-lock.json',
  'package.json',
  'Dockerfile.cloud',
  'tsconfig.json',
].sort()) {
  hash.update(path + '\0').update(readFileSync(path))
}
process.stdout.write(hash.digest('hex').slice(0, 20))
