import type { Ball } from '../shared/game.ts'
import type { Delivery, Fixture } from '../shared/host.ts'
import { lines } from './ai.ts'

// Never manufacture a line, shot direction, speed, catch location or player intent.
export function demoOptions(b: Ball) {
  const name = b.striker
  const left = 6 - b.ballInOver
  const score = (b.innings === 1 ? 'India' : 'Australia') + ' ' + b.score.runs + '/' + b.score.wickets
  const stats = b.figures
  const batting =
    name + ' is on ' + stats.runs + ' from ' + stats.balls + (stats.balls === 1 ? ' ball.' : ' balls.')
  const detail = b.inningsEnd
    ? 'End of the innings.'
    : b.extra === 'wd'
      ? 'The wide costs ' + b.bowler + ' an extra. The legal ball count stays unchanged.'
      : b.extra === 'nb'
        ? (b.bat ? b.bat + ' off the bat, plus the extra. ' : 'One extra. ') +
          'The next delivery is a free hit.'
        : b.extra
          ? 'The runs go to extras. ' + batting
          : b.wicket === 'run out'
            ? 'The run-out ends ' + name + '’s innings on ' + stats.runs + '. No wicket for the bowler.'
            : b.wicket
              ? name +
                ' departs for ' +
                stats.runs +
                ' off ' +
                stats.balls +
                '. ' +
                b.bowler +
                ' has ' +
                stats.wickets +
                ' for ' +
                stats.conceded +
                '.'
              : b.bat === 6 || b.bat === 4
                ? (b.bat === 6 ? 'Six' : 'Four') +
                  ' number ' +
                  (b.bat === 6 ? stats.sixes : stats.fours) +
                  ' for ' +
                  name +
                  ', now on ' +
                  stats.runs +
                  ' off ' +
                  stats.balls +
                  '.'
                : !b.bat
                  ? b.bowler + ' uses up another ball. ' + batting
                  : batting
  const over =
    stats.overRuns +
    (stats.overRuns === 1 ? ' run' : ' runs') +
    ' from the over' +
    (b.overEnd ? '.' : ' so far.')
  const context = b.inningsEnd
    ? 'End of the innings.'
    : stats.needed !== null
      ? 'Australia need ' + stats.needed + ' from ' + (120 - b.score.legalBalls) + ' balls.'
      : b.overEnd
        ? 'End of over ' + b.over + '. ' + over
        : b.legal
          ? over + ' ' + left + ' legal ' + (left === 1 ? 'ball' : 'balls') + ' left.'
          : over + ' The delivery will be bowled again.'
  const headline = b.commentary || lines(b)[0]
  const mark = b.milestones?.includes('Hat-trick')
    ? b.bowler + ' completes a hat-trick.'
    : b.milestones?.length
      ? name + ' reaches ' + (b.milestones.includes('Hundred') ? '100' : '50') + '.'
      : ''
  return [
    headline + '\n' + (mark || detail) + ' ' + score + '.',
    headline + '\n' + (mark || context) + ' ' + score + '.',
  ]
}
export function hostedOptions(f: Fixture, d: Delivery) {
  const p = f.board.periods[d.innings - 1]
  const a = p.bat.find((x) => x.name === d.striker)
  const o = p.bowl.find((x) => x.name === d.bowler)
  const over = f.board.deliveries.filter(
    (x) => x.innings === d.innings && x.over === d.over && x.id <= d.id,
  )
  const sum = over.reduce((n, x) => n + x.runs, 0)
  const legal = over.filter((x) => x.legal).length
  const contexts: string[] = []
  if (d.moment)
    contexts.push(
      d.moment === 'Hat-trick'
        ? d.bowler + ' completes a hat-trick.'
        : d.striker + ' reaches ' + d.moment + '.',
    )
  if (d.cmd.out === 'run out')
    contexts.push(
      (d.cmd.nonStriker ? d.partner : d.striker) +
        ' is dismissed. No wicket credited to ' +
        d.bowler +
        '.',
    )
  else if (d.cmd.out && o && ['caught', 'lbw', 'bowled', 'stumped', 'hit wicket'].includes(d.cmd.out))
    contexts.push(
      d.bowler +
        ' now has ' +
        o.wickets +
        ' for ' +
        o.runs +
        ' from ' +
        Math.floor(o.balls / 6) +
        '.' +
        (o.balls % 6) +
        ' overs.',
    )
  else if (!d.cmd.out && d.cmd.extra)
    contexts.push(
      d.legal
        ? 'These extras count for the team. The delivery counts in the over.'
        : 'The legal ball count stays at ' + p.overs + ' overs.',
    )
  else if (!d.cmd.out && a)
    contexts.push(
      d.striker + ' is on ' + a.runs + ' from ' + a.balls + (a.balls === 1 ? ' ball.' : ' balls.'),
    )
  if (!p.closed && p.target > p.runs)
    contexts.push(
      f.setup.teams[p.team].name +
        ' need ' +
        (p.target - p.runs) +
        (p.limit
          ? ' from ' + (p.limit * 6 - p.balls) + (p.limit * 6 - p.balls === 1 ? ' ball.' : ' balls.')
          : ' runs to win.'),
    )
  if (!['retired hurt', 'retired out', 'timed out'].includes(d.cmd.out ?? ''))
    contexts.push(
      (legal === 6 ? 'End of over ' + d.over + '. ' : 'Over ' + d.over + ' so far · ') +
        sum +
        (sum === 1 ? ' run' : ' runs') +
        ' from ' +
        legal +
        (legal === 1 ? ' legal ball.' : ' legal balls.'),
    )
  if (p.closed)
    contexts.push(
      'End of the innings. ' + f.setup.teams[p.team].name + ' finish on ' + d.total + '/' + d.lost + '.',
    )
  if (!contexts.length) contexts.push('The score stands at ' + d.total + '/' + d.lost + '.')
  return contexts.map((x) => d.text + '\n' + x)
}

// Bounded jobs keep fan-out independent of provider latency. Obsolete work is safe to discard.
export class CommentaryQueue {
  private active = new Set<Promise<void>>()
  private jobs: Array<() => Promise<void>> = []
  private closing = false
  constructor(
    private concurrency = 3,
    private limit = 24,
  ) {}
  enqueue(job: () => Promise<void>) {
    if (this.closing || this.jobs.length >= this.limit) return false
    this.jobs.push(job)
    this.run()
    return true
  }
  private run() {
    while (this.active.size < this.concurrency && this.jobs.length) {
      const job = this.jobs.shift()!
      const task = Promise.resolve()
        .then(job)
        .catch(() => console.warn('Short commentary retained'))
        .finally(() => {
          this.active.delete(task)
          this.run()
        })
      this.active.add(task)
    }
  }
  async close() {
    this.closing = true
    this.jobs = []
    await Promise.all(this.active)
  }
}
