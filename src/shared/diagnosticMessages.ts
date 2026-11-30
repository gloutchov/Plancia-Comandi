import { translate } from './i18n'
import type { Locale, SettingsWarning } from './types'

export function validSettingsWarning(value: unknown): value is SettingsWarning | null {
  return value === null || value === 'recovered' || value === 'read-blocked' || value === 'write-failed'
}

/** Unknown/native errors are never rendered as text. */
export function sessionErrorMessage(locale: Locale, code: string, maxSessions?: number): string {
  if (code === 'bad-cwd') return translate(locale, 'badCwd')
  if (code === 'bad-shell') return translate(locale, 'badShell')
  if (code === 'max-sessions' && maxSessions !== undefined) return translate(locale, 'maxSessions', { n: maxSessions })
  if (code === 'pty-missing') return translate(locale, 'ptyMissing')
  if (code === 'project-isolation-unavailable') return translate(locale, 'projectIsolationUnavailable')
  if (code === 'project-copy-required') return translate(locale, 'projectCopyRequired')
  if (code === 'project-copy-failed') return translate(locale, 'projectCopyFailed')
  if (code === 'project-volume-busy') return translate(locale, 'projectVolumeBusy')
  if (code === 'project-docker-unavailable') return translate(locale, 'projectDockerUnavailable')
  if (code === 'project-image-unavailable') return translate(locale, 'projectImageUnavailable')
  if (code === 'project-grpc-required') return translate(locale, 'projectGrpcRequired')
  if (code === 'project-protection-failed') return translate(locale, 'projectProtectionFailed')
  if (code === 'project-acl-timeout') return translate(locale, 'projectAclTimeout')
  if (code === 'launcher-usage') return translate(locale, 'launcherUsage')
  if (code === 'launcher-token') return translate(locale, 'launcherToken')
  if (code === 'launcher-job') return translate(locale, 'launcherJob')
  if (code === 'launcher-process') return translate(locale, 'launcherProcess')
  if (code === 'launcher-control') return translate(locale, 'launcherControl')
  const blocked = /^helper-blocked:(5|1260|4551):([a-f0-9]{64})$/.exec(code)
  if (blocked) {
    const key = blocked[1] === '1260' ? 'helperBlockedPolicy' : blocked[1] === '4551' ? 'helperBlockedIntegrity' : 'helperBlockedAccess'
    return translate(locale, key, { sha: blocked[2], path: '%LOCALAPPDATA%\\Plancia Comandi\\helpers' })
  }
  if (code === 'helper-blocked') return translate(locale, 'helperBlocked')
  return translate(locale, 'createFailed')
}
