import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Trophy, Radio, UserRound, LogOut } from 'lucide-react'
import { useLive, read, save, type Session } from './data'
import { Banner, tabs, Stats, Scorecard, Feed } from './match'
import { Modal, Auth, Prediction, Ask, ChatRoom, Leaders, Alerts } from './social'
import './style.css'

function App() {
  const { data, status } = useLive()
  const [session, set] = useState<Session | null>(() => read('session'))
  const [modal, show] = useState(''),
    [tab, select] = useState(0)
  const close = () => show('')
  const login = () => show('Sign in')
  const leaders = () => show('Leaderboard')
  function sign(s: Session | null) {
    set(s)
    save('session', s)
    close()
  }
  useEffect(() => {
    const expired = () => {
      sign(null)
      login()
    }
    const media = matchMedia('(min-width: 861px)')
    const reset = () => {
      if (media.matches) select((t) => (t > 2 ? 0 : t))
    }
    media.addEventListener('change', reset)
    window.addEventListener('expired', expired)
    return () => {
      window.removeEventListener('expired', expired)
      media.removeEventListener('change', reset)
    }
  }, [])
  const props = { session, login }
  function home() {
    select(0)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={home}>
            <img src="/mark.svg" alt="" />
            Krikbuzz<span>Live</span>
          </button>
          <nav>
            <button className="current" onClick={home}>
              <Radio size={18} />
              Match centre
            </button>
            <button onClick={leaders} aria-label="Leaderboard">
              <Trophy size={17} />
              <span>Leaderboard</span>
            </button>
          </nav>
          <Alerts publicKey={data?.key} />
          <button className="signin" onClick={session ? () => show('Account') : login}>
            <UserRound size={16} />
            <span>{session?.user.name || 'Sign in'}</span>
          </button>
        </div>
      </header>
      <main className="wrap">
        {data ? (
          <>
            <Banner data={data} status={status} />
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
                    <Stats card={data.state.cards.at(-1)!} />
                  ) : tab === 1 ? (
                    <Scorecard data={data} />
                  ) : tab === 2 ? (
                    <ChatRoom {...props} chats={data.chats} />
                  ) : null}
                </section>
                {tab === 0 && <Feed data={data} />}
              </div>
              <aside>
                <Prediction {...props} key={session?.user.id} leaders={leaders} state={data.state} />
                <Ask />
              </aside>
            </div>
          </>
        ) : (
          <div className="empty" role="status">
            {status === 'Connecting'
              ? 'Loading live scores…'
              : status === 'Offline'
                ? 'Offline. Connect to load your first scorecard.'
                : 'Match unavailable. Reconnecting…'}
            {status !== 'Connecting' && (
              <button className="link" onClick={() => location.reload()}>
                Retry now
              </button>
            )}
          </div>
        )}
      </main>
      {modal && (
        <Modal label={modal} close={close}>
          {modal === 'Leaderboard' ? (
            <Leaders rows={data?.leaders || []} />
          ) : session ? (
            <>
              <h2>{session.user.name}</h2>
              <p>{session.user.email}</p>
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
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline mode unavailable'))
