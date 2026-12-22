import { useVisits } from './usage'
import { useState, useEffect, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Trophy, Radio, UserRound, LogOut, Sun, Moon, Settings, Download } from 'lucide-react'
import { useLive, read, save, type Session } from './data'
import { Banner, tabs, Stats, Scorecard, Feed } from './match'
import { Modal, Auth, Prediction, Ask, ChatRoom, Leaders, Alerts } from './social'
import { Home } from './discovery'
import './style.css'
import './platform.css'
import './upgrade.css'
const DemoInsights = lazy(() => import('./demo-insights'))
const Hosted = lazy(() => import('./hosted'))
const Admin = lazy(() => import('./admin'))
type Common = { session: Session | null; login: () => void }
function Demo({ session, login, modal, show }: Common & { modal: string; show: (s: string) => void }) {
  const { data, status, freshSeq } = useLive()
  const [tab, select] = useState(0)
  const [section, choose] = useState('Figures')
  const leaders = () => show('Leaderboard')
  useEffect(() => {
    const media = matchMedia('(min-width: 861px)')
    const reset = () => {
      if (media.matches) select((t) => (t > 2 ? 0 : t))
    }
    media.addEventListener('change', reset)
    return () => media.removeEventListener('change', reset)
  }, [])
  return (
    <main className={data && tab === 0 ? 'wrap is-live' : 'wrap'}>
      {data ? (
        <>
          <Banner
            data={data}
            status={status}
            freshSeq={freshSeq}
            onDetails={() => show('Player stats')}
          />
          <div className={'grid tab' + tab}>
            <div className="maincol">
              <section className="panel live">
                <div className="tabs">
                  {tabs.map(([label, Icon], i) => (
                    <button key={i} aria-pressed={i === tab} onClick={() => select(i)}>
                      <Icon size={18} />
                      {label}
                    </button>
                  ))}
                </div>
                {tab === 0 ? (
                  <Feed data={data} />
                ) : tab === 1 ? (
                  <>
                    <div className="switches scoreMenu">
                      {[
                        'Figures',
                        'Overs',
                        'Partnerships',
                        'Statistics',
                        'Playing XI',
                        'Match info',
                      ].map((v) => (
                        <button key={v} aria-pressed={v === section} onClick={() => choose(v)}>
                          {v}
                        </button>
                      ))}
                    </div>
                    {section === 'Figures' ? (
                      <Scorecard data={data} />
                    ) : (
                      <Suspense fallback={<p className="empty">Loading…</p>}>
                        <DemoInsights data={data} section={section} />
                      </Suspense>
                    )}
                  </>
                ) : tab === 2 ? (
                  <ChatRoom session={session} login={login} chats={data.chats} />
                ) : null}
              </section>
            </div>
            <aside>
              <Prediction
                session={session}
                login={login}
                key={session?.user.id}
                leaders={leaders}
                state={data.state}
              />
              <Ask />
            </aside>
          </div>
          {modal === 'Player stats' && (
            <Modal label={modal} close={() => show('')}>
              <div className="detail">
                <h2>Player stats</h2>
                <Stats card={data.state.cards.at(-1)!} />
              </div>
            </Modal>
          )}
          {modal === 'Leaderboard' && (
            <Modal label={modal} close={() => show('')}>
              <Leaders rows={data.leaders} />
            </Modal>
          )}
          <div className="demoControls">
            <button aria-label="Leaderboard" onClick={leaders}>
              <Trophy size={17} />
            </button>
            <Alerts publicKey={data.key} />
          </div>
        </>
      ) : (
        <div className="empty" role="status">
          {status === 'Connecting' ? (
            <>
              <div className="skeleton">
                <i />
                <i />
                <i />
              </div>
              Loading live scores…
            </>
          ) : (
            <>
              {status === 'Offline'
                ? 'Offline. Connect to load your first scorecard.'
                : 'Match unavailable. Reconnecting…'}
              <button className="link" onClick={() => location.reload()}>
                Retry now
              </button>
            </>
          )}
        </div>
      )}
    </main>
  )
}
function App() {
  const [route, go] = useState(location.hash),
    [session, set] = useState<Session | null>(() => read('session')),
    [modal, show] = useState(''),
    [dark, theme] = useState(() => read('theme') === 'dark')
  const [install, prompt] = useState<any>(null),
    [update, offer] = useState<ServiceWorker | null>(null)
  const match = route.startsWith('#/match/') ? route.slice(8) : ''
  const admin = route.startsWith('#/admin')
  const demo = match === 'demo'
  const [noMetrics, optOut] = useState(() => !!read('noMetrics'))
  useVisits(admin || noMetrics ? '' : match || 'home')
  const close = () => show(''),
    login = () => show('Sign in')
  function sign(s: Session | null) {
    set(s)
    save('session', s)
    close()
  }
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    save('theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    const expired = () => {
      sign(null)
      login()
    }
    const change = () => {
      close()
      go(location.hash)
      window.scrollTo(0, 0)
    }
    const available = (e: Event) => {
      prompt(e)
    }
    window.addEventListener('hashchange', change)
    window.addEventListener('expired', expired)
    const installed = () => prompt(null)
    window.addEventListener('appinstalled', installed)
    window.addEventListener('beforeinstallprompt', available)
    if ('serviceWorker' in navigator)
      navigator.serviceWorker
        .register('/sw.js')
        .then((r) => {
          if (r.waiting) offer(r.waiting)
          r.addEventListener('updatefound', () => {
            const worker = r.installing
            worker?.addEventListener('statechange', () => {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker)
            })
          })
        })
        .catch(() => {})
    return () => {
      window.removeEventListener('hashchange', change)
      window.removeEventListener('expired', expired)
      window.removeEventListener('appinstalled', installed)
      window.removeEventListener('beforeinstallprompt', available)
    }
  }, [])
  return (
    <>
      <header>
        <div className={'wrap bar ' + (demo ? 'demoNav' : '')}>
          <a className="brand" href="#/" title="Home">
            <img src="/mark.svg" alt="" />
            Krikbuzz<span>Live</span>
          </a>
          <nav>
            <a href="#/" className={!admin ? 'current' : ''}>
              <Radio size={18} />
              Matches
            </a>
          </nav>
          {!demo && (
            <button className="icon" aria-label="Switch theme" onClick={() => theme(!dark)}>
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
          )}
          {session && !demo && (
            <a className="icon" href="#/admin" aria-label="Scoring workspace">
              <Settings size={19} />
            </a>
          )}
          <button className="signin" onClick={session ? () => show('Account') : login}>
            <UserRound size={16} />
            <span>{session?.user.name || 'Sign in'}</span>
          </button>
        </div>
      </header>
      <Suspense
        fallback={
          <div className="empty" role="status">
            Loading…
          </div>
        }
      >
        {admin ? (
          session ? (
            <Admin session={session} route={route} />
          ) : (
            <main className="wrap platform">
              <Auth onLogin={sign} />
            </main>
          )
        ) : demo ? (
          <Demo session={session} login={login} modal={modal} show={show} />
        ) : match ? (
          <Hosted key={match} id={match} session={session} login={login} />
        ) : (
          <Home />
        )}
      </Suspense>
      {!match && (
        <div className="pwa-tools">
          {!admin && (
            <label className="check">
              <input
                type="checkbox"
                checked={noMetrics || navigator.doNotTrack === '1'}
                disabled={navigator.doNotTrack === '1'}
                onChange={(e) => {
                  save('noMetrics', e.target.checked)
                  optOut(e.target.checked)
                  if (e.target.checked) save('visitor', null)
                }}
              />{' '}
              Disable anonymous analytics
            </label>
          )}
          {install && (
            <button
              onClick={() => {
                void install.prompt().catch(() => prompt(null))
                prompt(null)
              }}
            >
              <Download size={16} />
              Install Krikbuzz
            </button>
          )}
          {update && !admin && (
            <button
              onClick={() => {
                navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
                  once: true,
                })
                update.postMessage('activate')
              }}
            >
              Update available · Reload
            </button>
          )}
        </div>
      )}
      {['Sign in', 'Account'].includes(modal) && (
        <Modal label={modal} close={close}>
          {session ? (
            <>
              <h2>{session.user.name}</h2>
              <p>{session.user.email}</p>
              <a className="workspaceLink" href="#/admin" onClick={close}>
                <Settings size={16} />
                Scoring workspace
              </a>
              <button className="primary" onClick={() => sign(null)}>
                <LogOut size={18} />
                Sign out
              </button>
            </>
          ) : (
            <Auth onLogin={sign} />
          )}
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
