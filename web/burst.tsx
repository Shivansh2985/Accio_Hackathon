import { useState, type CSSProperties } from 'react'
import { Sparkles } from 'lucide-react'
import { setEffects, useConditions } from './network'
import { Modal } from './social'
import { createPortal } from 'react-dom'
const palette: Record<string, string[]> = {
  four: ['#009eff', '#1feec9', '#cffaff'],
  six: ['#a256ff', '#ff48be', '#ffc86f'],
  wicket: ['#ff2952', '#ff863d', '#ffdf93'],
  'hat-trick': ['#ff465e', '#ee48ff', '#ffd979'],
  fifty: ['#ffc21a', '#ff6839', '#fff458'],
  hundred: ['#ffcc2e', '#ff63c5', '#fdff77'],
  win: ['#64f09c', '#e4ff48', '#00cef9'],
  innings: ['#00cfdf', '#4389ff', '#78fff5'],
}
const labels: Record<string, string> = {
  four: 'Four',
  six: 'Six',
  wicket: 'Wicket',
  fifty: 'Fifty',
  hundred: 'Century',
  'hat-trick': 'Hat-trick',
  win: 'Match over',
  innings: 'Innings break',
}
export function EffectSettings() {
  const { selection, effects, reduced } = useConditions()
  const [open, show] = useState(false)
  const [preview, play] = useState<{ id: number; kind: string }>()
  const close = () => show(false)
  return (
    <>
      <button
        className="effectsControl"
        aria-label="Match effects"
        title="Match effects"
        onClick={() => show(true)}
      >
        <Sparkles size={15} />
        <span>Effects</span>
      </button>
      {open &&
        createPortal(
          <Modal label="Match effects" close={close}>
            <h2>Match effects</h2>
            <div className="effectsPanel">
              <div className="choices" role="group" aria-label="Animation preference">
                {(['auto', 'full', 'off'] as const).map((choice) => (
                  <button
                    key={choice}
                    aria-pressed={choice === selection}
                    onClick={() => setEffects(choice)}
                  >
                    {choice === 'auto' ? 'Auto' : choice === 'full' ? 'Full' : 'Off'}
                  </button>
                ))}
              </div>
              <p aria-live="polite">
                {reduced
                  ? 'Your device has reduced motion enabled.'
                  : selection === 'off'
                    ? 'Animations are off on this device.'
                    : effects === 'off'
                      ? 'Effects pause when offline, on 2G or with Data Saver.'
                      : effects === 'light'
                        ? 'Light effects for this connection. Full adds a larger colour spray.'
                        : 'Full effects for fresh deliveries. Auto adapts to your connection.'}
              </p>
              <strong>Preview</strong>
              <div className="choices">
                {['four', 'six', 'wicket'].map((kind) => (
                  <button
                    key={kind}
                    disabled={effects === 'off'}
                    onClick={() => {
                      close()
                      play({ kind, id: Date.now() })
                    }}
                  >
                    {labels[kind]}
                  </button>
                ))}
              </div>
              <small>Previews never change the score.</small>
            </div>
          </Modal>,
          document.body,
        )}
      {preview && <Burst key={preview.id} kind={preview.kind} preview />}
    </>
  )
}
// The caller keys this once per new live delivery. AI replacements cannot restart it.
export function Burst({ kind, preview = false }: { kind: string; preview?: boolean }) {
  const [done, finish] = useState(false)
  const colors = palette[kind]
  const light = document.documentElement.dataset.effects === 'light'
  if (
    !colors ||
    done ||
    document.documentElement.dataset.motion !== 'on' ||
    document.hidden ||
    (!preview && document.querySelector('dialog[open]'))
  )
    return null
  return createPortal(
    <div
      className="matchBurst"
      data-kind={kind}
      data-preview={preview || undefined}
      aria-hidden="true"
      style={{ '--c1': colors[0], '--c2': colors[1], '--c3': colors[2] } as CSSProperties}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === 'burstFade') finish(true)
      }}
    >
      <div className="burstCall">
        {preview && <small>Preview</small>}
        <strong>{labels[kind]}</strong>
      </div>
      {[0, 1].map((side) => (
        <div key={side} className={'spray spray' + side}>
          {Array.from({ length: light ? 6 : 20 }, (_, i) => (
            <i
              key={i}
              style={
                {
                  '--dx': 8 + ((i * 17) % 38) + 'vw',
                  '--dy': -(10 + ((i * 29) % 87)) + 'dvh',
                  '--turn': i * 73 + 'deg',
                  '--delay': ((i * 23) % 120) + 'ms',
                  background: colors[i % 3],
                } as CSSProperties
              }
            />
          ))}
        </div>
      ))}
    </div>,
    document.body,
  )
}
