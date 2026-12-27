import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from './components/ConfirmDialog'
import { PasteConfirmationDialog } from './components/PasteConfirmationDialog'
import { PasteConfirmationController } from './pasteConfirmation'
import { NewSessionDialog } from './components/NewSessionDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { Sidebar } from './components/Sidebar'
import { SessionStatus, sessionStatusProps } from './components/SessionStatus'
import { useSessionStatus } from './useSessionStatus'
import { TerminalView } from './components/TerminalView'
import { LayoutSwitcher } from './components/LayoutSwitcher'
import { cx } from './cx'
import { translate, type MessageKey } from './shared/i18n'
import { preselectedShellId } from './shared/shellSelection'
import { displayedLayout, layoutCapacity, nextLayout, selectVisibleSessions } from './shared/layout'
import { settingsFromUpdate } from './shared/settingsForm'
import { sessionErrorMessage } from './shared/diagnosticMessages'
import { shortenPath } from './shared/paths'
import { appShortcut, isPasteKey, type KeyLike } from './shortcuts'
import { darkTerm, lightTerm } from './termTheme'
import {
  copyFocusedTerminal,
  discardPasteGesture,
  pasteFocusedTerminal,
  selectAllFocusedTerminal,
  setFocusedTerminal,
  terminalHasFocus,
} from './terminalEdit'
import type { AppSettings, BootInfo, LayoutMode, SessionInfo, SettingsPatch, SettingsWarning } from './shared/types'

export function App() {
  const [boot, setBoot] = useState<{ info: BootInfo; requestedAt: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!window.plancia) {
      setError('desktop')
      return
    }
    const requestedAt = performance.now()
    window.plancia.boot().then((info) => {
      if (info) setBoot({ info, requestedAt })
      else setError('boot')
    }).catch(() => {
      setError('boot')
    })
  }, [])

  if (!boot) {
    // Settings are not loaded yet. The app default locale is Italian.
    const gate = (key: 'appName' | 'openDesktop' | 'bootError' | 'loading') => translate('it', key)
    const detail =
      error === 'desktop' ? gate('openDesktop') : error === 'boot' ? gate('bootError') : error ?? gate('loading')
    return (
      <div className="gate">
        <strong>{gate('appName')}</strong>
        <p>{detail}</p>
      </div>
    )
  }

  return <Workspace boot={boot.info} bootRequestedAt={boot.requestedAt} />
}

function Workspace({ boot, bootRequestedAt }: { boot: BootInfo; bootRequestedAt: number }) {
  const [settings, setSettings] = useState<AppSettings>(boot.settings)
  const [settingsWarning, setSettingsWarning] = useState<SettingsWarning | null>(boot.settingsWarning ?? null)
  const { sessions, observations } = useSessionStatus(boot, bootRequestedAt)
  const statusOf = (session: SessionInfo) => sessionStatusProps(session, observations, boot.statusStaleAfterMs)
  const [systemDark, setSystemDark] = useState(boot.systemDark)
  const [focusedId, setFocusedId] = useState<string | null>(boot.sessions[0]?.id ?? null)
  const [viewAnchorId, setViewAnchorId] = useState<string | null>(boot.sessions[0]?.id ?? null)
  const [layout, setLayoutState] = useState<LayoutMode>(boot.settings.layout)
  const [newOpen, setNewOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pendingClose, setPendingClose] = useState<SessionInfo | null>(null)
  const [pendingPasteId, setPendingPasteId] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const sidebarPanel = useRef<HTMLDivElement>(null)
  const sidebarMenu = useRef<HTMLButtonElement>(null)
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 860px)').matches)
  const demoApplied = useRef(false)
  const pasteContext = useRef({ mounted: true, blocked: false })
  pasteContext.current.blocked = newOpen || settingsOpen || pendingClose !== null
  const [pasteConfirmation] = useState(() => new PasteConfirmationController(
    setPendingPasteId, () => pasteContext.current.mounted && !pasteContext.current.blocked,
  ))

  const locale = settings.locale
  const t = (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars)
  const resolved = settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme
  const termTheme = resolved === 'dark' ? darkTerm : lightTerm
  const focused = sessions.find((session) => session.id === focusedId) ?? null
  const patternWarning = sessions.find((session) => session.patternWarning)?.patternWarning
  const processDetectionUnavailable = sessions.some(session => session.processDetectionUnavailable === true)
  const pendingPaste = sessions.find(session => session.id === pendingPasteId) ?? null

  useEffect(() => {
    pasteContext.current.mounted = true
    return () => {
      pasteContext.current.mounted = false
      pasteConfirmation.cancel()
    }
  }, [pasteConfirmation])

  useEffect(() => {
    if (pendingPasteId && !sessions.some(session => session.id === pendingPasteId && session.phase !== 'exited')) pasteConfirmation.cancel()
  }, [pendingPasteId, sessions, pasteConfirmation])

  useEffect(() => {
    if (pasteContext.current.blocked) pasteConfirmation.cancel()
  }, [newOpen, settingsOpen, pendingClose, pasteConfirmation])

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    document.documentElement.lang = locale
    document.documentElement.dataset.platform = boot.platform
  }, [resolved, locale, boot.platform])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 860px)')
    const onChange = () => setNarrow(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (narrow && sidebarOpen) {
      const target = sidebarPanel.current?.querySelector<HTMLButtonElement>('.session-name[aria-current]')
        ?? sidebarPanel.current?.querySelector<HTMLButtonElement>('.new-session')
      target?.focus()
    }
  }, [narrow, sidebarOpen])

  useEffect(() => {
    const bridge = window.plancia
    if (!bridge) return
    const offTheme = bridge.onSystemTheme(setSystemDark)
    const offSettings = bridge.onSettings(setSettings)
    const offWarning = bridge.onSettingsWarning(setSettingsWarning)
    const offFocus = bridge.onFocus((id) => {
      setFocusedId(id)
      setSidebarOpen(false)
    })
    return () => {
      offTheme()
      offSettings()
      offWarning()
      offFocus()
    }
  }, [])

  useEffect(() => {
    if (focusedId && sessions.some((session) => session.id === focusedId)) return
    setFocusedId(sessions[0]?.id ?? null)
  }, [sessions, focusedId])

  useEffect(() => {
    window.plancia?.setWatching(focusedId, document.hasFocus())
    const send = () => window.plancia?.setWatching(focusedId, document.visibilityState === 'visible' && document.hasFocus())
    window.addEventListener('focus', send)
    window.addEventListener('blur', send)
    document.addEventListener('visibilitychange', send)
    return () => {
      window.removeEventListener('focus', send)
      window.removeEventListener('blur', send)
      document.removeEventListener('visibilitychange', send)
    }
  }, [focusedId])

  useEffect(() => {
    if (!boot.demo || demoApplied.current || sessions.length < 2) return
    demoApplied.current = true
    setLayoutState('split')
    setFocusedId(sessions[0]?.id ?? null)
  }, [boot.demo, sessions])

  const displayed = displayedLayout(layout, sessions.length)
  const slots = selectVisibleSessions(
    sessions.map((session) => session.id),
    displayed === 'single' ? focusedId : viewAnchorId,
    layoutCapacity(displayed),
  )
  const visibleIds = new Set(slots.filter((id): id is string => id !== null))
  const focusIsVisible = focusedId !== null && visibleIds.has(focusedId)
  const focusExists = focused !== null
  useEffect(() => {
    // Selecting an already visible pane changes focus, not the group's anchor.
    // A hidden session selected in the sidebar still needs to be brought into view.
    if (focusExists && !focusIsVisible) setViewAnchorId(focusedId)
  }, [focusedId, focusIsVisible, focusExists])
  // Keep one terminal/parser/subscription alive per session. Replaying old
  // DA/OSC queries when a pane remounts sends stale replies to the shell/CLI.
  const panes = [...slots, ...sessions.filter(session => !visibleIds.has(session.id)).map(session => session.id)]
  const countRef = useRef(sessions.length)

  useEffect(() => {
    const previous = countRef.current
    countRef.current = sessions.length
    if (sessions.length >= previous) return
    const next = displayedLayout(layout, sessions.length)
    if (next !== layout) {
      setLayoutState(next)
      saveSettings({ layout: next })
    }
  }, [sessions.length, layout])

  function saveSettings(patch: SettingsPatch) {
    setSettings((current) => ({
      ...current,
      ...patch,
      status: patch.status ? { ...current.status, ...patch.status } : current.status,
    }))
    void window.plancia?.updateSettings(patch).then((next) => {
      setSettings((current) => settingsFromUpdate(current, next))
    })
  }

  function setLayout(mode: LayoutMode, anchorId = focusedId) {
    if (displayedLayout(mode, sessions.length) !== mode) return
    if (displayed === 'single' && mode !== 'single') setViewAnchorId(anchorId)
    setLayoutState(mode)
    saveSettings({ layout: mode })
  }

  function showSideBySide(id: string) {
    if (sessions.length < 2) return
    setFocusedId(id)
    setViewAnchorId(id)
    setLayout('split', id)
  }

  function requestClose(session: SessionInfo) {
    if (session.phase === 'busy' || session.phase === 'attention') setPendingClose(session)
    else void window.plancia?.closeSession(session.id)
  }

  function closeNow(session: SessionInfo) {
    setPendingClose(null)
    void window.plancia?.closeSession(session.id)
  }

  const openingSession = useRef(false)
  function dismissDialogs() {
    if (openingSession.current) return true
    if (!newOpen && !settingsOpen && !pendingClose && !pasteConfirmation.isPending()) return false
    if (pasteConfirmation.isPending()) pasteConfirmation.cancel()
    setNewOpen(false)
    setSettingsOpen(false)
    setPendingClose(null)
    return true
  }

  const actions = useRef<{
    shortcut: (event: KeyLike) => void
    escape: () => boolean
  }>({
    shortcut: () => undefined,
    escape: () => false,
  })
  actions.current.escape = dismissDialogs
  actions.current.shortcut = (event) => {
    if (newOpen || settingsOpen || pendingClose || pasteConfirmation.isPending()) return
    const action = appShortcut(event, boot.platform)
    if (!action) return
    if (action === 'new') setNewOpen(true)
    if (action === 'close' && focused) requestClose(focused)
    if (action === 'split') setLayout(nextLayout(displayed, sessions.length))
    if (action === 'settings') setSettingsOpen(true)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      if (pasteConfirmation.isPending()) {
        if (isPasteKey(event, boot.platform)) {
          event.preventDefault()
          discardPasteGesture({ role: 'shortcut', id: String(event.timeStamp) })
        } else if (event.key === 'Escape') {
          event.preventDefault()
          pasteConfirmation.cancel()
        } else if (appShortcut(event, boot.platform)) event.preventDefault()
        return
      }
      if (target instanceof HTMLElement && target.closest('.xterm')) return
      if (target instanceof HTMLElement) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) {
          if (event.key === 'Escape') dismissDialogs()
          return
        }
      }
      if (event.key === 'Escape' && dismissDialogs()) {
        event.preventDefault()
        return
      }
      const key: KeyLike = {
        key: event.key,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
      }
      if (!appShortcut(key, boot.platform)) return
      event.preventDefault()
      actions.current.shortcut(key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    setFocusedTerminal(focusedId)
  }, [focusedId])

  useEffect(() => {
    const prevent = (event: DragEvent) => {
      event.preventDefault()
    }
    window.addEventListener('dragover', prevent, true)
    window.addEventListener('drop', prevent, true)
    return () => {
      window.removeEventListener('dragover', prevent, true)
      window.removeEventListener('drop', prevent, true)
    }
  }, [])

  useEffect(() => {
    return window.plancia?.onEditCommand(async (command, id, accelerator) => {
      if (pasteConfirmation.isPending()) {
        if (command === 'paste') discardPasteGesture(accelerator ? { role: 'accelerator', id } : { role: 'direct', id })
        return true
      }
      if (command === 'copy') return copyFocusedTerminal()
      if (command === 'paste') {
        return pasteFocusedTerminal(boot.limits, accelerator ? { role: 'accelerator', id } : { role: 'direct', id })
      }
      if (command === 'selectAll') return selectAllFocusedTerminal()
      if (command === 'cut' || command === 'undo' || command === 'redo') return terminalHasFocus()
      return false
    })
  }, [boot.limits, pasteConfirmation])

  function createError(code: string): string {
    return sessionErrorMessage(locale, code, boot.limits.maxSessions)
  }

  const sessionName = (session: SessionInfo) =>
    session.autoName ? t('defaultSession', { n: session.index }) : session.name

  return (
    <div className={cx('app', boot.platform === 'darwin' && 'is-darwin')}>
      {narrow && sidebarOpen ? <button type="button" className="scrim" aria-label={t('close')} onClick={() => {
        setSidebarOpen(false)
        sidebarMenu.current?.focus()
      }} /> : null}
      <div id="session-sidebar" ref={sidebarPanel} inert={narrow && !sidebarOpen} className={cx('sidebar-slot', narrow && sidebarOpen && 'is-open')}>
        <Sidebar
          locale={locale}
          home={boot.home}
          version={boot.version}
          sessions={sessions}
          observations={observations}
          statusStaleAfterMs={boot.statusStaleAfterMs}
          focusedId={focusedId}
          visibleIds={visibleIds}
          canSplit={sessions.length >= 2}
          showReasons={settings.showReasons}
          darwin={boot.platform === 'darwin'}
          onFocus={(id) => {
            setFocusedId(id)
            if (narrow) setSidebarOpen(false)
          }}
          onTogglePin={showSideBySide}
          onClose={requestClose}
          onRename={(id, name) => void window.plancia?.renameSession(id, name)}
          onCreate={() => setNewOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      </div>
      <main className="stage">
        <header className="toolbar">
          {narrow ? (
            <button type="button" ref={sidebarMenu} className="icon-btn menu-btn" aria-label={t('sidebarToggle')} aria-expanded={sidebarOpen} aria-controls="session-sidebar" onClick={() => setSidebarOpen((open) => !open)}>
              ☰
            </button>
          ) : null}
          <div className="toolbar-title">
            <strong>{focused ? sessionName(focused) : t('appName')}</strong>
            {focused ? (
              <span>
                <SessionStatus status={statusOf(focused)} locale={locale} showTime showReason={settings.showReasons} />
                <span className="sep">·</span>
                <span className="status-path">{shortenPath(focused.cwd, boot.home)}</span>
              </span>
            ) : (
              <span>{t('emptyBody')}</span>
            )}
          </div>
          <LayoutSwitcher
            layout={displayed}
            groupLabel={t('layoutViews')}
            labels={{
              single: t('layoutSingle'),
              split: t('layoutSplit'),
              stack: t('layoutStack'),
              grid: t('layoutGrid'),
            }}
            disabledReasons={{
              split: sessions.length < 2 ? t('layoutNeedTwo') : undefined,
              stack: sessions.length < 2 ? t('layoutNeedTwo') : undefined,
              grid: sessions.length < 3 ? t('layoutNeedThree') : undefined,
            }}
            onSelect={setLayout}
          />
        </header>
        {settingsWarning ? (
          <p className="pattern-warning" role="status" data-testid="settings-warning">
            {t(('settingsWarning_' + settingsWarning) as MessageKey)}
          </p>
        ) : null}
        {processDetectionUnavailable ? (
          <p className="pattern-warning" role="status" data-testid="process-detection-warning">
            {t('processDetectionUnavailable')}
          </p>
        ) : null}
        {patternWarning ? (
          <p className="pattern-warning" role="status" data-testid="pattern-warning">
            {t(`patternWarning_${patternWarning}` as MessageKey)}
          </p>
        ) : null}
        {visibleIds.size === 0 ? (
          <div className="empty-stage">
            <div className="empty-card">
              <h2>{t('emptyTitle')}</h2>
              <p>{t('emptyBody')}</p>
              <button type="button" className="btn btn-primary" onClick={() => setNewOpen(true)}>
                {t('newSession')}
              </button>
            </div>
          </div>
        ) : (
          <div className="tiles" data-layout={displayed}>
            {panes.map((id, index) => {
              if (!id) return <div key={`empty-${index}`} className="tile tile-empty" aria-hidden="true" />
              const session = sessions.find((item) => item.id === id)
              if (!session) return null
              const active = id === focusedId
              const status = statusOf(session)
              return (
                <section
                  key={id}
                  data-session-id={id}
                  hidden={!visibleIds.has(id)}
                  className={cx('tile', active && 'is-active', `tone-${session.phase}`)}
                  onMouseDown={() => setFocusedId(id)}
                  onFocusCapture={() => setFocusedId(id)}
                >
                  <header className="tile-bar">
                    <strong>{sessionName(session)}</strong>
                    <SessionStatus status={status} locale={locale} showTime={status.stale} showReason={settings.showReasons} />
                  </header>
                  <TerminalView
                    sessionId={id}
                    shellId={session.shellId}
                    isolated={session.mode === 'isolated'}
                    theme={termTheme}
                    fontSize={settings.fontSize}
                    active={active && !newOpen && !settingsOpen && !pendingClose && !pendingPasteId}
                    visible={visibleIds.has(id)}
                    platform={boot.platform}
                    limits={boot.limits}
                    fitToken={displayed}
                    copyLabel={t('menuCopy')}
                    pasteLabel={t('menuPaste')}
                    pasteConfirmation={pasteConfirmation}
                    onActivate={() => setFocusedId(id)}
                    onShortcut={(event) => actions.current.shortcut(event)}
                    onEscape={() => actions.current.escape()}
                  />
                  {session.phase === 'exited' ? (
                    <div className="exit-banner">
                      {session.error ? createError(session.error) : t('exitedCode', { code: session.exitCode ?? 0 })}
                    </div>
                  ) : null}
                </section>
              )
            })}
          </div>
        )}
      </main>

      {newOpen ? (
        <NewSessionDialog
          locale={locale}
          shells={boot.shells}
          initialShellId={preselectedShellId(settings.lastShellId, boot.shells, boot.platform)}
          initialCwd={settings.lastCwd || boot.home}
          projectIsolationAvailable={boot.projectIsolationAvailable}
          windowsProjectWrite={boot.windowsProjectWriteAvailable}
          windowsProjectWriteRoots={boot.windowsProjectWriteRoots}
          onCancel={() => setNewOpen(false)}
          onCreate={async (input) => {
            openingSession.current = true
            try {
              const result = await window.plancia!.createSession(input)
              if (!result.ok) return createError(result.error)
              setFocusedId(result.session.id)
              setNewOpen(false)
              if (narrow) setSidebarOpen(false)
              return null
            } finally {
              openingSession.current = false
            }
          }}
        />
      ) : null}

      {settingsOpen ? (
        <SettingsDialog
          locale={locale}
          platform={boot.platform}
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onChange={saveSettings}
        />
      ) : null}

      {pendingClose ? (
        <ConfirmDialog
          title={t('confirmCloseTitle')}
          body={t(pendingClose.phase === 'attention' ? 'confirmCloseAttention' : 'confirmCloseBody', {
            name: sessionName(pendingClose),
          })}
          confirmLabel={t('close')}
          cancelLabel={t('cancel')}
          onCancel={() => setPendingClose(null)}
          onConfirm={() => closeNow(pendingClose)}
        />
      ) : null}

      {pendingPaste ? (
        <PasteConfirmationDialog locale={locale} sessionName={sessionName(pendingPaste)}
          onCancel={() => pasteConfirmation.cancel()}
          onConfirm={() => pasteConfirmation.resolve(true)} />
      ) : null}
    </div>
  )
}
