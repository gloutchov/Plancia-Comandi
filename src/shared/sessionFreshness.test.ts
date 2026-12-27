import { describe, expect, it } from 'vitest'
import { acceptSessionSnapshot, advanceStatusClock, initialSessionStatus, sessionFreshness, type StatusClock } from './sessionFreshness'
import type { Phase, SessionInfo } from './types'

const limit = { staleAfterMs: 8000, mainClockOffsetMs: 0 }
const clock = (wall: number, monotonic = wall - 100_000): StatusClock => ({ wall, monotonic })
const base = initialSessionStatus(clock(100_000))
function session(sequence: number, evaluatedAt: number, phase: Phase = 'idle', monotonicMs = evaluatedAt - 100_000): SessionInfo {
  return { id: 'synthetic', name: '', autoName: true, index: 1, cwd: '', shellId: 'shell', labelKey: 'shell',
    pid: 1, phase, reason: 'quiet', badge: false, exitCode: null, createdAt: 100_000,
    evaluation: { sequence, evaluatedAt, monotonicMs, lastOutputAt: null } }
}
const sample = (state: typeof base, revision: number, info: SessionInfo, now: StatusClock) =>
  acceptSessionSnapshot(state, { revision, sessions: [info] }, now, limit)
const view = (state: typeof base) => sessionFreshness(state.sessions[0], state.observations.get('synthetic'), limit.staleAfterMs)

describe('session status freshness', () => {
  it('keeps a quiet session fresh on evaluations alone and expires at the deadline', () => {
    let state = sample(base, 0, session(1, 100_000), clock(100_000))
    for (let second = 2; second <= 12; second += 2) {
      const at = 100_000 + second * 1000
      state = sample(state, second, session(second, at), clock(at))
    }
    expect(view(state)).toMatchObject({ stale: false, phase: 'idle', evaluation: { evaluatedAt: 112_000, lastOutputAt: null } })
    expect(view(advanceStatusClock(state, clock(119_999))).stale).toBe(false)
    expect(view(advanceStatusClock(state, clock(120_000)))).toMatchObject({ stale: true, phase: 'idle' })
  })

  it('does not refresh old or duplicate evaluations, including snapshots delivered after an outage', () => {
    let state = sample(base, 1, session(1, 100_000), clock(100_000))
    state = sample(state, 2, session(1, 100_500, 'busy'), clock(107_000))
    state = sample(state, 3, session(2, 101_000, 'busy'), clock(109_500))
    state = sample(state, 4, session(1, 109_501, 'busy'), clock(109_501))
    expect(view(state)).toMatchObject({ stale: true, phase: 'idle', evaluation: { evaluatedAt: 100_000 } })
    state = sample(state, 5, session(3, 110_000, 'attention'), clock(110_000))
    state = sample(state, 4, session(8, 110_001, 'busy'), clock(110_001))
    expect(state.revision).toBe(5)
    expect(view(state)).toMatchObject({ stale: false, phase: 'attention', evaluation: { evaluatedAt: 110_000 } })
  })

  it('keeps elapsed time when a newer packet carries an older evaluation clock', () => {
    let state = sample(base, 1, session(1, 101_000), clock(101_000))
    state = sample(state, 2, session(2, 102_000, 'busy', 500), clock(104_000))
    expect(view(state)).toMatchObject({ stale: false, phase: 'idle', evaluation: { evaluatedAt: 101_000, ageMs: 3000 } })
  })

  it('ages on wall jumps and resume without allowing rollback to make buffered evaluations fresh', () => {
    let state = sample(base, 1, session(1, 100_000), clock(100_000))
    state = advanceStatusClock(state, clock(112_000, 1000))
    expect(view(state).stale).toBe(true)
    state = sample(state, 2, session(1, 100_000), clock(101_000, 10_000))
    expect(view(state).stale).toBe(true)
    state = sample(state, 3, session(2, 101_000, 'busy', 1500), clock(101_500, 10_500))
    expect(view(state)).toMatchObject({ stale: true, phase: 'idle', evaluation: { evaluatedAt: 100_000 } })
    state = sample(state, 4, session(3, 101_500, 'busy', 10_500), clock(101_510, 10_510))
    expect(view(state)).toMatchObject({ stale: false, phase: 'busy' })
  })

  it('leaves time unknown until a valid evaluation and retains a confirmed exit', () => {
    let state = sample(base, 1, session(1, 120_000, 'busy'), clock(100_000))
    expect(view(state)).toMatchObject({ stale: true, phase: undefined, evaluation: undefined })
    state = sample(state, 2, session(2, 110_000, 'exited'), clock(130_000))
    expect(view(advanceStatusClock(state, clock(180_000)))).toMatchObject({ stale: false, phase: 'exited' })
    state = acceptSessionSnapshot(state, { revision: 3, sessions: [] }, clock(181_000), limit)
    expect(state.observations.size).toBe(0)
  })
})
