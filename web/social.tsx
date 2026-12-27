import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  Target,
  Trophy,
  ArrowUp,
  LockKeyhole,
  Send,
  MessagesSquare,
  Mic,
  Sparkles,
  X,
  ChevronRight,
  Check,
  Bell,
  BellRing,
  Info,
} from 'lucide-react'
import { nextOver, buckets, type State, type PickRow, type Chat, type Leader } from '../shared/game'
import { api, type Session } from './data'
type Props = { session: Session | null; login: () => void }
export function Modal({
  children,
  close,
  label,
}: {
  children: ReactNode
  close: () => void
  label: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={label}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <button className="close" aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  )
}
export function Auth({ onLogin }: { onLogin: (s: Session) => void }) {
  const [signup, toggle] = useState(false),
    [error, setError] = useState(''),
    [busy, set] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    set(true)
    setError('')
    try {
      onLogin(
        await api(
          '/api/auth/' + (signup ? 'signup' : 'login'),
          Object.fromEntries(new FormData(e.currentTarget)),
        ),
      )
    } catch (e: any) {
      setError(e.message)
    } finally {
      set(false)
    }
  }
  return (
    <>
      <h2>{signup ? 'Create account' : 'Sign in'}</h2>
      <p>Join fan chat and earn points for your predictions.</p>
      <form onSubmit={submit} className="auth">
        {signup && (
          <label>
            Display name
            <input autoComplete="nickname" maxLength={36} name="name" required />
          </label>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" name="email" required />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={signup ? 'new-password' : 'current-password'}
            name="password"
            placeholder="At least 8 characters"
            required
            minLength={8}
            maxLength={128}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <button
        className="link"
        onClick={() => {
          toggle(!signup)
          setError('')
        }}
      >
        {signup ? 'Already registered? Sign in' : 'New here? Create account'}
      </button>
    </>
  )
}
export function Leaders({ rows, hosted = false }: { rows: Leader[]; hosted?: boolean }) {
  return (
    <>
      <h2>
        <Trophy size={22} />
        Leaderboard
      </h2>
      <p>
        {hosted
          ? 'Top fans by prediction points in this match.'
          : 'Top fans by prediction points across all demo matches.'}
      </p>
      {!rows.length ? (
        <p className="empty">No scores yet. Predict an over to get on the board.</p>
      ) : (
        rows.map((r) => (
          <div key={r.id} className="ranking">
            <b>#{r.rank}</b>
            <strong>{r.name}</strong>
            <span>{r.correct} correct</span>
            <b>{r.points} pts</b>
          </div>
        ))
      )}
    </>
  )
}
export function Prediction({
  session,
  login,
  state,
  leaders,
  hosted,
  children,
}: Props & {
  children?: ReactNode
  state?: State
  leaders: () => void
  hosted?: { id: string; target: ReturnType<typeof nextOver>; refresh: number; team: string }
}) {
  const target = hosted?.target ?? nextOver(state!)
  const path = hosted ? '/api/matches/' + hosted.id + '/predictions' : '/predictions'
  const [history, setHistory] = useState<{ predictions: PickRow[]; me?: Leader }>({ predictions: [] })
  const [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [info, toggle] = useState(false)
  const key = JSON.stringify(target)
  const pick =
    session &&
    history.predictions.find(
      (p) => p.loop === target.loop && p.innings === target.innings && p.over === target.over,
    )
  const scored = history.predictions.find((p) => p.points !== null)
  const c = state?.cards.at(-1)
  useEffect(() => {
    let stale = false
    if (session)
      api(path, undefined, session)
        .then((x) => {
          if (!stale) setHistory(x)
        })
        .catch((e) => fail(e.message))
    return () => {
      stale = true
    }
  }, [session, key, c?.overRuns.length, c?.ended, c && c.legalBalls % 6 === 0, hosted?.refresh, path])
  async function submit(bucket: string) {
    if (!session) return login()
    wait(true)
    fail('')
    try {
      await api(path, { ...target, bucket }, session)
      setHistory(await api(path, undefined, session))
    } catch (e: any) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel widget predict">
      <div className="heading">
        <h2>
          <Target />
          Predict the over
        </h2>
        <button className="points" onClick={leaders}>
          <Trophy size={14} />
          {session && history.me ? history.me.points : 0} pts
        </button>
      </div>
      <p>
        How many runs in <b>over {target.over}</b>?
        {hosted
          ? ' · ' + hosted.team
          : target.innings !== state!.innings
            ? ' (' + (target.innings === 1 ? 'IND' : 'AUS') + ')'
            : ''}
      </p>
      <div className="options">
        {buckets.map((b) => (
          <button
            key={b}
            disabled={!!pick || busy}
            className={pick && pick.bucket === b ? 'selected' : ''}
            onClick={() => submit(b)}
          >
            {pick && pick.bucket === b && <Check size={16} />}
            {b.replace('-', '–')}
          </button>
        ))}
      </div>
      <div className="note">
        <LockKeyhole size={14} />
        {pick ? 'Prediction locked' : busy ? 'Saving…' : 'Locks when over ' + target.over + ' starts'}
        <button aria-label="Scoring rules" onClick={() => toggle(!info)}>
          <Info size={16} />
        </button>
      </div>
      {info && (
        <p className="rules">
          Pick once per over. Earn 10 points for an exact match, 3 for a neighbouring range, and 0
          otherwise. Only completed overs score.
        </p>
      )}
      {session && scored && (
        <button className="result" onClick={leaders}>
          Over {scored.over} · {scored.bucket} runs <b>+{scored.points} pts</b>{' '}
          <ChevronRight size={14} />
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {children}
    </section>
  )
}
export function Ask({ matchId = 'demo' }: { matchId?: string }) {
  const [question, set] = useState(''),
    [asked, setAsked] = useState(''),
    [error, fail] = useState(''),
    [reply, show] = useState(''),
    [busy, wait] = useState(false),
    [listening, listen] = useState(false)
  const speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  const input = useRef<HTMLInputElement>(null)
  function dictate() {
    const recognition = new speech()
    recognition.lang = 'en-IN'
    recognition.onresult = (e: any) => {
      set(e.results[0][0].transcript)
      input.current?.focus()
    }
    recognition.onerror = () => fail('Voice input unavailable. Type your question below.')
    recognition.onend = () => listen(false)
    recognition.start()
    listen(true)
    fail('')
  }
  async function ask(q: string) {
    if (!q.trim() || busy) return
    fail('')
    wait(true)
    setAsked(q.trim())
    set('')
    show('')
    try {
      show((await api('/api/matches/' + matchId + '/ask', { question: q })).answer)
    } catch (e: any) {
      set((value) => value || q)
      setAsked('')
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel widget ask">
      <h2>
        <Sparkles />
        Ask the match <small>AI</small>
      </h2>
      <p>Ask about a player, an innings or the whole match.</p>
      <div className="prompts">
        {[
          'Who’s the top scorer?',
          'Current run rate?',
          'How many sixes?',
          'Who has the most wickets?',
        ].map((q) => (
          <button key={q} disabled={busy} onClick={() => ask(q)}>
            {q}
          </button>
        ))}
      </div>
      <div role="status">
        {asked && <p className="askedQuestion">{asked}</p>}
        {(busy || reply) && <p className="answer">{busy ? 'Checking the scorecard…' : reply}</p>}
      </div>
      <form
        className="compose"
        onSubmit={(e) => {
          e.preventDefault()
          void ask(question)
        }}
      >
        <input
          ref={input}
          placeholder={listening ? 'Listening…' : 'Ask a question…'}
          aria-label="Ask a question"
          value={question}
          maxLength={220}
          onChange={(e) => set(e.target.value)}
        />
        {speech && (
          <button
            type="button"
            className="mic"
            disabled={listening}
            onClick={dictate}
            aria-label="Voice input"
          >
            <Mic size={18} />
          </button>
        )}
        <button className="send" disabled={busy} aria-label="Ask">
          <ArrowUp size={19} />
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
export function ChatRoom({
  session,
  login,
  chats,
  matchId = 'demo',
}: Props & { chats: Chat[]; matchId?: string }) {
  const [text, set] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  async function send(e: FormEvent) {
    e.preventDefault()
    if (!session) return login()
    if (!text.trim()) return
    wait(true)
    fail('')
    try {
      await api('/api/matches/' + matchId + '/chat', { text }, session)
      set('')
    } catch (e: any) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="room">
      <h2>
        <MessagesSquare size={20} />
        Fan chat
      </h2>
      <form className="compose" onSubmit={send}>
        <input
          placeholder={session ? 'Share a reaction…' : 'Sign in to chat…'}
          aria-label="Chat message"
          value={text}
          onChange={(e) => set(e.target.value)}
          maxLength={300}
        />
        {session ? (
          <button disabled={busy} aria-label="Send message" className="send">
            <Send size={16} />
          </button>
        ) : (
          <button className="signin">Sign in</button>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {!chats.length && <p className="empty">The chat is quiet. Start the conversation!</p>}
      {chats.map((m) => (
        <div className="message" key={m.id}>
          <div className="avatar">{m.name[0].toUpperCase()}</div>
          <div>
            <b>{m.name}</b>
            <small>
              {new Date(m.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </small>
            <p>{m.text}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
export function Alerts({ publicKey }: { publicKey?: string }) {
  const [on, toggle] = useState(false),
    [open, show] = useState(false),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const supported = !!publicKey && 'PushManager' in window && 'serviceWorker' in navigator
  useEffect(() => {
    if (supported)
      navigator.serviceWorker.ready
        .then((r) => r.pushManager.getSubscription())
        .then((sub) => toggle(!!sub))
        .catch(() => {})
  }, [supported])
  async function change() {
    wait(true)
    fail('')
    try {
      const registration = await navigator.serviceWorker.ready
      if (on) {
        const sub = await registration.pushManager.getSubscription()
        if (sub) {
          await api('/notifications', { ...sub.toJSON(), remove: true })
          await sub.unsubscribe()
        }
      } else {
        const sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        })
        await api('/notifications', sub.toJSON())
      }
      toggle(!on)
      show(false)
    } catch {
      fail('Could not change notifications. Check browser permissions and try again.')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <button aria-label="Wicket alerts" className="bell" onClick={() => show(true)}>
        {on ? <BellRing size={20} /> : <Bell size={20} />}
      </button>
      {open && (
        <Modal label="Wicket alerts" close={() => show(false)}>
          <h2>Wicket alerts</h2>
          <p>
            {supported
              ? 'Get a push notification when a wicket falls, at most once every two minutes.'
              : 'Push notifications need a supported browser and a secure connection.'}
          </p>
          {supported && (
            <button className="primary" disabled={busy} onClick={change}>
              {busy ? 'Please wait…' : on ? 'Turn off alerts' : 'Enable alerts'}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </>
  )
}
