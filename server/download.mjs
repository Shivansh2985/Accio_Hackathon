import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
const mod = 'https://huggingface.co/Xenova/toxic-bert/resolve/65cbc2607cb7fad64f98d1e8a5a3d1f8577895fd/'
mkdirSync('.data/mod', { recursive: true })
const files = [
  [
    '.data/model.gguf',
    'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db',
  ],
  [
    '.data/mod/tokenizer.json',
    mod + 'tokenizer.json',
    'd241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66',
  ],
  [
    '.data/mod/model.onnx',
    mod + 'onnx/model_quantized.onnx',
    '620012c9bed13e3c58b9c959d160d955ff033a1a27528212b9da5b0aa4ac3f73',
  ],
]
for (const [dest, url, hash] of files) {
  if (existsSync(dest)) continue
  console.log('Downloading ' + dest)
  const res = await fetch(url)
  if (!res.ok) throw Error(res.statusText)
  const sum = createHash('sha256')
  const stream = Readable.fromWeb(res.body)
  stream.on('data', (chunk) => sum.update(chunk))
  await pipeline(stream, createWriteStream(dest + '.part'))
  if (sum.digest('hex') !== hash) throw Error('Model checksum mismatch')
  renameSync(dest + '.part', dest)
}
console.log('Local models ready.')
