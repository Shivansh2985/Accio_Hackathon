import { useState } from 'react'
import { Check, Search, ArrowLeftRight } from 'lucide-react'
import {
  banners,
  bannerLabels,
  roles,
  sortedPlayers,
  emptySetup,
  type Team,
  type PlayerRole,
  type BannerId,
  type Setup,
} from '../shared/host'
export function defaultMatch(teams: Team[]): Setup {
  const next = new Date(Math.ceil((Date.now() + 60000) / 900000) * 900000)
  const sample = emptySetup()
  const sides = ['India', 'Australia'].map((n, i) => teams.find((t) => t.name === n) ?? sample.teams[i])
  return normalizeLineup({
    ...sample,
    teams: sides,
    venue: 'Wankhede Stadium, Mumbai',
    date: next.toISOString(),
    title: 'India vs Australia',
    tournament: 'Krikbuzz Invitational',
    banner: 'stadium',
  })
}
export function normalizeLineup(s: Setup) {
  const side = (i: number) =>
    s.teams[i].players
      .map((n) => n.trim())
      .filter(Boolean)
      .slice(0, s.size)
  const batting = side(s.first),
    field = side(1 - s.first)
  const a = batting.includes(s.openers[0]) ? s.openers[0] : batting[0]
  const b =
    batting.includes(s.openers[1]) && s.openers[1] !== a ? s.openers[1] : batting.find((x) => x !== a)
  return {
    ...s,
    openers: [a || '', b || ''],
    bowler: field.includes(s.bowler)
      ? s.bowler
      : sortedPlayers(s.teams[1 - s.first], field, 'Bowler')[0] || '',
  }
}
export function BannerPicker({ value, change }: { value: BannerId; change: (id: BannerId) => void }) {
  return (
    <div>
      <h3>Match banner</h3>
      <div className="bannerChoices">
        {banners.map((n) => (
          <button type="button" key={n} aria-pressed={value === n} onClick={() => change(n)}>
            <img src={'/banners/' + n + '-small.jpg'} alt="" />
            <span>
              {bannerLabels[n]}
              {value === n && <Check size={15} />}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
export function TeamPicker({
  teams,
  value,
  set,
}: {
  teams: Team[]
  value: Team
  set: (t: Team) => void
}) {
  const [query, search] = useState('')
  const matches = teams.filter((t) =>
    [t.name, t.code, ...t.players].some((v) => v.toLowerCase().includes(query.trim().toLowerCase())),
  )
  return (
    <div className="teamPick">
      <label>
        Search by team or player
        <input
          type="search"
          value={query}
          placeholder="Name or code"
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <label>
        From library
        <select
          value={matches.some((x) => x.name === value.name) ? value.name : ''}
          onChange={(e) => {
            set(teams.find((t) => t.name === e.target.value) ?? { name: '', code: '', players: [] })
            search('')
          }}
        >
          <option value="">Custom team</option>
          {matches.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name} · {t.players.length} players
            </option>
          ))}
        </select>
      </label>
      {query && (
        <div className="quickPicks">
          {matches.slice(0, 6).map((t) => (
            <button
              key={t.name}
              onClick={() => {
                set(t)
                search('')
              }}
            >
              {t.name}
            </button>
          ))}
          {!matches.length && <small>No matching teams</small>}
        </div>
      )}
    </div>
  )
}
export function Squad({
  team,
  size,
  set,
  edit = false,
}: {
  team: Team
  size: number
  set: (v: Team) => void
  edit?: boolean
}) {
  const [role, filter] = useState('All'),
    [query, find] = useState(''),
    [swap, choose] = useState<number | null>(null)
  const names = team.players.map((n) => n.trim()).filter(Boolean)
  const rows = names
    .map((name, i) => ({ name, i, role: team.roles?.[name] }))
    .filter(
      (p) =>
        (role === 'All' || role === p.role) && p.name.toLowerCase().includes(query.trim().toLowerCase()),
    )
  const change = (i: number) => {
    if (swap === null || swap >= names.length) {
      choose(i)
      return
    }
    const players = names.slice()
    ;[players[i], players[swap]] = [players[swap], players[i]]
    set({ ...team, players })
    choose(null)
  }
  if (!names.length) return null
  return (
    <div className="squad">
      <div className="heading">
        <h3>{edit ? 'Player roles' : 'Playing side'}</h3>
        <small>
          {Math.min(size, names.length)} starters · {Math.max(0, names.length - size)} reserves
        </small>
      </div>
      <label className="playerSearch">
        <Search size={16} />
        <input
          type="search"
          value={query}
          aria-label={'Search players in ' + team.name}
          placeholder="Search players"
          onChange={(e) => find(e.target.value)}
        />
      </label>
      <div className="filters">
        {['All', ...roles].map((r) => (
          <button key={r} aria-pressed={role === r} onClick={() => filter(r)}>
            {r}
          </button>
        ))}
      </div>
      <p>
        {swap !== null
          ? 'Select a player to swap with ' + names[swap] + '. Tap again to cancel.'
          : 'Tap any two players to swap places.'}
      </p>
      <div className="rosterList">
        {!rows.length && <p>No matching players.</p>}
        {rows.map(({ i, name, role }) => (
          <div key={i} className={i < size ? 'regular' : 'reserve'}>
            <button aria-pressed={swap === i} onClick={() => change(i)}>
              <b>{i < size ? i + 1 : 'R'}</b>
              <span>
                {name}
                <small>{role || 'Unassigned'}</small>
              </span>
              <ArrowLeftRight size={14} />
            </button>
            {edit && (
              <select
                aria-label={'Role for ' + name}
                value={role ?? ''}
                onChange={(e) =>
                  set({ ...team, roles: { ...team.roles, [name]: e.target.value as PlayerRole } })
                }
              >
                <option disabled value="">
                  Role
                </option>
                {roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
export function PlayerSelect({
  team,
  names,
  priority,
  label,
  value,
  set,
}: {
  team: Team
  names: string[]
  priority: PlayerRole
  label: string
  value: string
  set: (v: string) => void
}) {
  const [query, search] = useState('')
  const list = sortedPlayers(team, names, priority).filter((x) =>
    x.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const pick = (p: string) => {
    search('')
    set(p)
  }
  return (
    <div className="playerPick">
      <label>
        {label}
        <select aria-label={label} value={value} onChange={(e) => pick(e.target.value)}>
          <option value="">Choose</option>
          {sortedPlayers(team, names, priority).map((x) => (
            <option value={x} key={x}>
              {x}
              {team.roles?.[x] ? ' · ' + team.roles[x] : ''}
            </option>
          ))}
        </select>
      </label>
      <input
        type="search"
        aria-label={'Find ' + label}
        value={query}
        placeholder={'Find ' + label.toLowerCase()}
        onChange={(e) => search(e.target.value)}
      />
      <div className="quickPicks">
        {list.slice(0, query ? 11 : 3).map((x) => (
          <button key={x} aria-pressed={value === x} onClick={() => pick(x)}>
            {x}
          </button>
        ))}
        {!list.length && <small>No eligible players found</small>}
      </div>
    </div>
  )
}
