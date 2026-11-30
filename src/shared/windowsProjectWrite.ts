import path from 'node:path'
import type { WindowsIsolationAvailability } from './windowsIsolationProbe'

/** Same drops as the macOS Seatbelt launch, plus TEMP/TMP inside the working copy. */
export function filterProjectWriteEnv(env: Readonly<Record<string, string | undefined>>, tempDir: string): Record<string, string> {
  const filtered: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    if (typeof value !== 'string') continue
    if (key === 'ELECTRON_RUN_AS_NODE') continue
    if (/^(DYLD_|LD_|SSH_AUTH_SOCK$)/.test(key)) continue
    filtered[key] = value
  }
  filtered.TEMP = tempDir
  filtered.TMP = tempDir
  return filtered
}

/**
 * The profile can be offered only when the probe read a build before the deadline
 * and the per-user helper is present. The network stays open, as on macOS.
 * The copy and its ACL are not wired yet, so callers must not offer the profile
 * until that gate is also true.
 */
export function projectWriteReady(probe: WindowsIsolationAvailability | undefined, helperPresent: boolean, copyReady: boolean): boolean {
  if (!copyReady || !helperPresent || !probe || probe.timedOut) return false
  return probe.build != null && Number.isInteger(probe.updateBuildRevision)
}

export function helperExecutable(resourcesRoot: string): string {
  return path.win32.join(resourcesRoot, 'prebuilds', 'win32-x64', 'plancia-win-launch.exe')
}

export function helperArguments(cwd: string, shell: string, args: readonly string[]): string[] {
  return ['--cwd', cwd, '--shell', shell, '--', shell, ...args]
}

/** AppLocker, App Control and SmartScreen surface as an access or trust failure, not as a missing feature. */
export function helperBlocked(error: NodeJS.ErrnoException | null | undefined): boolean {
  const code = error?.code ?? ''
  const status = typeof error?.errno === 'number' ? error.errno : 0
  return code === 'EACCES' || code === 'EPERM' || code === 'UNKNOWN' || status === 5 || status === 4551
}

export interface ProjectEntry {
  nlink: number
  reparse: boolean
  /** Null when the entry is not a reparse point. */
  targetInside: boolean | null
}

export function rejectProjectEntry(entry: ProjectEntry): 'hardlink' | 'reparse' | null {
  if (entry.nlink > 1) return 'hardlink'
  if (entry.reparse && entry.targetInside === false) return 'reparse'
  return null
}
