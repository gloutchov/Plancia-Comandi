import { cx } from '../cx'
import { phaseKey, reasonKey, translate } from '../shared/i18n'
import { sessionFreshness, type SessionObservation } from '../shared/sessionFreshness'
import type { Locale, SessionInfo } from '../shared/types'

const clockFormats = {
  it: new Intl.DateTimeFormat('it', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  en: new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
}

export function sessionStatusProps(session: SessionInfo, observations: ReadonlyMap<string, SessionObservation>, staleAfterMs?: number) {
  return sessionFreshness(session, observations.get(session.id), staleAfterMs)
}

export function SessionStatus({ status, locale, detail, showTime }: {
  status: ReturnType<typeof sessionFreshness>
  locale: Locale
  detail?: boolean
  showTime?: boolean
}) {
  const t = translate.bind(null, locale)
  const format = (at: number) => clockFormats[locale].format(at)
  const estimate = status.phase ? t(phaseKey(status.phase)) : undefined
  const label = status.stale ? t('statusStale') : estimate
  const reason = status.reason ? t(reasonKey(status.reason)) : undefined
  const lastKnown = status.stale && estimate ? t('statusLastKnown', { phase: estimate }) : undefined
  const evaluation = status.evaluation
  const time = evaluation ? format(evaluation.evaluatedAt) : undefined
  const checkedAt = time ? t('statusCheckedAt', { time }) : t('statusNotYetChecked')
  const lastOutput = evaluation?.lastOutputAt != null ? t('statusLastOutput', { time: format(evaluation.lastOutputAt) }) : undefined
  const description = [lastKnown, reason, evaluation || status.stale ? checkedAt : undefined, lastOutput].filter(Boolean).join(' · ')

  if (detail) return <span className="reason status-detail">{description}</span>
  return (
    <span className="session-status" data-stale={status.stale || undefined} title={description || undefined}>
      <i aria-hidden="true" className={cx('dot', status.stale ? 'is-stale' : `is-${status.phase}`)} />
      <span>{label}</span>
      {showTime && evaluation && time ? <time aria-label={checkedAt} dateTime={new Date(evaluation.evaluatedAt).toISOString()}>{time}</time> : null}
    </span>
  )
}
