import { readFileSync, existsSync } from 'node:fs'
import { Tokenizer } from '@huggingface/tokenizers'

export async function classifier() {
  const path = '.data/mod/'
  if (!existsSync(path + 'model.onnx')) return undefined
  const { InferenceSession, Tensor } = await import('onnxruntime-node')
  const tokenizer = new Tokenizer(JSON.parse(readFileSync(path + 'tokenizer.json', 'utf8')), {})
  const session = await InferenceSession.create(path + 'model.onnx', {
    intraOpNumThreads: 2,
    interOpNumThreads: 1,
  })
  return async (text: string) => {
    const { ids, attention_mask } = tokenizer.encode(text)
    const tensor = (n: number[]) => new Tensor('int64', BigInt64Array.from(n, BigInt), [1, n.length])
    const inputs: Record<string, ReturnType<typeof tensor>> = {
      input_ids: tensor(ids),
      attention_mask: tensor(attention_mask),
    }
    if (session.inputNames.includes('token_type_ids')) inputs.token_type_ids = tensor(ids.map(() => 0))
    const { logits } = await session.run(inputs)
    return Array.from(logits.data as Float32Array, (x) => 1 / (1 + Math.exp(-x)))
  }
}
