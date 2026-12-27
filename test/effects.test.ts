import { test } from 'node:test'
import assert from 'node:assert/strict'
import { constrained, DeliveryTiming, effectLevel } from '../web/network.ts'
import { applyBall, initial } from '../shared/game.ts'

test('Data Saver and slow network hints limit scenery', () => {
  assert(!constrained())
  assert(!constrained({ effectiveType: '4g', downlink: 8, rtt: 75 }))
  for (const hint of [
    { saveData: true },
    { effectiveType: 'slow-2g' },
    { effectiveType: '2g' },
    { effectiveType: '3g' },
    { downlink: 1 },
    { rtt: 410 },
  ])
    assert(constrained(hint))
})
test('adaptive celebrations respect accessibility and data limits even in full mode', () => {
  assert.equal(effectLevel(undefined, 'auto', false), 'full')
  assert.equal(effectLevel({ effectiveType: '3g' }, 'auto', false), 'light')
  assert.equal(effectLevel({ rtt: 500 }, 'full', false), 'full')
  assert.equal(effectLevel({ saveData: true }, 'full', false), 'off')
  assert.equal(effectLevel({ effectiveType: '2g' }, 'full', false), 'off')
  assert.equal(effectLevel(undefined, 'full', true), 'off')
  assert.equal(effectLevel(undefined, 'off', false), 'off')
})
test('suppress replay, slow handshakes, lag and bursts, then resume after two timely balls', () => {
  const clock = new DeliveryTiming()
  assert(!clock.accept(0, 8000))
  clock.sync(1500, 500, 8500)
  assert(!clock.accept(490, 8500))
  assert(!clock.accept(3000, 11000))
  assert(clock.accept(5500, 13500))
  assert(!clock.accept(8000, 17000))
  assert(!clock.accept(9010, 17100))
  assert(!clock.accept(11500, 19500))
  assert(clock.accept(14000, 22000))
})
test('milestones on crossing only and bowler streak survives an intervening over', () => {
  const s = initial()
  s.cards[0].batters[0].runs = 48
  const fifty = applyBall(s, { bat: 6 })
  assert.deepEqual(fifty.ball.milestones, ['Fifty'])
  assert.deepEqual(applyBall(fifty.state, { bat: 4 }).ball.milestones, [])
  s.cards[0].batters[0].runs = 99
  assert.deepEqual(applyBall(s, { bat: 1 }).ball.milestones, ['Hundred'])
  let innings = s
  for (let i = 0; i < 30; i++)
    innings = applyBall(innings, i === 4 || i === 5 ? { bat: 0, wicket: 'caught' } : { bat: 0 }).state
  assert.deepEqual(applyBall(innings, { bat: 0, wicket: 'bowled' }).ball.milestones, ['Hat-trick'])
  assert.deepEqual(applyBall(innings, { bat: 0, wicket: 'run out' }).ball.milestones, [])
})
