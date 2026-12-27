import '../server/runtime-env.ts'
import { gemini } from '../server/writer.ts'
const key = process.env.GEMINI_API_KEY
if (!key) throw Error('Set GEMINI_API_KEY in the private .env first.')
const options = ['Four! 4 runs. NOR 4/0.', 'Ann scores four. NOR 4/0.']
const result = await gemini(key, 'Ann scored a four on the first ball. NOR 4/0.', options)
if (!result) throw Error('Gemini did not return a valid option. Check key, model and quota.')
console.log('Gemini validated a synthetic delivery.', result)
