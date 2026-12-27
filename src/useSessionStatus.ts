import { useEffect, useState } from 'react'
import { acceptSessionSnapshot, advanceStatusClock, initialSessionStatus } from './shared/sessionFreshness'
import type { BootInfo, SessionSnapshot } from './shared/types'

const readClock = () => ({ wall: Date.now(), monotonic: performance.now() })

export function useSessionStatus(boot: BootInfo, bootRequestedAt: number) {
  const { statusStaleAfterMs, statusClockMs } = boot
  const mainClockOffsetMs = statusClockMs === undefined ? undefined : statusClockMs - bootRequestedAt
  const staleAfterMs = statusStaleAfterMs ?? Number.POSITIVE_INFINITY
  const [status, setStatus] = useState(() => {
    const clock = readClock()
    return acceptSessionSnapshot(initialSessionStatus(clock), {
      sessions: boot.sessions, revision: boot.sessionRevision ?? 0,
    }, clock, { staleAfterMs, mainClockOffsetMs })
  })
  const hasLiveSessions = status.sessions.some(session => session.phase !== 'exited')

  useEffect(() => window.plancia?.onSessions((snapshot: SessionSnapshot) => {
    const clock = readClock()
    setStatus(current => acceptSessionSnapshot(current, snapshot, clock, { staleAfterMs, mainClockOffsetMs }))
  }), [staleAfterMs, mainClockOffsetMs])

  useEffect(() => {
    if (!hasLiveSessions || statusStaleAfterMs === undefined) return
    const advance = () => {
      const clock = readClock()
      setStatus(current => advanceStatusClock(current, clock))
    }
    const timer = window.setInterval(advance, 1000)
    window.addEventListener('focus', advance)
    document.addEventListener('visibilitychange', advance)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', advance)
      document.removeEventListener('visibilitychange', advance)
    }
  }, [hasLiveSessions, statusStaleAfterMs])

  return status
}
