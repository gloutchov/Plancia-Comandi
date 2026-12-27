import { useEffect, useId, useRef, useState } from 'react'
import { cx } from '../cx'
import { shellLabel, translate } from '../shared/i18n'
import { shortenPath } from '../shared/paths'
import type { Locale, SessionInfo } from '../shared/types'
import { SessionStatus, SessionStatusDetails, type SessionStatusView } from './SessionStatus'

export function SessionRow({
  session, status, locale, home, selected, pinned, canSplit, showReasons, renaming,
  onSelect, onTogglePin, onClose, onStartRename, onCancelRename, onRename,
}: {
  session: SessionInfo
  status: SessionStatusView
  locale: Locale
  home: string
  selected: boolean
  pinned: boolean
  canSplit: boolean
  showReasons: boolean
  renaming: boolean
  onSelect: () => void
  onTogglePin: () => void
  onClose: () => void
  onStartRename: () => void
  onCancelRename: () => void
  onRename: (name: string) => void
}) {
  const t = translate.bind(null, locale)
  const detailsId = useId()
  const [expanded, setExpanded] = useState(false)
  const name = session.autoName ? t('defaultSession', { n: session.index }) : session.name
  const shell = session.mode === 'isolated' ? t('sessionIsolated') : shellLabel(locale, session.labelKey)
  const shellDescription = session.mode === 'project-write' ? `${shell} · ${t('sessionProjectWrite')}` : shell
  const pinLabel = canSplit ? t('pin') : t('layoutNeedTwo')

  return (
    <li
      className={cx('session', selected && 'is-focused', pinned && 'is-pinned')}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey) onTogglePin()
        else onSelect()
      }}
    >
      <span className="pin-wrap" title={pinLabel}>
        <button
          type="button"
          className={cx('pin', pinned && 'is-on')}
          aria-pressed={pinned}
          aria-label={pinLabel}
          disabled={!canSplit}
          onClick={(event) => {
            event.stopPropagation()
            onTogglePin()
          }}
        >
          <PinIcon />
        </button>
      </span>
      <div className="session-body">
        <div className="session-heading">
          {renaming ? (
            <RenameField initial={name} label={t('rename')} onCancel={onCancelRename} onSave={onRename} />
          ) : (
            <button
              type="button"
              className="session-name"
              aria-current={selected || undefined}
              onDoubleClick={(event) => {
                event.stopPropagation()
                onStartRename()
              }}
              title={name}
            >
              {name}
            </button>
          )}
          {session.badge && !status.stale ? <span className="badge" title={t('badge')} /> : null}
        </div>
        <div className="session-sub">
          <SessionStatus status={status} locale={locale} showReason={showReasons} />
          <span className="sep" aria-hidden="true">·</span>
          <span className="path" title={session.cwd}>{shortenPath(session.cwd, home)}</span>
        </div>
        <div className="session-meta">
          <span className="session-shell" title={shellDescription}>{shellDescription}</span>
          <button
            type="button"
            className="session-disclosure"
            aria-label={t('sessionStatusDetails', { name })}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={(event) => {
              event.stopPropagation()
              setExpanded((open) => !open)
            }}
          >
            <span aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="session-actions">
        <button type="button" className="icon-btn" aria-label={t('rename')} onClick={(event) => {
          event.stopPropagation()
          onStartRename()
        }}>✎</button>
        <button type="button" className="icon-btn" aria-label={t('close')} onClick={(event) => {
          event.stopPropagation()
          onClose()
        }}>×</button>
      </div>
      <SessionStatusDetails id={detailsId} hidden={!expanded} status={status} locale={locale} />
    </li>
  )
}

function RenameField({
  initial,
  label,
  onSave,
  onCancel,
}: {
  initial: string
  label: string
  onSave: (value: string) => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const skip = useRef(false)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return (
    <input
      ref={ref}
      className="rename"
      aria-label={label}
      defaultValue={initial}
      maxLength={80}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          onSave(event.currentTarget.value)
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          skip.current = true
          onCancel()
        }
      }}
      onBlur={(event) => {
        if (skip.current) return
        onSave(event.target.value)
      }}
    />
  )
}

function PinIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.4" y="2" width="5.4" height="12" rx="1.1" />
      <rect x="9.2" y="2" width="5.4" height="12" rx="1.1" />
    </svg>
  )
}
