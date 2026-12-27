import type { Phase, SessionEvaluation, SessionInfo, SessionSnapshot } from './types'

export interface StatusClock {
  wall: number
  monotonic: number
}

interface ValidEvaluation extends SessionEvaluation {
  phase: Phase
  reason: string
  ageMs: number
}

export interface SessionObservation {
  sequence: number
  valid?: ValidEvaluation
}

export interface SessionStatusState extends SessionSnapshot {
  clock: StatusClock
  observations: ReadonlyMap<string, SessionObservation>
}

interface FreshnessLimits {
  staleAfterMs: number
  /** Boot request time gives a conservative upper bound for time spent in transit. */
  mainClockOffsetMs?: number
}

export function initialSessionStatus(clock: StatusClock): SessionStatusState {
  return { revision: -1, sessions: [], clock, observations: new Map() }
}

export function advanceStatusClock(state: SessionStatusState, clock: StatusClock): SessionStatusState {
  const elapsed = Math.max(0, clock.wall - state.clock.wall, clock.monotonic - state.clock.monotonic)
  const observations = new Map(state.observations)
  for (const [id, observation] of observations) {
    if (!observation.valid) continue
    observations.set(id, { ...observation, valid: { ...observation.valid, ageMs: observation.valid.ageMs + elapsed } })
  }
  return { ...state, clock, observations }
}

function isTimestamp(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15
}

function receiveObservation(
  session: SessionInfo, previous: SessionObservation | undefined, clock: StatusClock, limits: FreshnessLimits,
): SessionObservation | undefined {
  const evaluation = session.evaluation
  if (!evaluation || !Number.isSafeInteger(evaluation.sequence) || evaluation.sequence <= (previous?.sequence ?? 0)) return previous
  const { sequence, evaluatedAt, monotonicMs, lastOutputAt } = evaluation
  const seen = { sequence, valid: previous?.valid }
  if (!isTimestamp(evaluatedAt) || !Number.isFinite(monotonicMs) || monotonicMs < 0) return seen
  if (previous?.valid && monotonicMs <= previous.valid.monotonicMs && session.phase !== 'exited') return seen
  const wallAge = clock.wall - evaluatedAt
  const monotonicAge = limits.mainClockOffsetMs === undefined ? 0 : clock.monotonic + limits.mainClockOffsetMs - monotonicMs
  const ageMs = Math.max(wallAge, monotonicAge)
  // Exit is a lifecycle event. A retained, exited terminal needs no heartbeat.
  if (session.phase !== 'exited' && (wallAge < 0 || ageMs >= limits.staleAfterMs)) return seen
  return { sequence, valid: {
    sequence, evaluatedAt, monotonicMs, lastOutputAt: lastOutputAt !== null && isTimestamp(lastOutputAt) ? lastOutputAt : null,
    phase: session.phase, reason: session.reason, ageMs: Math.max(0, ageMs),
  } }
}

export function acceptSessionSnapshot(
  state: SessionStatusState, snapshot: SessionSnapshot, clock: StatusClock, limits: FreshnessLimits,
): SessionStatusState {
  const advanced = advanceStatusClock(state, clock)
  if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision <= state.revision) return advanced
  const observations = new Map<string, SessionObservation>()
  for (const session of snapshot.sessions) {
    const observation = receiveObservation(session, advanced.observations.get(session.id), clock, limits)
    if (observation) observations.set(session.id, observation)
  }
  return { ...snapshot, clock, observations }
}

export function sessionFreshness(
  session: SessionInfo, observation: SessionObservation | undefined, staleAfterMs: number | undefined,
) {
  const valid = observation?.valid
  if (staleAfterMs === undefined || session.phase === 'exited') {
    return { stale: false, phase: session.phase, reason: session.reason, evaluation: valid }
  }
  return { stale: !valid || valid.ageMs >= staleAfterMs, phase: valid?.phase, reason: valid?.reason, evaluation: valid }
}
