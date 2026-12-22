import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, applyBall, nextOver, points, type Outcome } from '../shared/game.ts'
import { lines, answer, moderate, refusal } from '../server/ai.ts'
test('extras, strike, legal overs and run rate', () => {
  let s = initial()
  function bowl(o: Outcome) {
    s = applyBall(s, o).state
    return s.cards[0]
  }
  assert.equal(bowl({ bat: 0, extra: 'wd' }).legalBalls, 0)
  assert.equal(bowl({ bat: 1, extra: 'nb' }).striker, 1)
  assert.equal(bowl({ bat: 0, extra: 'b', extras: 2 }).runs, 5)
  assert.equal(bowl({ bat: 0, extra: 'lb', extras: 1 }).striker, 0)
  const wicket = bowl({ bat: 0, wicket: 'run out' })
  assert.equal(wicket.bowlers[0].wickets, 0)
  assert.equal(wicket.bowlers[0].runs, 3)
  assert.equal(wicket.batters[0].runs, 1)
  for (let i = 0; i < 3; i++) bowl({ bat: 0 })
  assert.equal(s.cards[0].overs, '1.0')
  assert.equal(s.cards[0].runRate, 6)
  assert.equal(s.cards[0].striker, 1)
  assert.equal(nextOver(s).over, 2)
  bowl({ bat: 0, extra: 'wd' })
  assert.equal(nextOver(s).over, 3)
})
test('all out, chase, loop and uninterrupted sequence', () => {
  let s = initial()
  for (let i = 0; i < 10; i++) s = applyBall(s, { bat: 0, wicket: 'bowled' }).state
  assert(s.cards[0].ended)
  s = applyBall(s, { bat: 1 }).state
  assert(s.cards[1].ended)
  const next = applyBall(s, { bat: 2 })
  assert.equal(next.ball.loop, 2)
  assert.equal(next.ball.seq, 12)
  assert.equal(next.ball.score.runs, 2)
})
test('20 overs and prediction buckets', () => {
  let s = initial()
  for (let i = 0; i < 120; i++) s = applyBall(s, { bat: 1 }).state
  assert.equal(s.cards[0].overs, '20.0')
  assert.deepEqual(nextOver(s), { loop: 1, innings: 2, over: 1 })
  assert.deepEqual(
    [5, 6, 10, 11].map((r) => points(r, '0-5')),
    [10, 3, 3, 0],
  )
  assert.equal(points(5, '6-10'), 3)
})
test('grounding and moderation', async () => {
  const s = applyBall(initial(), { bat: 6 }).state
  const off = async () => undefined
  for (const prompt of [
    'Who will win?',
    'What did the captain say?',
    'How many runs for Tom Smith?',
    'What is the weather?',
    'Who scored the most runs yesterday?',
  ])
    assert.equal(await answer(prompt, s, off), refusal)
  assert.match(await answer('Who is the top scorer?', s, off), /Rohit Sharma.*6 runs/)
  assert.equal(await moderate('You are worthless trash', off), false)
  assert.equal(await moderate('Great', async () => 'Yes'), false)
})
test('maiden excludes byes, a wide does not consume a free hit', () => {
  let s = initial()
  for (let i = 0; i < 6; i++) s = applyBall(s, { bat: 0, extra: 'b', extras: 1 }).state
  assert.equal(s.cards[0].bowlers[0].maidens, 1)
  s = applyBall(s, { bat: 0, extra: 'nb' }).state
  s = applyBall(s, { bat: 0, extra: 'wd' }).state
  assert(s.cards[0].freeHit)
  assert.equal(applyBall(s, { bat: 4 }).state.cards[0].freeHit, false)
})

test('demo commentary and scorecard credit the recorded fielder', async () => {
  for (const wicket of ['run out', 'caught'] as const) {
    const { ball, state } = applyBall(initial(), { bat: 0, wicket, fielder: 'Travis Head' })
    for (const text of lines(ball))
      for (const name of [ball.striker, ball.bowler, ball.fielder!]) assert(text.includes(name))
    assert.match(state.cards[0].batters[0].out, /Travis Head/)
    if (wicket === 'caught')
      assert.match(
        await answer('Who took the catch?', state, async () => undefined, ball),
        /Travis Head/,
      )
  }
})
