import { useState, type CSSProperties } from 'react'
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
// The caller keys this once per new live delivery. AI replacements cannot restart it.
export function Burst({ kind }: { kind: string }) {
  const [done, finish] = useState(false)
  const colors = palette[kind]
  if (!colors || done || document.documentElement.dataset.motion !== 'on' || document.hidden) return null
  return createPortal(
    <div
      className="matchBurst"
      data-kind={kind}
      aria-hidden="true"
      style={{ '--c1': colors[0], '--c2': colors[1], '--c3': colors[2] } as CSSProperties}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) finish(true)
      }}
    >
      {[0, 1].map((side) => (
        <div key={side} className={'spray spray' + side}>
          {Array.from({ length: 20 }, (_, i) => (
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
