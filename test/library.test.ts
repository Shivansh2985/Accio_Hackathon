import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { build } from '../server/app.ts'
import { squads } from '../server/squads.ts'
import { roles, formats, sortedPlayers, emptySetup, type Team, type Setup } from '../shared/host.ts'
import { command, project, setup, validate } from '../server/scoring.ts'
const match: Setup = {
  ...emptySetup(),
  title: 'Practice',
  date: new Date().toISOString(),
  tournament: 'Cup',
  venue: 'Park',
  teams: [squads[0], squads[2]],
  openers: squads[0].players.slice(0, 2),
  bowler: 'Adam Zampa',
  banner: 'seam',
}
test('10 editable squads, 150 role assignments and 6 formats pass publication checks', () => {
  assert.equal(new Set(squads.map((x) => x.name)).size, 10)
  for (const team of squads) {
    assert.equal(team.players.length, 15)
    assert.equal(new Set(team.players).size, 15)
    for (const name of team.players) assert(roles.includes(team.roles![name]))
    assert.equal(team.roles![sortedPlayers(team, team.players.slice(0, 11), 'Bowler')[0]], 'Bowler')
  }
  for (const format of formats) validate(setup.parse({ ...match, format }))
  assert(!setup.safeParse({ ...match, banner: 'unknown' }).success)
  assert(
    !setup.safeParse({ ...match, teams: [{ ...squads[0], roles: { X: 'Coach' } }, squads[2]] }).success,
  )
})
test('fielders belong to the on-field opposition and corrections update dismissal credit', () => {
  function score(out: string, fielder: string) {
    return project(match, [
      { at: 0, id: 1, cmd: { kind: 'start' } },
      { at: 1, id: 2, cmd: command.parse({ kind: 'ball', bat: 0, out, fielder }) },
    ])
  }
  for (const out of ['caught', 'run out', 'stumped']) {
    const result = score(out, 'Josh Inglis')
    assert.match(result.deliveries[0].text, /Josh Inglis/)
    assert.match(result.periods[0].bat[0].out, /Josh Inglis/)
    assert.equal(result.periods[0].bowl[0].wickets, out === 'run out' ? 0 : 1)
  }
  assert.throws(() => score('caught', 'Jasprit Bumrah'), /fielder/)
  assert.throws(() => score('run out', 'Steve Smith'), /fielder/)
  assert.throws(() => score('lbw', 'Josh Inglis'), /fielder/)
})
test('role library survives publication, draft resumption and partial squad selection', async () => {
  const admin = { email: randomUUID() + '@example.org', password: randomUUID() }
  const a = await build({
    database: process.env.TEST_DATABASE_URL || 'memory://',
    interval: 0,
    model: false,
    secret: randomUUID(),
    admin,
  })
  try {
    const token = (await a.app.inject({ method: 'POST', url: '/api/auth/login', payload: admin })).json()
      .token
    const call = async (url: string, payload?: object, status = 200) => {
      const response = await a.app.inject({
        method: payload ? 'POST' : 'GET',
        url: '/api/admin' + url,
        payload,
        headers: { authorization: 'Bearer ' + token },
      })
      assert.equal(response.statusCode, status, response.body.slice(0, 110))
      return response.json()
    }
    const teams = async (): Promise<Team[]> => (await call('')).library.teams
    assert.equal((await teams()).filter((x) => squads.some((t) => x.name === t.name)).length, 10)
    const invalid = { ...match, teams: [{ ...match.teams[0], code: 'A-1' }, squads[2]] }
    assert.match(
      (await call('/matches', { setup: invalid, publish: true }, 400)).error.message,
      /team code/,
    )
    const trial = {
      ...match,
      teams: match.teams.map((t) => ({ ...t, players: t.players.slice(0, 11) })),
    }
    const draft = await call('/matches', { setup: trial, publish: false })
    const result = await call('/matches', {
      setup: trial,
      publish: true,
      id: draft.id,
      expected: draft.version,
    })
    assert.equal(result.setup.banner, 'seam')
    assert.equal(result.setup.teams[1].roles['Adam Zampa'], 'Bowler')
    assert.equal((await teams()).find((t) => t.name === 'Australia')?.players.length, 15)
    const custom = {
      name: 'Waves',
      code: 'WAV',
      players: ['A', 'B'],
      roles: { A: 'Keeper', B: 'Bowler' },
    }
    await call('/teams', custom)
    assert.deepEqual((await teams()).find((t) => t.name === 'Waves')?.roles, custom.roles)
  } finally {
    await a.close()
  }
})
