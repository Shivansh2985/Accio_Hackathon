import { useEffect, useState } from 'react'

type Hints = { saveData?: boolean; effectiveType?: string; rtt?: number; downlink?: number }
function connection() {
  return (navigator as Navigator & { connection?: EventTarget & Hints }).connection
}
export function constrained(info?: Hints) {
  if (!info) return false
  return (
    !!info.saveData ||
    ['slow-2g', '2g', '3g'].includes(info.effectiveType ?? '') ||
    (info.rtt ?? 0) >= 400 ||
    (info.downlink ?? Infinity) < 1.5
  )
}
function readConditions() {
  const limited = constrained(connection()) || !navigator.onLine
  return {
    limited,
    quiet: limited || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}
export function useConditions() {
  const [conditions, set] = useState(readConditions)
  useEffect(() => {
    const refresh = () => set(readConditions())
    const info = connection(),
      motion = matchMedia('(prefers-reduced-motion: reduce)')
    info?.addEventListener('change', refresh)
    motion.addEventListener('change', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      info?.removeEventListener('change', refresh)
      motion.removeEventListener('change', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return conditions
}

// Use handshake time and relative transit delay even on browsers without network hints.
// Clocks need not agree. Suppress bursts and require two timely deliveries to recover.
export class DeliveryTiming {
  private offset = 0
  private syncedAt = 0
  private previous = 0
  private timely = 0
  ready = false
  slow = false
  sync(elapsed: number, serverTime: number, now = Date.now()) {
    this.syncedAt = serverTime
    this.ready = true
    this.offset = now - serverTime
    this.slow = elapsed > 900
  }
  accept(timestamp: number, now = Date.now()) {
    if (!this.ready || timestamp <= this.syncedAt) return false
    if (typeof window !== 'undefined')
      window.dispatchEvent(
        new CustomEvent('sync-delay', {
          detail: Math.min(60000, Math.max(0, now - timestamp - this.offset)),
        }),
      )
    const delayed =
      now - timestamp - this.offset > 700 || (this.previous !== 0 && now - this.previous < 500)
    this.previous = now
    this.timely = delayed ? 0 : this.timely + 1
    this.slow = delayed || (this.slow && this.timely < 2)
    return !this.slow
  }
}
