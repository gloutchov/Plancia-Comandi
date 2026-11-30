import crypto from 'node:crypto'
import path from 'node:path'
import type { WindowsIsolationAvailability } from './windowsIsolationProbe'
import { absoluteWindowsPath, projectWriteDirectoryProblem, unsafeWindowsPath } from './windowsPathPolicy'

/**
 * The ConPTY stdio-inherit trial inside ProcessContainer has not been run.
 * windows-2025 is Windows Server and does not prove that prototype, so project-write
 * stays on the batch 1 helper until this is set after a successful Windows trial.
 */
export const MXC_CONPTY_STDIO_PROVEN = false

export type WindowsWriteBackend = 'batch1' | 'mxc'

/** MXC only when the probe sees ProcessContainer and the ConPTY prototype is proven. Otherwise batch 1. */
export function selectWindowsWriteBackend(probe: WindowsIsolationAvailability | undefined, conptyPrototypeOk = MXC_CONPTY_STDIO_PROVEN): WindowsWriteBackend {
  if (conptyPrototypeOk && probe && !probe.timedOut && probe.mxcProcessContainer) return 'mxc'
  return 'batch1'
}

export { absoluteWindowsPath, projectWriteDirectoryProblem, sameWindowsPath, windowsPathsOverlap, type ProjectWriteRoots } from './windowsPathPolicy'

/**
 * Launcher failures. Each one also prints `plancia-win-launch: launcher 0x....` on stderr.
 * A shell can exit with the same number; that exit has no such line.
 * 0x5001 usage, 0x5002 token, 0x5003 job, 0x5004 process.
 */
export const LAUNCHER_USAGE = 0x5001
export const LAUNCHER_TOKEN = 0x5002
export const LAUNCHER_JOB = 0x5003
export const LAUNCHER_PROCESS = 0x5004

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

export function acceptedUserSid(sid: string): boolean {
  return /^S-1-(?:5|12)(?:-\d+)+$/.test(sid)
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

/** Production helper only. The smoke executable is not installed or packaged. */
export function helperSource(resourcesRoot: string, packaged: boolean): { exe: string, manifest: string } {
  if (packaged) {
    return {
      exe: path.win32.join(resourcesRoot, 'helpers', 'plancia-win-launch.exe'),
      manifest: path.win32.join(resourcesRoot, 'helpers', 'plancia-win-launch.exe.sha256'),
    }
  }
  return {
    exe: helperExecutable(resourcesRoot),
    manifest: path.win32.join(resourcesRoot, 'prebuilds', 'win32-x64', 'plancia-win-launch.exe.sha256'),
  }
}

/** Installed and development builds run the checked helper in place. Only the portable build copies it. */
export function windowsHelperPlacement(packaged: boolean, portableDirectory: string | undefined): 'resources' | 'portable' {
  return packaged && Boolean(portableDirectory) ? 'portable' : 'resources'
}

/** Registry entry for one session ACE. The id names the record, not a project copy. */
export function projectGrantRecord(localAppData: string, id: string): string | null {
  if (!absoluteWindowsPath(localAppData) || !/^[a-f0-9]{32}$/.test(id)) return null
  return path.win32.join(localAppData, 'Plancia Comandi', 'grants', `${id}.txt`)
}

export function parseGrantRecord(text: string): { sid: string, directory: string } | null {
  const [sidLine, directoryLine] = text.split(/\r?\n/)
  const sid = sidLine?.trim() ?? ''
  const directory = directoryLine?.trim() ?? ''
  if (!validWriteSid(sid) || !absoluteWindowsPath(directory) || unsafeWindowsPath(directory)) return null
  return { sid, directory }
}

export function localHelperPaths(localAppData: string): { directory: string } | null {
  if (!absoluteWindowsPath(localAppData)) return null
  return { directory: path.win32.join(localAppData, 'Plancia Comandi', 'helpers') }
}

/** The first line is 64 hex digits. A smoke name or a short digest is rejected. */
export function parseSha256Manifest(text: string): string | null {
  const match = /^([a-fA-F0-9]{64})(?:\s|$)/.exec(text.trim())
  return match ? match[1].toLowerCase() : null
}

export function sha256Hex(bytes: Buffer): string {
  return crypto.createHash('sha256').update(bytes).digest('hex')
}

/**
 * Copy the helper only when the bytes match the manifest. Returns null when the
 * manifest is missing, the hash differs, or the source is the smoke executable.
 */
export function helperInstallDecision(sourceName: string, sourceBytes: Buffer, manifestText: string, destinationBytes?: Buffer): 'copy' | 'keep' | null {
  if (/smoke/i.test(sourceName)) return null
  const expected = parseSha256Manifest(manifestText)
  if (!expected || sha256Hex(sourceBytes) !== expected) return null
  if (destinationBytes && sha256Hex(destinationBytes) === expected) return 'keep'
  return 'copy'
}

/**
 * icacls /grant adds one inheritable ACE for the synthetic SID.
 * It does not reset the DACL and it does not request elevation.
 */
export function icaclsGrantArguments(directory: string, sid: string): string[] | null {
  if (projectWriteDirectoryProblem(directory) === 'wildcard' || projectWriteDirectoryProblem(directory) === 'path') return null
  if (!absoluteWindowsPath(directory) || !validWriteSid(sid)) return null
  if (directory.includes('"')) return null
  return [directory, '/grant', `*${sid}:(OI)(CI)M`]
}

/** Removes the session SID from the granted project folder. It does not traverse. */
export function icaclsRemoveArguments(directory: string, sid: string): string[] | null {
  if (!absoluteWindowsPath(directory) || !validWriteSid(sid)) return null
  if (unsafeWindowsPath(directory) || directory.includes('"')) return null
  return [directory, '/remove', `*${sid}`]
}

/** Protected DACL: no inherited ACEs, only the current user and SYSTEM. */
export function helpersDaclArguments(directory: string, userSid: string): string[] | null {
  if (!absoluteWindowsPath(directory) || !acceptedUserSid(userSid)) return null
  if (unsafeWindowsPath(directory) || directory.includes('"')) return null
  return [directory, '/inheritance:r', '/grant:r', `*${userSid}:(OI)(CI)F`, '*S-1-5-18:(OI)(CI)F']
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
/** node-pty throws this from conpty.cc during the synchronous pty.connect call. */
export function helperBlockedCode(error: { message?: string } | null | undefined): 5 | 1260 | 4551 | null {
  const match = /Cannot create process, error code: (\d+)/.exec(error?.message ?? '')
  if (!match) return null
  const code = Number(match[1])
  if (code === 5 || code === 1260 || code === 4551) return code
  return null
}

export function helperBlocked(error: { message?: string } | null | undefined): boolean {
  return helperBlockedCode(error) !== null
}

/** Launcher failures after the shell was created. The helper defines 0x5001–0x5004. */
export function launcherFailureCode(exitCode: number): 'launcher-usage' | 'launcher-token' | 'launcher-job' | 'launcher-process' | null {
  if (exitCode === 0x5001) return 'launcher-usage'
  if (exitCode === 0x5002) return 'launcher-token'
  if (exitCode === 0x5003) return 'launcher-job'
  if (exitCode === 0x5004) return 'launcher-process'
  return null
}

export interface ProjectEntry {
  nlink: number
  reparse: boolean
}

export function rejectProjectEntry(entry: ProjectEntry): 'hardlink' | 'reparse' | null {
  if (entry.nlink > 1) return 'hardlink'
  if (entry.reparse) return 'reparse'
  return null
}
