import { useState } from 'react'
import { translate, type MessageKey } from '../shared/i18n'
import type { Locale, SessionInfo } from '../shared/types'
import { cx } from '../cx'
import type { SessionObservation } from '../shared/sessionFreshness'
import { sessionStatusProps } from './SessionStatus'
import { SessionRow } from './SessionRow'

export function Sidebar({
  locale,
  home,
  version,
  sessions,
  observations,
  statusStaleAfterMs,
  focusedId,
  visibleIds,
  canSplit,
  showReasons,
  darwin,
  onFocus,
  onTogglePin,
  onClose,
  onRename,
  onCreate,
  onOpenSettings,
}: {
  locale: Locale
  home: string
  version: string
  sessions: SessionInfo[]
  observations: ReadonlyMap<string, SessionObservation>
  statusStaleAfterMs?: number
  focusedId: string | null
  visibleIds: Set<string>
  canSplit: boolean
  showReasons: boolean
  darwin: boolean
  onFocus: (id: string) => void
  onTogglePin: (id: string) => void
  onClose: (session: SessionInfo) => void
  onRename: (id: string, name: string) => void
  onCreate: () => void
  onOpenSettings: () => void
}) {
  const t = (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars)
  const [renamingId, setRenamingId] = useState<string | null>(null)

  return (
    <aside className={cx('sidebar', darwin && 'is-darwin')}>
      <div className="brand">
        <img className="mark" src="./icon.png" alt="" width={36} height={36} draggable={false} />
        <div>
          <strong>{t('appName')}</strong>
          <span>{t('tagline')}</span>
        </div>
      </div>
      <button type="button" className="btn btn-primary new-session" data-testid="new-session" onClick={onCreate}>
        <span aria-hidden="true">+</span>
        {t('newSession')}
      </button>
      <div className="session-label">
        {t('sessions')}
        <span>{sessions.length}</span>
      </div>
      <ul className="session-list" aria-label={t('sessions')}>
        {sessions.length === 0 ? <li className="empty-list">{t('noSessions')}</li> : null}
        {sessions.map((session) => (
          <SessionRow
            key={session.id}
            session={session}
            status={sessionStatusProps(session, observations, statusStaleAfterMs)}
            locale={locale}
            home={home}
            selected={session.id === focusedId}
            pinned={visibleIds.size > 1 && visibleIds.has(session.id)}
            canSplit={canSplit}
            showReasons={showReasons}
            renaming={renamingId === session.id}
            onSelect={() => onFocus(session.id)}
            onTogglePin={() => onTogglePin(session.id)}
            onClose={() => onClose(session)}
            onStartRename={() => setRenamingId(session.id)}
            onCancelRename={() => setRenamingId(null)}
            onRename={(name) => {
              onRename(session.id, name)
              setRenamingId(null)
            }}
          />
        ))}
      </ul>
      <footer className="sidebar-foot">
        <button type="button" className="btn btn-ghost" data-testid="open-settings" onClick={onOpenSettings}>
          {t('settings')}
        </button>
        <span>{t('version', { version })}</span>
      </footer>
    </aside>
  )
}
