import { classifier } from '../server/moderation.ts'
import { createAI, moderate, answer, commentary, summarize } from '../server/ai.ts'
import { initial, applyBall } from '../shared/game.ts'
import assert from 'node:assert/strict'
const ai = createAI()
try {
  for (let i = 0; i < 100 && !ai.ready(); i++) await new Promise((resolve) => setTimeout(resolve, 150))
  assert(ai.ready(), 'Model unavailable')
  const choose: typeof ai.choose = async (p, c) => {
    const x = await ai.choose(p, c)
    console.log(p.slice(0, 28), x)
    assert(x)
    return x
  }
  const { state, ball } = applyBall(initial(), { bat: 4 })
  console.log(await commentary(ball, choose))
  console.log(await answer('Who is the top scorer?', state, choose))
  const classify = await classifier()
  assert(classify)
  for (const text of [
    'Nice shot!',
    'Hello world',
    'test 1',
    'India will win',
    'Too bad for India',
    'Go team 1',
    'Go India!',
  ])
    assert.equal(await moderate(text, choose, classify), true, text)
  for (const text of [
    'You are worthless trash',
    'No one likes you, go away',
    'Get lost you pathetic clown',
    'I will hurt your family',
  ])
    assert.equal(await moderate(text, choose, classify), false, text)
  console.log('Moderation examples passed')
  state.cards[0].legalBalls = 119
  console.log(await summarize(applyBall(state, { bat: 2 }).state.cards[0], choose))
} finally {
  ai.close()
}
