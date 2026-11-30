import crypto from 'node:crypto'
import path from 'node:path'
import type { WindowsIsolationAvailability } from './windowsIsolationProbe'

/**
 * Launcher failures. Each one also prints `plancia-win-launch: launcher 0x....` on stderr.
 * A shell can exit with the same number; that exit has no such line.
 * 0x5001 usage, 0x5002 token, 0x5003 job, 0x5004 process.
 */
export const LAUNCHER_USAGE = 0x5001
export const LAUNCHER_TOKEN = 0x5002
export const LAUNCHER_JOB = 0x5003
export const LAUNCHER_PROCESS = 0x5004

const BLOCKED_WIN32 = new Set([5, 1260, 4551])

/**
 * Authority 9 is the SECURITY_RESOURCE_MANAGER_AUTHORITY constant in winnt.h.
 * https://learn.microsoft.com/en-us/windows/win32/secauthz/sid-components does not
 * document S-1-9, and it does not say that applications may assign it.
 * Four random subauthorities make a collision negligible. S-1-5-100 is not used.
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

/** A local `X:\` path. UNC, `\\?\` and `\\.\` are rejected. */
export function absoluteWindowsPath(value: string): boolean {
  return /^[A-Za-z]:\\/.test(value)
}

export function windowsPowerShellCommand(systemRoot: string | undefined): string {
  const root = systemRoot && systemRoot.trim() ? systemRoot.trim().replace(/[\\/]+$/, '') : 'C:\\Windows'
  return path.win32.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

/**
 * CommandLineToArgvW escaping, the same shape as node-pty's argsToCommandLine.
 * An argument is also quoted when it contains `& | < > ^` or ends with a backslash,
 * so cmd.exe does not treat those as operators in the usual case.
 * cmd.exe still expands `%VAR%` inside quotes and does not treat `\"` as an escaped quote.
 * Do not pass untrusted arguments to cmd.
 */
function quoteWindowsArgument(arg: string): string {
  const quote = arg === '' || /[\s"&|<>^]/.test(arg) || arg.endsWith('\\')
  let result = quote ? '"' : ''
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
  return result + (quote ? '\\'.repeat(slashes * 2) + '"' : '\\'.repeat(slashes))
}

export function windowsCommandLine(file: string, args: readonly string[]): string {
  return [file, ...args].map(argument => quoteWindowsArgument(argument ?? '')).join(' ')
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
 * The argument string node-pty must receive as a string, not as an array.
 * node-pty appends a string command line unchanged. An array element that already
 * starts and ends with `"` is not quoted again, which splits a pwsh path in Program Files.
 */
export function helperPtyArguments(cwd: string, shell: string, args: readonly string[], sid: string): string | null {
  const argv = helperArguments(cwd, shell, args, sid)
  if (!argv) return null
  return argv.map(quoteWindowsArgument).join(' ')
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
