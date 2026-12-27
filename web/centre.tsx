import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { MessagesSquare, Radio, Sparkles, Table2, Target, Trophy } from 'lucide-react'
import { Modal } from './social'

const tabs = [
  ['Live', Radio],
  ['Scorecard', Table2],
  ['Fan chat', MessagesSquare],
  ['Predict', Target],
  ['Ask', Sparkles],
] as const
const sections = ['Figures', 'Overs', 'Partnerships', 'Statistics', 'Playing XI', 'Match info']

export type MatchDialogs = { modal: string; show: (name: string) => void }

type Props = MatchDialogs & {
  tab: string
  select: (name: string) => void
  banner: ReactNode
  feed: ReactNode
  figures: ReactNode
  insights: (section: string) => ReactNode
  chat: ReactNode
  prediction: ReactNode
  ask: ReactNode
  rankings: ReactNode
  details: ReactNode
  control: ReactNode
}

export function MatchCentre({
  tab,
  select,
  banner,
  feed,
  figures,
  insights,
  chat,
  prediction,
  ask,
  rankings,
  details,
  modal,
  show,
  control,
}: Props) {
  const [section, choose] = useState('Figures')
  const [desktop, setDesktop] = useState(() => matchMedia('(min-width: 861px)').matches)
  const menu = useRef<HTMLDivElement>(null)
  const index = tabs.findIndex(([name]) => name === tab)
  useEffect(() => {
    const media = matchMedia('(min-width: 861px)')
    const reset = () => {
      setDesktop(media.matches)
      if (media.matches && index > 2) select('Live')
    }
    reset()
    media.addEventListener('change', reset)
    return () => media.removeEventListener('change', reset)
  }, [index, select])
  // Keep the selected chip visible on return without scrolling the pinned score.
  useLayoutEffect(() => {
    const row = menu.current
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row || !chip) return
    const { left, right } = row.getBoundingClientRect()
    const bounds = chip.getBoundingClientRect()
    if (bounds.left < left) row.scrollLeft += bounds.left - left
    else if (bounds.right > right) row.scrollLeft += bounds.right - right
  }, [section, tab])
  return (
    <main className={tab === 'Live' ? 'wrap is-live' : 'wrap'}>
      {banner}
      <div className={'grid tab' + index}>
        <div className="maincol">
          <section className="panel live">
            <div className="tabs" role="group" aria-label="Match views">
              {tabs.map(([label, Icon]) => (
                <button key={label} aria-pressed={tab === label} onClick={() => select(label)}>
                  <Icon size={18} />
                  {label}
                </button>
              ))}
            </div>
            {tab === 'Live' ? (
              feed
            ) : tab === 'Scorecard' ? (
              <>
                <div
                  className="switches scoreMenu"
                  ref={menu}
                  role="group"
                  aria-label="Scorecard sections"
                >
                  {sections.map((v) => (
                    <button key={v} aria-pressed={v === section} onClick={() => choose(v)}>
                      {v}
                    </button>
                  ))}
                </div>
                {section === 'Figures' ? figures : insights(section)}
              </>
            ) : tab === 'Fan chat' ? (
              chat
            ) : null}
          </section>
        </div>
        <aside>
          {(desktop || tab === 'Predict') && prediction}
          {ask}
        </aside>
      </div>
      {modal === 'Player stats' && (
        <Modal label={modal} close={() => show('')}>
          <div className="detail">
            <h2>Player stats</h2>
            {details}
          </div>
        </Modal>
      )}
      {modal === 'Leaderboard' && (
        <Modal label={modal} close={() => show('')}>
          {rankings}
        </Modal>
      )}
      <div className="demoControls">
        <button aria-label="Leaderboard" onClick={() => show('Leaderboard')}>
          <Trophy size={17} />
        </button>
        {control}
      </div>
    </main>
  )
}
