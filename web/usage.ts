import { useEffect } from 'react'
import { api, read, save } from './data'
export function useVisits(page: string) {
  useEffect(() => {
    if (!page || navigator.doNotTrack === '1' || !crypto.randomUUID || read('noMetrics')) return
    const visitor = read('visitor') || crypto.randomUUID()
    save('visitor', visitor)
    const id = sessionStorage.getItem('visit') || crypto.randomUUID()
    sessionStorage.setItem('visit', id)
    let disconnects = Number(sessionStorage.getItem('disconnects') || 0),
      delay: number | null = null
    const sync = (e: Event) => {
      delay = (e as CustomEvent).detail
    }
    const lost = () => {
      disconnects++
      sessionStorage.setItem('disconnects', String(disconnects))
    }
    function send(view = false) {
      if (document.hidden || !navigator.onLine) return
      void api('/api/visit', {
        id,
        visitor,
        page,
        device: innerWidth <= 700 ? 'Mobile' : innerWidth < 1024 ? 'Tablet' : 'Desktop',
        region: Intl.DateTimeFormat().resolvedOptions().timeZone?.split('/')[0] || 'Unknown',
        source: !document.referrer
          ? 'Direct'
          : new URL(document.referrer).origin === location.origin
            ? 'Internal'
            : 'Referral',
        view,
        installed: matchMedia('(display-mode: standalone)').matches,
        disconnects,
        delay,
      }).catch(() => {})
    }
    send(true)
    const timer = setInterval(() => send(), 30000)
    window.addEventListener('sync-delay', sync)
    window.addEventListener('socket-lost', lost)
    return () => {
      clearInterval(timer)
      window.removeEventListener('sync-delay', sync)
      window.removeEventListener('socket-lost', lost)
    }
  }, [page])
}
