import crypto from 'node:crypto'
import path from 'node:path'
import type { WindowsIsolationAvailability } from './windowsIsolationProbe'

/** Launcher failures. A shell exit code is never one of these. */
export const LAUNCHER_USAGE = 0x5001
export const LAUNCHER_TOKEN = 0x5002
export const LAUNCHER_JOB = 0x5003
export const LAUNCHER_PROCESS = 0x5004
export const LAUNCHER_CTRL = 0x5005

const BLOCKED_WIN32 = new Set([5, 1260, 4551])

/**
 * S-1-9 is SECURITY_RESOURCE_MANAGER_AUTHORITY. Windows does not assign those
 * SIDs; applications may.
 * https://learn.microsoft.com/en-us/windows/win32/secauthz/sid-components
 * S-1-5-100 is under the NT authority, whose relative IDs are assigned by Windows,
 * so it is not used.
 */
export function syntheticWriteSid(): string {
  const bytes = crypto.randomBytes(16)
  const parts = [0, 1, 2, 3].map(index => bytes.readUInt32BE(index * 4))
  return `S-1-9-${parts.join('-')}`
}

export function validWriteSid(sid: string): boolean {
  const match = /^S-1-9-(\d+)-(\d+)-(\d+)-(\d+)$/.exec(sid)
  if (!match) return false
  return match.slice(1).every(part => {
    if (!/^(0|[1-9]\d*)$/.test(part)) return false
    const value = Number(part)
    return Number.isSafeInteger(value) && value <= 0xFFFFFFFF
  })
}

export function absoluteWindowsPath(value: string): boolean {
  return /^[A-Za-z]:\\/.test(value) || value.startsWith('\\\\')
}

export function windowsPowerShellCommand(systemRoot: string | undefined): string {
  const root = systemRoot && systemRoot.trim() ? systemRoot.trim().replace(/[\\/]+$/, '') : 'C:\\Windows'
  return path.win32.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

/** CommandLineToArgvW escaping from node-pty's argsToCommandLine, plus cmd metacharacters. */
export function windowsCommandLine(file: string, args: readonly string[]): string {
  const argv = [file, ...args]
  let result = ''
  for (let argIndex = 0; argIndex < argv.length; argIndex++) {
    if (argIndex > 0) result += ' '
    const arg = argv[argIndex] ?? ''
    const quote = arg === '' || /[\s"&|<>^]/.test(arg) || arg.endsWith('\\')
    if (quote) result += '"'
    let slashes = 0
    for (const character of arg) {
      if (character === '\\') {
        slashes++
      } else if (character === '"') {
        result += '\\'.repeat(slashes * 2 + 1) + '"'
        slashes = 0
      } else {
        result += '\\'.repeat(slashes) + character
        slashes = 0
      }
    }
    result += quote ? '\\'.repeat(slashes * 2) + '"' : '\\'.repeat(slashes)
  }
  return result
}

/** Windows env keys are case-insensitive. TEMP and TMP always name the copy. */
export function filterProjectWriteEnv(env: Readonly<Record<string, string | undefined>>, tempDir: string): Record<string, string> {
  const filtered: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    if (typeof value !== 'string') continue
    const upper = key.toUpperCase()
    if (upper === 'ELECTRON_RUN_AS_NODE' || upper === 'SSH_AUTH_SOCK') continue
    if (upper.startsWith('DYLD_') || upper.startsWith('LD_')) continue
    if (upper === 'TEMP' || upper === 'TMP') continue
    filtered[key] = value
  }
  filtered.TEMP = tempDir
  filtered.TMP = tempDir
  return filtered
}

/**
 * The profile can be offered only when the probe read a build before the deadline,
 * the helper is present, and the copy gate is open. The network stays open, as on macOS.
 */
export function projectWriteReady(probe: WindowsIsolationAvailability | undefined, helperPresent: boolean, copyReady: boolean): boolean {
  if (!copyReady || !helperPresent || !probe || probe.timedOut) return false
  return probe.build != null && Number.isInteger(probe.updateBuildRevision)
}

export function helperExecutable(resourcesRoot: string): string {
  return path.win32.join(resourcesRoot, 'prebuilds', 'win32-x64', 'plancia-win-launch.exe')
}

export function helperArguments(cwd: string, shell: string, args: readonly string[], sid: string): string[] | null {
  if (!absoluteWindowsPath(cwd) || !absoluteWindowsPath(shell) || !validWriteSid(sid)) return null
  return ['--sid', sid, '--cwd', cwd, '--shell', shell, '--command-line', windowsCommandLine(shell, args)]
}

/**
 * node-pty reports CreateProcess failures as "Cannot create process, error code: N"
 * with no errno. 5 is access denied, 1260 is AppLocker policy, 4551 is a WDAC integrity block.
 * A blocked helper is a hard failure: the session is not opened as Standard.
 */
export function helperBlocked(error: { message?: string } | null | undefined): boolean {
  const match = /Cannot create process, error code: (\d+)/.exec(error?.message ?? '')
  if (!match) return false
  return BLOCKED_WIN32.has(Number(match[1]))
}

export interface ProjectEntry {
  nlink: number
  reparse: boolean
  /** True only when the reparse target is inside the copy. */
  targetInside: boolean | null
}

export function rejectProjectEntry(entry: ProjectEntry): 'hardlink' | 'reparse' | null {
  if (entry.nlink > 1) return 'hardlink'
  if (entry.reparse && entry.targetInside !== true) return 'reparse'
  return null
}
