import {
  BannerPicker,
  TeamPicker,
  Squad,
  PlayerSelect,
  defaultMatch,
  normalizeLineup,
} from './selection'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Play,
  Plus,
  Undo2,
  ExternalLink,
  Trash2,
} from 'lucide-react'
import {
  formats,
  dismissals,
  listing,
  situation,
  type Fixture,
  type Command,
  type Entry,
  type Setup,
  type Team,
} from '../shared/host'
import { api, read, save, forgetFixture, type Session } from './data'
import { matchLink, watch } from './discovery'
import { Dashboard } from './dashboard'
import { Modal } from './social'

type Props = { session: Session }
type Private = Fixture & {
  entries: Entry[]
  audit: { version: number; action: string; name: string; at: number; payload: unknown }[]
}
type Library = { teams: Team[]; tournaments: string[] }
const base = '/api/admin'
function Select({
  label,
  value,
  items,
  set,
  blank = 'Choose',
}: {
  label: string
  value: string
  items: string[]
  set: (s: string) => void
  blank?: string
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{blank}</option>
        {items.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  )
}
function Field({
  label,
  value,
  set,
  type = 'text',
  max = 100,
}: {
  label: string
  value: string | number
  set: (s: string) => void
  type?: string
  max?: number
}) {
  return (
    <label>
      {label}
      <input type={type} value={value} maxLength={max} onChange={(e) => set(e.target.value)} />
    </label>
  )
}
function Roster({ team, set }: { team: Team; set: (t: Team) => void }) {
  return (
    <>
      <Field label="Team name" value={team.name} set={(name) => set({ ...team, name })} max={48} />
      <Field
        label="Short code"
        max={5}
        value={team.code}
        set={(code) => set({ ...team, code: code.toUpperCase() })}
      />
      <label>
        Players · one per line
        <textarea
          rows={8}
          value={team.players.join('\n')}
          onChange={(e) => set({ ...team, players: e.target.value.split('\n') })}
        />
      </label>
    </>
  )
}
function Teams({ session, lib, reload }: Props & { lib: Library; reload: () => void }) {
  const fresh = { name: '', code: '', players: [] }
  const [team, set] = useState<Team>(fresh),
    [msg, info] = useState(''),
    [cup, edit] = useState('')
  async function store(kind: string, body: object) {
    try {
      await api(base + '/' + kind, body, session)
      reload()
      info('Saved to your library.')
      edit('')
      set(fresh)
    } catch (e: any) {
      info(e.message)
    }
  }
  return (
    <div className="dashboard">
      <section className="panel sheet form">
        <h2>Teams and players</h2>
        <TeamPicker teams={lib.teams} value={team} set={set} />
        <Roster team={team} set={set} />
        <Squad team={team} size={11} set={set} edit key={team.name} />
        <p>Saving an existing team name updates its roster for future matches.</p>
        <button
          className="primary"
          onClick={() =>
            store('teams', { ...team, players: team.players.map((x) => x.trim()).filter(Boolean) })
          }
        >
          Save team
        </button>
      </section>
      <section className="panel sheet form">
        <h2>Tournaments</h2>
        {lib.tournaments.map((v) => (
          <p key={v}>{v}</p>
        ))}
        <Field label="New tournament" value={cup} set={edit} />
        <button onClick={() => store('tournaments', { name: cup })}>Add tournament</button>
        <p role="status">{msg}</p>
      </section>
    </div>
  )
}
function Wizard({ session, existing, lib }: Props & { existing?: Fixture; lib: Library }) {
  const key = 'draft:' + session.user.id + ':' + (existing?.id || 'new')
  const pending = useRef<{ body: string; key: string } | null>(read(key + ':request'))
  const [draft, set] = useState<Setup>(() =>
    normalizeLineup(read(key) ?? existing?.setup ?? defaultMatch(lib.teams)),
  )
  const [step, show] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState('')
  const steps = ['Match', 'Squads', 'Toss & roles', 'Preview']
  function change(changes: Partial<Setup>) {
    const merged = { ...draft, ...changes }
    const d =
      changes.teams || changes.size !== undefined || changes.first !== undefined
        ? normalizeLineup(merged)
        : merged
    set(d)
    save(key, d)
    fail('')
  }
  const batting = draft.teams[draft.first],
    fielding = draft.teams[1 - draft.first]
  const xi = (t: Team) =>
    t.players
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, draft.size)
  const teams = draft.teams.map((t) => ({
    ...t,
    name: t.name.trim(),
    code: t.code.trim().toUpperCase(),
    roles: Object.fromEntries(
      Object.entries(t.roles ?? {}).filter(([key]) => t.players.some((p) => p.trim() === key)),
    ),
    players: t.players.map((x) => x.trim()).filter(Boolean),
  }))
  function replaceTeam(i: number, t: Team) {
    const sides = draft.teams.map((a, j) => (i === j ? t : a))
    const name = (v: Team[]) => v.map((x) => x.name).join(' vs ')
    change({
      teams: sides,
      title: draft.title === name(draft.teams) ? name(sides) : draft.title,
      ...(draft.teams[i].name !== t.name ? { openers: [], bowler: '' } : {}),
    })
  }
  const issues = [
    !draft.title.trim() ||
    !draft.tournament.trim() ||
    !draft.venue.trim() ||
    !Number.isFinite(Date.parse(draft.date)) ||
    draft.venue.trim().length > 100 ||
    !Number.isInteger(draft.size) ||
    !Number.isInteger(draft.overs) ||
    draft.tournament.trim().length > 100 ||
    draft.title.trim().length > 100 ||
    draft.size < 2 ||
    draft.size > 11 ||
    draft.overs < 1 ||
    draft.overs > 500
      ? 'Enter the title, tournament, venue, start time, 2–11 players and 1–500 overs.'
      : '',
    teams.some((t) => !t.name || t.name.length > 48 || !t.code)
      ? 'Enter the name and short code for both teams.'
      : teams.some((t) => !/^[A-Z0-9]{2,5}$/.test(t.code))
        ? 'Use 2–5 letters or numbers for each team code.'
        : teams[0].code === teams[1].code || teams[0].name.toLowerCase() === teams[1].name.toLowerCase()
          ? 'Choose two different teams and short codes.'
          : teams.some((t) => t.players.length < draft.size || t.players.length > 30)
            ? 'Choose ' + draft.size + ' to 30 players per side.'
            : teams.some(
                  (t) =>
                    new Set(t.players.map((n) => n.toLowerCase())).size !== t.players.length ||
                    t.players.some((n) => n.length > 48),
                )
              ? 'Use distinct player names up to 48 characters per team.'
              : '',
    !draft.bowler || !draft.openers[0] || !draft.openers[1] || draft.openers[0] === draft.openers[1]
      ? 'Select two different openers and a bowler.'
      : '',
  ]
  async function submit(publish: boolean) {
    if (busy) return
    if (publish && issues.some(Boolean)) {
      const i = issues.findIndex(Boolean)
      show(i)
      fail(issues[i])
      return
    }
    if (
      !Number.isInteger(draft.size) ||
      draft.size < 2 ||
      draft.size > 11 ||
      !Number.isInteger(draft.overs) ||
      draft.overs < 1 ||
      draft.overs > 500
    ) {
      show(0)
      fail('Enter whole numbers for players (2–11) and overs (1–500).')
      return
    }
    if (teams.some((t) => t.players.length > 30 || t.players.some((n) => n.length > 48))) {
      show(1)
      fail('Use up to 30 players per side and keep names within 48 characters.')
      return
    }
    if (!navigator.onLine) {
      fail('Offline. Your private draft stays on this device.')
      return
    }
    wait(true)
    fail('')
    try {
      const payload = {
        setup: { ...draft, teams },
        id: existing?.id,
        expected: existing?.version,
        publish,
      }
      const body = JSON.stringify(payload)
      if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() }
      save(key, draft)
      save(key + ':request', pending.current)
      const result: Fixture = await api(
        base + '/matches',
        { ...payload, key: pending.current.key },
        session,
      )
      save(key, null)
      save(key + ':request', null)
      location.hash = publish ? '#/admin/score/' + result.id : '#/admin'
    } catch (e: any) {
      fail(
        e.status
          ? e.message
          : 'No confirmation received. Retry this save without changing the form to avoid a duplicate.',
      )
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel sheet form wizard">
      <div className="heading">
        <h2>{existing ? 'Edit draft' : 'New match'}</h2>
        <button disabled={busy} onClick={() => submit(false)}>
          Save draft
        </button>
      </div>
      <div className="switches">
        {steps.map((x, i) => (
          <button
            key={x}
            aria-pressed={step === i}
            disabled={i > step && issues.slice(0, i).some(Boolean)}
            onClick={() => {
              fail('')
              show(i)
            }}
          >
            {i + 1}. {x}
          </button>
        ))}
      </div>
      {step === 0 && (
        <>
          <BannerPicker value={draft.banner ?? 'stadium'} change={(banner) => change({ banner })} />
          <div className="fields">
            <Field label="Match title" value={draft.title} set={(title) => change({ title })} />
            <label>
              Tournament
              <input
                maxLength={100}
                list="cups"
                value={draft.tournament}
                onChange={(e) => change({ tournament: e.target.value })}
              />
              <datalist id="cups">
                {lib.tournaments.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </datalist>
            </label>
            <Field label="Venue" value={draft.venue} set={(venue) => change({ venue })} />
            <Field
              type="datetime-local"
              label="Start time (local)"
              value={
                draft.date
                  ? new Date(+new Date(draft.date) - new Date(draft.date).getTimezoneOffset() * 60000)
                      .toISOString()
                      .slice(0, 16)
                  : ''
              }
              set={(d) => change({ date: d ? new Date(d).toISOString() : '' })}
            />
            <label>
              Format
              <select
                value={draft.format}
                onChange={(e) => {
                  const format = e.target.value as Setup['format']
                  change({
                    format,
                    overs: { T10: 10, T20: 20, ODI: 50, Test: 90, Custom: 8, Gully: 6 }[format],
                  })
                }}
              >
                {formats.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <Field
              type="number"
              label={draft.format === 'Test' ? 'Overs per day (reference)' : 'Overs per innings'}
              value={draft.overs}
              set={(s) => change({ overs: +s })}
            />
            <Field
              type="number"
              label="Players per side"
              value={draft.size}
              set={(s) => change({ size: +s })}
            />
            <label>
              Commentary
              <select
                value={draft.provider}
                onChange={(e) => change({ provider: e.target.value as Setup['provider'] })}
              >
                <option value="local">Local AI</option>
                <option value="gemini">Gemini · opt in</option>
                <option value="template">Templates only</option>
              </select>
            </label>
            <label>
              Language
              <select
                value={draft.language}
                onChange={(e) => change({ language: e.target.value as 'hi' | 'en' })}
              >
                <option value="en">English</option>
                <option value="hi">Hindi templates</option>
              </select>
            </label>
            {(['subs', 'superOver', 'featured'] as const).map((k, i) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  checked={draft[k]}
                  onChange={(e) => change({ [k]: e.target.checked })}
                />
                {['Allow substitutions', 'Super over on tie', 'Featured match'][i]}
              </label>
            ))}
            {draft.provider === 'gemini' && (
              <p>
                Shares scoring facts and player names with Google when the server has a key. Use only
                with permission.
              </p>
            )}
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <p>The first {draft.size} names form the playing side. Remaining names are substitutes.</p>
          <div className="fields squadGrid">
            {draft.teams.map((t, i) => (
              <div className="form" key={i}>
                <h3>Team {i + 1}</h3>
                <TeamPicker teams={lib.teams} value={t} set={(v) => replaceTeam(i, v)} />
                <details open={!t.name || !t.players.length}>
                  <summary>Edit team and names</summary>
                  <div className="form">
                    <Roster team={t} set={(v) => replaceTeam(i, v)} />
                  </div>
                </details>
                <Squad team={t} size={draft.size} set={(v) => replaceTeam(i, v)} key={t.name} />
              </div>
            ))}
          </div>
        </>
      )}
      {step === 2 && (
        <div className="fields">
          {(['toss', 'first'] as const).map((k, i) => (
            <label key={k}>
              {i ? 'Batting first' : 'Toss winner'}
              <select
                value={draft[k]}
                onChange={(e) =>
                  change(
                    k === 'first'
                      ? { first: +e.target.value, openers: [], bowler: '' }
                      : { toss: +e.target.value },
                  )
                }
              >
                {teams.map((t, j) => (
                  <option key={j} value={j}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {[0, 1].map((i) => (
            <PlayerSelect
              team={batting}
              priority="Batter"
              key={i}
              label={i ? 'Non-striker' : 'Striker'}
              names={xi(batting)}
              value={draft.openers[i] || ''}
              set={(v) => {
                const openers = [draft.openers[0] || '', draft.openers[1] || '']
                if (openers[1 - i] === v) openers[1 - i] = openers[i]
                openers[i] = v
                change({ openers })
              }}
            />
          ))}
          <PlayerSelect
            team={fielding}
            priority="Bowler"
            label="Opening bowler"
            names={xi(fielding)}
            value={draft.bowler}
            set={(bowler) => change({ bowler })}
          />
        </div>
      )}
      {step === 3 && (
        <>
          <div
            className="bannerPreview"
            style={{
              backgroundImage:
                'linear-gradient(90deg,#071833ee,#07183355),url(/banners/' +
                (draft.banner ?? 'stadium') +
                '-small.jpg)',
            }}
          >
            <h2>{draft.title}</h2>
          </div>
          <p>
            {draft.tournament} · {draft.format} · {draft.venue} · {new Date(draft.date).toLocaleString()}
          </p>
          <p>
            {teams[draft.toss].name} won the toss. {batting.name} bat first.{' '}
            {draft.openers.join(' and ')} face {draft.bowler}.
          </p>
          {teams.map((t) => (
            <div key={t.code}>
              <b>{t.name}</b>
              <p>{xi(t).join(' · ')}</p>
            </div>
          ))}
          <p>Publish to the schedule now. Start scoring manually when play begins.</p>
        </>
      )}
      {busy && <p role="status">Saving match and playing sides…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        {step > 0 && (
          <button onClick={() => show(step - 1)}>
            <ArrowLeft size={15} />
            Back
          </button>
        )}
        {step < 3 ? (
          <button
            className="primary"
            onClick={() => (issues[step] ? fail(issues[step]) : show(step + 1))}
          >
            Continue <ArrowRight size={16} />
          </button>
        ) : (
          <button
            className="primary"
            disabled={busy || issues.some(Boolean)}
            onClick={() => submit(true)}
          >
            {busy ? 'Saving…' : 'Publish match'}
          </button>
        )}
      </div>
    </section>
  )
}

function Extras({
  initial,
  fielding,
  fielders,
  send,
  edit,
}: {
  fielding: Team
  fielders: string[]
  initial: Command
  send: (cmd: Command) => void
  edit: boolean
}) {
  const [c, set] = useState(initial)
  const patch = (p: Partial<Command>) => set({ ...c, ...p })
  return (
    <div className="form">
      <h2>{edit ? 'Correct delivery' : 'Advanced scoring'}</h2>
      <Select
        label="Extra"
        value={c.extra || ''}
        items={['wd', 'nb', 'b', 'lb']}
        blank="None"
        set={(s) => patch({ extra: (s as Command['extra']) || undefined, extras: s ? 1 : 0 })}
      />
      <p>wd = wide · nb = no-ball · b = bye · lb = leg bye</p>
      <div className="fields">
        <Field type="number" label="Bat runs" value={c.bat ?? 0} set={(s) => patch({ bat: +s })} />
        <Field
          type="number"
          label="Extras incl. penalty"
          value={c.extras ?? 0}
          set={(s) => patch({ extras: +s })}
        />
        <Field
          type="number"
          label="Overthrows"
          value={c.overthrows ?? 0}
          set={(s) => patch({ overthrows: +s })}
        />
        <Field
          type="number"
          label="Completed runs for strike (optional)"
          value={c.ends ?? ''}
          set={(s) => patch({ ends: s === '' ? undefined : +s })}
        />
      </div>
      <Select
        label="Dismissal"
        items={[...dismissals]}
        blank="Not out"
        value={c.out || ''}
        set={(s) =>
          patch({ out: (s as Command['out']) || undefined, nonStriker: false, fielder: undefined })
        }
      />
      {c.out && ['caught', 'run out', 'stumped'].includes(c.out) && (
        <PlayerSelect
          label="Fielder"
          value={c.fielder ?? ''}
          team={fielding}
          priority="Keeper"
          names={fielders}
          set={(v) => patch({ fielder: v || undefined })}
        />
      )}
      {c.out === 'run out' && (
        <label className="check">
          <input
            type="checkbox"
            checked={!!c.nonStriker}
            onChange={(e) => patch({ nonStriker: e.target.checked })}
          />
          Non-striker dismissed
        </label>
      )}
      <Field
        label="Commentary (optional)"
        max={300}
        value={c.note || ''}
        set={(note) => patch({ note })}
      />
      <button className="primary" onClick={() => send(c)}>
        {edit ? 'Apply correction' : 'Record delivery'}
      </button>
    </div>
  )
}

function Console({ session, id }: Props & { id: string }) {
  const [f, set] = useState<Private>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [note, comment] = useState('')
  const [modal, open] = useState<{ entry?: Entry; cmd: Command } | null>(null),
    [undo, count] = useState(1)
  const lock = useRef(false)
  const [email, address] = useState(''),
    [role, grant] = useState('scorer')
  const [amount, value] = useState(1),
    [selection, pick] = useState<Command>({ kind: 'select' }),
    [sub, assign] = useState<Command>({ kind: 'substitute' })
  const [online, link] = useState(false)
  async function reload() {
    try {
      const next: Private = await api(base + '/matches/' + id, undefined, session)
      set((old) => (old && old.version > next.version ? old : next))
    } catch (e: any) {
      fail(e.message)
    }
  }
  useEffect(() => {
    void reload()
    return watch(
      id,
      (msg) => {
        if (msg.type === 'removed') {
          forgetFixture(id)
          location.hash = '#/admin'
          return
        }
        if (msg.type === 'ready' || msg.type === 'revision' || msg.type === 'line') void reload()
      },
      link,
    )
  }, [id])
  async function submit(cmd: Command | undefined, action = 'record', target?: number) {
    if (!f || lock.current) return
    if (!online || !navigator.onLine) {
      fail('Reconnect and verify the score before publishing.')
      return
    }
    lock.current = true
    wait(true)
    fail('')
    try {
      const next = await api(
        base + '/matches/' + id + '/events',
        { action, cmd, expected: f.version, key: crypto.randomUUID(), target },
        session,
      )
      set((old) => (old && old.version > next.version ? old : next))
      open(null)
      pick({ kind: 'select' })
      assign({ kind: 'substitute' })
      comment('')
      count(1)
    } catch (e: any) {
      fail(e.message)
      await reload()
    } finally {
      lock.current = false
      wait(false)
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !f ||
        modal ||
        document.querySelector('[role=dialog],dialog[open]') ||
        !online ||
        busy ||
        f.board.status !== 'live' ||
        !f.board.periods.at(-1)?.striker ||
        !f.board.periods.at(-1)?.partner ||
        !f.board.periods.at(-1)?.bowler ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        return
      if (/^[0-6]$/.test(e.key)) void submit({ kind: 'ball', bat: +e.key, note })
      if (e.key === 'w') open({ cmd: { kind: 'ball', out: 'bowled', note } })
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (!f) return <p role="status">{error || 'Loading console…'}</p>
  const b = f.board,
    p = b.periods.at(-1),
    c = f.setup
  const active = b.status === 'live'
  const field = p ? b.squads[1 - p.team] : []
  const batters = p
    ? b.squads[p.team].filter(
        (x) => !p.bat.some((v) => v.name === x && v.out && v.out !== 'retired hurt'),
      )
    : []
  const editBall = b.deliveries.find((d) => d.id === modal?.entry?.id)
  const fieldSide = 1 - (editBall ? b.periods[editBall.innings - 1].team : (p?.team ?? 0))
  const editField = c.teams[fieldSide]
  const historicalField = editField.players.slice(0, c.size)
  for (const e of f.entries) {
    if (!editBall || e.id >= editBall.id) break
    const i = historicalField.indexOf(e.cmd.who ?? '')
    if (e.cmd.kind === 'substitute' && i >= 0 && editField.players.includes(e.cmd.replacement!))
      historicalField[i] = e.cmd.replacement!
  }
  const ask = p && active && (!p.striker || !p.partner || !p.bowler)
  const ready = online && !busy
  const ctrl = (label: string, kind: Command['kind'], extra: Partial<Command> = {}, confirm = false) =>
    f.role === 'scorer' && ['abandon', 'draw', 'declare', 'forfeit', 'target'].includes(kind) ? null : (
      <button
        disabled={!ready}
        onClick={() => {
          if (!confirm || window.confirm(label + '?')) void submit({ kind, ...extra })
        }}
      >
        {label}
      </button>
    )
  return (
    <div className="console">
      <section className="panel sheet">
        <div className="heading">
          <h2>{c.title}</h2>
          <a href={matchLink(id)}>
            View <ExternalLink size={14} />
          </a>
        </div>
        <p>
          {busy
            ? 'Publishing…'
            : online
              ? 'Synced · revision ' + f.version
              : 'Offline · scoring disabled'}
        </p>
        {p && (
          <>
            <h1>
              {c.teams[p.team].code} {p.runs}/{p.lost} <small>({p.overs})</small>
            </h1>
            <p>
              {situation(b, c)} {p.free && ' · Free hit'}
            </p>
            <div className="lineup">
              {[p.striker, p.partner].map((x, i) => {
                const a = p.bat.find((v) => v.name === x)
                return (
                  <span key={i}>
                    {i ? '' : '★ '}
                    {x || 'Select batter'}{' '}
                    <b>
                      {a?.runs ?? 0} ({a?.balls ?? 0})
                    </b>
                  </span>
                )
              })}
              <span>
                Bowler <b>{p.bowler || 'Choose next'}</b>
              </span>
            </div>
          </>
        )}
        {b.deliveries.length > 0 && (
          <div className="scorerLine" aria-live="polite">
            <strong>Latest commentary</strong>
            <p>{b.deliveries.at(-1)!.text}</p>
          </div>
        )}
        <a className="fanLink" href={matchLink(id)}>
          Open fan view · Predict, Ask &amp; Fan chat <ExternalLink size={14} />
        </a>
        {error && !modal && <p role="alert">{error}</p>}
        {b.status === 'upcoming' && ctrl('Start match', 'start')}
        {b.status === 'paused' && ctrl('Resume play', 'resume')}
        {b.tied && c.superOver && ctrl('Start super over', 'super')}
        {active && p && (
          <details open={!!ask} key={String(ask)}>
            <summary>{ask ? 'Choose players to continue' : 'Change players'}</summary>
            <div className="form">
              {(['striker', 'partner', 'bowler'] as const)
                .filter((k) => !ask || !p[k])
                .map((k) => (
                  <PlayerSelect
                    team={c.teams[k === 'bowler' ? 1 - p.team : p.team]}
                    priority={k === 'bowler' ? 'Bowler' : 'Batter'}
                    key={k}
                    label={k}
                    names={
                      k === 'bowler'
                        ? field.filter(
                            (x) =>
                              x !== p.prev &&
                              (!p.limit ||
                                p.limit < 5 ||
                                p.super ||
                                (p.bowl.find((o) => o.name === x)?.balls ?? 0) <
                                  6 * Math.ceil(p.limit / Math.min(5, c.size))),
                          )
                        : batters.filter((x) => !ask || (x !== p.striker && x !== p.partner))
                    }
                    value={selection[k] ?? p[k]}
                    set={(v) => pick({ ...selection, [k]: v })}
                  />
                ))}
              <button
                className="primary"
                onClick={() =>
                  submit({ striker: p.striker, partner: p.partner, bowler: p.bowler, ...selection })
                }
              >
                Confirm players
              </button>
            </div>
          </details>
        )}
      </section>
      <section className={'panel keypad' + (ask ? ' picking' : '')}>
        {active && (
          <>
            <input
              placeholder="Optional commentary"
              aria-label="Optional commentary"
              maxLength={300}
              value={note}
              onChange={(e) => comment(e.target.value)}
            />
            <div className="keys">
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  className={'number runs' + n}
                  key={n}
                  disabled={!ready || !!ask}
                  onClick={() => submit({ kind: 'ball', bat: n, note })}
                >
                  {n}
                </button>
              ))}
              <button
                className="number out"
                disabled={!ready || !!ask}
                onClick={() => open({ cmd: { kind: 'ball', bat: 0, out: 'bowled', note } })}
              >
                Wicket
              </button>
            </div>
            <div className="keys">
              {(['wd', 'nb', 'b', 'lb'] as const).map((x, i) => (
                <button
                  className="number"
                  key={x}
                  disabled={!ready || !!ask}
                  onClick={() => submit({ kind: 'ball', extra: x, extras: 1, note })}
                >
                  {['Wide', 'No ball', 'Bye', 'Leg bye'][i]}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="actions">
          {active && (
            <button disabled={!ready || !!ask} onClick={() => open({ cmd: { kind: 'ball', note } })}>
              Advanced
            </button>
          )}
          <button disabled={!ready || !f.entries.length} onClick={() => submit(undefined, 'undo', 1)}>
            <Undo2 size={16} />
            Undo
          </button>
          {f.entries.at(-1)?.cmd.kind === 'ball' && (
            <button onClick={() => open({ cmd: f.entries.at(-1)!.cmd, entry: f.entries.at(-1) })}>
              Edit last
            </button>
          )}
        </div>
      </section>
      {active && p && (
        <details className="panel sheet">
          <summary>Match controls</summary>
          <div className="form">
            <Field
              type="number"
              label="Revised target / penalty amount"
              value={amount}
              set={(s) => value(+s)}
            />
            <div className="actions">
              {ctrl('Penalty runs', 'penalty', { amount })}
              {ctrl('Set DLS target', 'target', { amount }, true)}
              {ctrl('Rain delay', 'pause', { note: 'Rain delay' })}
              {ctrl('Suspend', 'pause')}
              {ctrl('Abandon', 'abandon', {}, true)}
              {c.format === 'Test' && (
                <>
                  {ctrl('Declare', 'declare', {}, true)}
                  {ctrl('Forfeit', 'forfeit', {}, true)}
                  {ctrl('Draw', 'draw', {}, true)}
                </>
              )}
            </div>
            {c.subs && (
              <>
                <Select
                  label="Replace player"
                  value={sub.who || ''}
                  items={b.squads.flat()}
                  set={(v) => assign({ ...sub, who: v })}
                />
                <Select
                  label="Substitute"
                  value={sub.replacement || ''}
                  items={c.teams.flatMap((t) => t.players.slice(c.size))}
                  set={(v) => assign({ ...sub, replacement: v })}
                />
                <button onClick={() => submit(sub)}>Substitute</button>
              </>
            )}
          </div>
        </details>
      )}
      <details className="panel sheet">
        <summary>Corrections · {f.entries.length} events</summary>
        <div className="actions">
          <Field label="Undo events" type="number" value={undo} set={(s) => count(+s)} />
          <button
            onClick={() => {
              if (confirm('Remove last ' + undo + ' events from this score?'))
                void submit(undefined, 'undo', undo)
            }}
          >
            Confirm rollback
          </button>
        </div>
        {f.entries
          .slice()
          .reverse()
          .map((e) => (
            <div key={e.id} className="eventRow">
              <span>
                #{e.id} {e.cmd.kind}{' '}
                {b.deliveries.find((d) => d.id === e.id)?.text || e.cmd.bowler || e.cmd.note}
              </span>
              {e.cmd.kind === 'ball' && (
                <button onClick={() => open({ entry: e, cmd: e.cmd })}>Edit</button>
              )}
              {e.cmd.kind === 'select' && (
                <button onClick={() => open({ entry: e, cmd: e.cmd })}>Edit players</button>
              )}
            </div>
          ))}
      </details>
      <details className="panel sheet">
        <summary>Audit log</summary>
        {f.audit.map((a) => (
          <details key={a.version}>
            <summary>
              #{a.version} {a.action} · {a.name} · {new Date(a.at).toLocaleString()}
            </summary>
            <pre>{JSON.stringify(a.payload, null, 2)}</pre>
          </details>
        ))}
      </details>
      {f.role !== 'scorer' && (
        <details className="panel sheet">
          <summary>Match permissions</summary>
          <div className="form">
            <Field label="Registered account email" value={email} set={address} />
            <Select label="Access" value={role} set={grant} items={['scorer', 'manager', 'viewer']} />
            <button
              onClick={async () => {
                try {
                  await api(base + '/matches/' + id + '/members', { email, role }, session)
                  address('')
                  fail('Access updated.')
                } catch (e: any) {
                  fail(e.message)
                }
              }}
            >
              Update access
            </button>
          </div>
        </details>
      )}
      {modal && (
        <Modal label="Scoring details" close={() => open(null)}>
          {modal.cmd.kind === 'select' ? (
            <div className="form">
              <h2>Correct players</h2>
              {(['striker', 'partner', 'bowler'] as const).map((k) => (
                <Select
                  key={k}
                  label={k}
                  value={modal.cmd[k] || ''}
                  items={b.squads.flat()}
                  set={(v) => open({ ...modal, cmd: { ...modal.cmd, [k]: v } })}
                />
              ))}
              <button onClick={() => submit(modal.cmd, 'edit', modal.entry?.id)}>
                Apply correction
              </button>
            </div>
          ) : (
            <Extras
              fielding={editField}
              fielders={editBall ? historicalField : field}
              initial={modal.cmd}
              edit={!!modal.entry}
              send={(cmd) => submit(cmd, modal.entry ? 'edit' : 'record', modal.entry?.id)}
            />
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </div>
  )
}
export default function Admin({ session, route }: Props & { route: string }) {
  const [, , area = '', id] = route.split('/')
  const [data, set] = useState<{
      matches: Fixture[]
      library: Library
      health: { online: number; ai: string; gemini: boolean }
    }>(),
    [error, fail] = useState('')
  const [status, filter] = useState('All')
  const [target, selectTarget] = useState<Fixture | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [notice, announce] = useState('')
  const requests = useRef(0)
  async function remove() {
    if (!target || deleting) return
    setDeleting(true)
    fail('')
    try {
      await api(
        base + '/matches/' + target.id + '?expected=' + target.version,
        undefined,
        session,
        'DELETE',
      )
      requests.current++
      forgetFixture(target.id)
      const draftKey = 'draft:' + session.user.id + ':' + target.id
      save(draftKey, null)
      save(draftKey + ':request', null)
      set((old) => old && { ...old, matches: old.matches.filter((m) => m.id !== target.id) })
      announce('Deleted ' + (target.setup.title || 'untitled draft') + '.')
    } catch (e: any) {
      fail(e.message)
      void reload()
    } finally {
      selectTarget(null)
      setDeleting(false)
    }
  }
  const superuser = session.user.role === 'admin'
  const reload = async () => {
    const request = ++requests.current
    try {
      const result = await api(base, undefined, session)
      if (request === requests.current) set(result)
    } catch (e: any) {
      if (request === requests.current) fail(e.message)
    }
  }
  useEffect(() => {
    fail('')
    announce('')
    selectTarget(null)
    void reload()
  }, [route])
  if (!data)
    return (
      <main className="wrap platform">
        <p role="status">{error || 'Opening workspace…'}</p>
      </main>
    )
  const edit = data.matches.find((x) => x.id === id)
  const menu = superuser ? ['', 'teams', 'analytics'] : ['']
  return (
    <main className="wrap platform">
      <div className="heading">
        <h1>Scoring workspace</h1>
        {superuser && (
          <a href="#/admin/new" className="primary">
            <Plus size={16} /> New match
          </a>
        )}
      </div>
      <div className="workspaceNav">
        {menu.map((x, i) => (
          <a key={x} className={area === x ? 'current' : ''} href={'#/admin/' + x}>
            {['Matches', 'Teams & tournaments', 'Analytics'][i]}
          </a>
        ))}
      </div>
      {area === 'score' ? (
        <Console key={id} session={session} id={id} />
      ) : area === 'new' && superuser ? (
        <Wizard key={id || 'create'} session={session} existing={edit} lib={data.library} />
      ) : area === 'teams' && superuser ? (
        <Teams session={session} lib={data.library} reload={reload} />
      ) : area === 'analytics' && superuser ? (
        <Dashboard session={session} matches={data.matches} />
      ) : (
        <>
          {superuser && (
            <p>
              Database online · {data.health.online} sockets · Local AI {data.health.ai} · Gemini{' '}
              {data.health.gemini ? 'configured' : 'key missing'}
            </p>
          )}
          <div className="switches">
            {['All', 'Draft', 'Upcoming', 'Live', 'Paused', 'Completed'].map((v) => (
              <button key={v} aria-pressed={status === v} onClick={() => filter(v)}>
                {v}
              </button>
            ))}
          </div>
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
          {target && superuser && (
            <Modal
              label="Delete match"
              close={() => {
                if (!deleting) selectTarget(null)
              }}
            >
              <div className="deleteMatch">
                <h2>Delete this match?</h2>
                <strong>{target.setup.title || 'Untitled draft'}</strong>
                <p>
                  {target.setup.venue} · {target.setup.format} · {target.id.slice(0, 8)}
                </p>
                <p>
                  This removes the match from the workspace and public schedule. Fans lose access to its
                  scores, chat and predictions. The audit history stays in the database.
                </p>
                <div className="actions">
                  <button disabled={deleting} onClick={() => selectTarget(null)}>
                    Cancel
                  </button>
                  <button className="deleteConfirm" disabled={deleting} onClick={remove}>
                    {deleting ? 'Deleting…' : 'Delete match'}
                  </button>
                </div>
              </div>
            </Modal>
          )}
          <div className="fixtures">
            {data.matches
              .filter(
                (f) => status === 'All' || status.toLowerCase() === (f.draft ? 'draft' : f.board.status),
              )
              .map((f) => (
                <article className="panel fixture manageMatch" key={f.id}>
                  <a href={'#/admin/' + (f.draft ? 'new/' : 'score/') + f.id}>
                    <div className="heading">
                      <span className={'state ' + (f.draft ? 'draft' : f.board.status)}>
                        {f.draft ? 'Draft' : f.board.status}
                      </span>
                      <Play size={17} />
                    </div>
                    <h2>{f.setup.title || 'Untitled draft'}</h2>
                    <p>
                      {f.setup.tournament} · {f.setup.format}
                    </p>
                    {!f.draft && <b>{listing(f).line}</b>}
                  </a>
                  <footer>
                    <small>
                      Updated {new Date(f.updated).toLocaleString()} · {f.id.slice(0, 8)}
                    </small>
                    {superuser && (
                      <button
                        className="removeMatch"
                        aria-label={'Delete ' + (f.setup.title || 'untitled draft')}
                        onClick={() => selectTarget(f)}
                      >
                        <Trash2 size={15} /> Delete
                      </button>
                    )}
                  </footer>
                </article>
              ))}
          </div>
          {!data.matches.length && (
            <p className="empty">
              {superuser
                ? 'Create a match to start scoring.'
                : 'No assigned matches. Ask the match owner for scoring access.'}
            </p>
          )}
        </>
      )}
    </main>
  )
}
