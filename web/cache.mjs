import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const dir = 'web/dist/'
const files = [
  '/',
  ...readdirSync(dir, { recursive: true })
    .filter(
      (x) =>
        /\.(woff2|css|js|jpg|svg|png|webmanifest)$/.test(x) &&
        x !== 'sw.js' &&
        x !== 'stadium.jpg' &&
        (!x.startsWith('banners/') || x.endsWith('-small.jpg')),
    )
    .map((x) => '/' + x),
]
writeFileSync(
  dir + 'sw.js',
  readFileSync(dir + 'sw.js', 'utf8')
    .replace('SHELL_VERSION', Date.now())
    .replace('SHELL_FILES', JSON.stringify(files)),
)
