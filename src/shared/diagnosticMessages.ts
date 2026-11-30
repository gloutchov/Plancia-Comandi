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
  if (code === 'project-protection-failed' || code.startsWith('project-protection-failed:')) return translate(locale, 'projectProtectionFailed')
  if (code === 'project-acl-timeout') return translate(locale, 'projectAclTimeout')
  if (code === 'project-acl-consent') return translate(locale, 'projectAclConsent')
  if (code === 'project-acl-remove-failed') return translate(locale, 'projectAclRemoveFailed')
  if (code === 'project-overlap') return translate(locale, 'projectOverlap')
  if (code === 'project-tree-too-large') return translate(locale, 'projectTreeTooLarge')
  if (code === 'project-hardlink') return translate(locale, 'projectHardlink')
  if (code === 'project-reparse') return translate(locale, 'projectReparse')
  if (code === 'launcher-usage') return translate(locale, 'launcherUsage')
  if (code === 'launcher-token') return translate(locale, 'launcherToken')
  if (code === 'launcher-job') return translate(locale, 'launcherJob')
  if (code === 'launcher-process') return translate(locale, 'launcherProcess')
  const blocked = /^helper-blocked:(5|1260|4551):([a-f0-9]{64}):(resources|portable)$/.exec(code)
  if (blocked) {
    const key = blocked[1] === '1260' ? 'helperBlockedPolicy' : blocked[1] === '4551' ? 'helperBlockedIntegrity' : 'helperBlockedAccess'
    const path = blocked[3] === 'portable'
      ? '%LOCALAPPDATA%\\Plancia Comandi\\helpers'
      : 'resources\\helpers'
    return translate(locale, key, { sha: blocked[2], path })
  }
  if (code === 'helper-blocked') return translate(locale, 'helperBlocked')
  return translate(locale, 'createFailed')
}
