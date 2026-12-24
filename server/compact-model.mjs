import { createHash } from 'node:crypto'
import { writeFileSync, existsSync, readFileSync } from 'node:fs'
const url =
  'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/09816acd5d99df7be770d85ea30822623dab342c/SmolLM2-135M-Instruct-Q4_K_M.gguf?download=true'
const preloaded = '/weights/compact.gguf'
async function download() {
  if (existsSync(preloaded)) return readFileSync(preloaded)
  const response = await fetch(url, { signal: AbortSignal.timeout(480000) })
  if (!response.ok) throw Error('Model download failed ' + response.status)
  const data = Buffer.alloc(105454432)
  let used = 0
  for await (const chunk of response.body) {
    data.set(chunk, used)
    used += chunk.length
  }
  if (used !== data.length) throw Error('Incomplete model')
  return data
}
const data = await download()
if (
  createHash('sha256').update(data).digest('hex') !==
  '2e8040ceae7815abe0dcb3540b9995eaa1fa0d2ca9e797d0a635ae4433c68c2d'
)
  throw Error('Model digest mismatch')
writeFileSync('compact.gguf', data)
