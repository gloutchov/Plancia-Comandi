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
  if (code === 'helper-blocked') return translate(locale, 'helperBlocked')
  return translate(locale, 'createFailed')
}
