import { useState } from 'react'
import { shellLabel, translate } from '../shared/i18n'
import type { CreateSessionInput, Locale, SessionMode, ShellChoice } from '../shared/types'

export function NewSessionDialog({
  locale,
  shells,
  initialShellId,
  initialCwd,
  projectIsolationAvailable,
  windowsProjectWrite,
  onCancel,
  onCreate,
}: {
  locale: Locale
  shells: ShellChoice[]
  initialShellId: string
  initialCwd: string
  projectIsolationAvailable?: boolean
  windowsProjectWrite?: boolean
  onCancel: () => void
  onCreate: (input: CreateSessionInput) => Promise<string | null>
}) {
  const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) =>
    translate(locale, key, vars)
  const [name, setName] = useState('')
  const [shellId, setShellId] = useState(initialShellId || shells[0]?.id || '')
  const [cwd, setCwd] = useState(initialCwd)
  const [mode, setMode] = useState<SessionMode>('standard')
  const [useWorkspaceCopy, setUseWorkspaceCopy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  return (
    <div className="overlay" role="presentation" onMouseDown={pending ? undefined : onCancel}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-session-title"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          if (pending) return
          setPending(true)
          setError(null)
          const input = { name, shellId, cwd, ...(mode !== 'standard' ? { mode, useWorkspaceCopy } : {}) }
          void onCreate(input).then(setError, () => setError(t('createFailed'))).finally(() => setPending(false))
        }}
      >
        <h2 id="new-session-title">{t('newSession')}</h2>
        <label className="field">
          <span>{t('name')}</span>
          <input
            autoFocus
            value={name}
            placeholder={t('namePlaceholder')}
            maxLength={80}
            disabled={pending}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {projectIsolationAvailable ? (
          <>
            <label className="field">
              <span>{t('sessionMode')}</span>
              <select value={mode} disabled={pending} onChange={(event) => {
                setMode(event.target.value as SessionMode)
                setUseWorkspaceCopy(false)
                setError(null)
              }}>
                <option value="standard">{t('sessionStandard')}</option>
                <option value="project-write">{t('sessionProjectWrite')}</option>
                <option value="isolated">{t('sessionIsolated')}</option>
              </select>
              {mode !== 'standard' ? <small>{t(mode === 'isolated' ? 'sessionIsolatedHelp' : 'sessionWriteHelp')}</small> : null}
            </label>
            {mode !== 'standard' ? (
              <label className="check">
                <input type="checkbox" checked={useWorkspaceCopy} disabled={pending}
                  onChange={(event) => setUseWorkspaceCopy(event.target.checked)} />
                <span>{t('sessionCopy')}</span>
              </label>
            ) : null}
          </>
        ) : windowsProjectWrite ? (
          <label className="field">
            <span>{t('sessionMode')}</span>
            <select value={mode === 'isolated' ? 'standard' : mode} disabled={pending} onChange={(event) => {
              setMode(event.target.value as SessionMode)
              setError(null)
            }}>
              <option value="standard">{t('sessionStandard')}</option>
              <option value="project-write">{t('sessionProjectWrite')}</option>
            </select>
            {mode === 'project-write' ? <small>{t('sessionWriteHelpWindows')}</small> : null}
          </label>
        ) : null}
        {mode !== 'isolated' ? <label className="field">
          <span>{t('shell')}</span>
          <select value={shellId} disabled={pending} onChange={(event) => setShellId(event.target.value)}>
            {shells.map((shell) => (
              <option key={shell.id} value={shell.id}>
                {shellLabel(locale, shell.labelKey)}
              </option>
            ))}
          </select>
        </label> : null}
        <div className="field">
          <span>{t('folder')}</span>
          <div className="field-row">
            <input value={cwd} disabled={pending} onChange={(event) => {
              setCwd(event.target.value)
              setUseWorkspaceCopy(false)
            }} spellCheck={false} />
            <button
              type="button"
              className="btn"
              disabled={pending}
              onClick={() => {
                void window.plancia?.pickDirectory(cwd).then((picked) => {
                  if (picked) {
                    setCwd(picked)
                    setUseWorkspaceCopy(false)
                  }
                })
              }}
            >
              {t('browse')}
            </button>
          </div>
        </div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="dialog-actions">
          <button type="button" className="btn" disabled={pending} onClick={onCancel}>
            {t('cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={pending || !cwd.trim() || !shellId}>
            {pending ? t('sessionOpening') : t('open')}
          </button>
        </div>
      </form>
    </div>
  )
}
