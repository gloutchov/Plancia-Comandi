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

export type SessionStatusView = ReturnType<typeof sessionFreshness>

function formatTime(locale: Locale, at: number) {
  return clockFormats[locale].format(at)
}

function StatusTime({ at, locale, label }: { at: number; locale: Locale; label?: string }) {
  return <time aria-label={label} dateTime={new Date(at).toISOString()}>{formatTime(locale, at)}</time>
}

export function SessionStatus({ status, locale, showTime, showReason }: {
  status: SessionStatusView
  locale: Locale
  showTime?: boolean
  showReason?: boolean
}) {
  const t = translate.bind(null, locale)
  const estimate = status.phase ? t(phaseKey(status.phase)) : undefined
  const label = status.stale ? t('statusStale') : estimate
  const lastKnown = status.stale && estimate ? t('statusLastKnown', { phase: estimate }) : undefined
  const reason = showReason && status.reason ? t(reasonKey(status.reason)) : undefined
  const evaluatedAt = status.evaluation?.evaluatedAt
  const checkedAt = evaluatedAt === undefined ? undefined : t('statusCheckedAt', { time: formatTime(locale, evaluatedAt) })
  const description = [lastKnown, reason, checkedAt].filter(Boolean).join(' · ')

  return (
    <span className="session-status" data-stale={status.stale || undefined} title={description || undefined}>
      <i aria-hidden="true" className={cx('dot', status.stale ? 'is-stale' : `is-${status.phase}`)} />
      <span>{label}</span>
      {showTime && evaluatedAt !== undefined ? <StatusTime at={evaluatedAt} locale={locale} label={checkedAt} /> : null}
    </span>
  )
}

export function SessionStatusDetails({ id, hidden, status, locale }: {
  id: string
  hidden: boolean
  status: SessionStatusView
  locale: Locale
}) {
  const t = translate.bind(null, locale)
  const evaluation = status.evaluation
  const lastKnown = status.stale && status.phase ? t('statusLastKnown', { phase: t(phaseKey(status.phase)) }) : undefined

  return (
    <dl id={id} className="session-details" hidden={hidden} onClick={(event) => event.stopPropagation()}>
      <div className="session-detail-reason">
        <dt>{t('statusReasonLabel')}</dt>
        <dd>
          {lastKnown ? <span>{lastKnown}</span> : null}
          {status.reason ? t(reasonKey(status.reason)) : t('statusUnavailable')}
        </dd>
      </div>
      <div>
        <dt>{t('statusEvaluationLabel')}</dt>
        <dd>{evaluation ? <StatusTime at={evaluation.evaluatedAt} locale={locale} /> : t('statusUnavailable')}</dd>
      </div>
      <div>
        <dt>{t('statusOutputLabel')}</dt>
        <dd>{evaluation?.lastOutputAt != null ? <StatusTime at={evaluation.lastOutputAt} locale={locale} /> : t('statusUnavailable')}</dd>
      </div>
    </dl>
  )
}
