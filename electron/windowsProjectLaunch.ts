import { execFile } from 'node:child_process'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { reportDiagnostic } from './diagnostics'
import { ProjectIsolationError } from './projectIsolationCommands'
import type { ProtectedLaunch } from './projectIsolation'
import type { ShellChoice } from '../src/shared/types'
import {
  absoluteWindowsPath, filterProjectWriteEnv, helperInstallDecision, helperPtyArguments,
  helperAceArguments, helpersDaclArguments, localHelperPaths,
  parseGrantRecord, parseSha256Manifest, projectGrantRecord, projectWriteDirectoryProblem, rejectProjectEntry,
  sameWindowsPath, sha256Hex, syntheticWriteSid, type ProjectWriteRoots,
} from '../src/shared/windowsProjectWrite'

const TREE_LIMIT = 20_000

export interface LaunchStat {
  isDirectory: boolean
  isSymbolicLink: boolean
  /**
   * Set only from FILE_ATTRIBUTE_REPARSE_POINT or a recall attribute, not from
   * isSymbolicLink. Node's lstat does not report that bit for a volume mount
   * point or an OneDrive placeholder.
   */
  isReparsePoint?: boolean
  nlink: number
}

export interface WindowsLaunchIo {
  readFile(file: string): Promise<Buffer | undefined>
  mkdir(dir: string): Promise<void>
  writeFile(file: string, data: Buffer): Promise<void>
  lstat(file: string): Promise<LaunchStat | undefined>
  realpath(file: string): Promise<string>
  readdir(dir: string): Promise<string[]>
  /** Paths whose Windows attributes are reparse or recall. The exe is the verified helper. */
  listAttributeReparse(root: string, exe?: string, sha256?: string, place?: 'resources' | 'portable'): Promise<Set<string>>
  execFile(file: string, args: string[]): Promise<void>
  remove(file: string): Promise<void>
  userSid(): Promise<string>
}

/** Grant files whose session is still open. Startup cleanup must not touch them. */
const activeGrantRecords = new Set<string>()

function missing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT'
}

function timedOut(error: unknown): boolean {
  const failure = error as { code?: string, killed?: boolean }
  return failure.code === 'ETIMEDOUT' || failure.killed === true
}

/** Exit 2 is `error.code` from execFile. `status` is not the process exit code. */
export function classifyScanExit(error: { code?: unknown, status?: unknown } | null): 'ok' | 'too-large' | 'blocked' | 'failed' {
  if (!error) return 'ok'
  const code = error.code
  if (code === 2 || code === '2') return 'too-large'
  if (code === 5 || code === 1260 || code === 4551 || code === '5' || code === '1260' || code === '4551') return 'blocked'
  if (code === 'EACCES' || code === 'EPERM' || code === 'ENOENT' || code === 'UNKNOWN') return 'blocked'
  return 'failed'
}

export function parseScanOutput(stdout: string): Set<string> {
  return new Set(stdout.split(/\r?\n/).map(line => line.split('\t').slice(1).join('\t').trim()).filter(Boolean).map(file => path.win32.normalize(file).toLowerCase()))
}

/**
 * libuv does not map policy blocks such as 1260. Node then reports `spawn UNKNOWN`.
 * That covers AppLocker and App Control, so the text names both and keeps the SHA-256.
 * `place` selects the helper folder: installed and development use resources, portable uses LocalAppData.
 */
function blockedScanError(code: unknown, sha256: string, place: 'resources' | 'portable'): ProjectIsolationError {
  const numeric = code === 'EACCES' || code === 'EPERM' ? 5 : code === 'UNKNOWN' ? 1260 : Number(code)
  if (numeric === 5 || numeric === 1260 || numeric === 4551) {
    return new ProjectIsolationError('helper-blocked', `helper-blocked:${numeric}:${sha256}:${place}`)
  }
  return new ProjectIsolationError('helper-blocked')
}

/** Runs only a helper whose bytes were just checked. A blocked start stays helper-blocked. */
export async function scanAttributeReparse(helperExe: string, root: string, sha256: string, run?: (file: string, args: string[]) => Promise<{ error: { code?: unknown, status?: unknown } | null, stdout: string }>, place: 'resources' | 'portable' = 'resources'): Promise<Set<string>> {
  const executed = run
    ? await run(helperExe, ['--scan-reparse', root])
    : await new Promise<{ error: { code?: unknown, status?: unknown } | null, stdout: string }>((resolve) => {
      execFile(helperExe, ['--scan-reparse', root], { windowsHide: true, timeout: 20000, encoding: 'utf8' }, (error, stdout) => {
        resolve({ error, stdout: String(stdout ?? '') })
      })
    })
  const kind = classifyScanExit(executed.error)
  if (kind === 'too-large') throw new ProjectIsolationError('project-tree-too-large')
  if (kind === 'blocked') throw blockedScanError(executed.error?.code, sha256, place)
  if (kind === 'failed') throw new ProjectIsolationError('project-protection-failed')
  return parseScanOutput(executed.stdout)
}

export function realWindowsLaunchIo(): WindowsLaunchIo {
  return {
    async readFile(file) {
      try { return await fs.readFile(file) } catch (error) {
        if (missing(error)) return undefined
        throw error
      }
    },
    async mkdir(dir) { await fs.mkdir(dir, { recursive: true }) },
    async writeFile(file, data) { await fs.writeFile(file, data, { flag: 'wx' }) },
    async lstat(file) {
      try {
        const info = await fs.lstat(file)
        return {
          isDirectory: info.isDirectory(),
          isSymbolicLink: info.isSymbolicLink(),
          isReparsePoint: false,
          nlink: info.nlink,
        }
      } catch (error) {
        if (missing(error)) return undefined
        throw error
      }
    },
    realpath(file) { return fs.realpath(file) },
    readdir(dir) { return fs.readdir(dir) },
    async listAttributeReparse(root, exe, sha256, place = 'resources') {
      if (process.platform !== 'win32') return new Set()
      if (!exe || !sha256) throw new ProjectIsolationError('helper-blocked')
      await requireHelperHash(this, exe, sha256)
      return scanAttributeReparse(exe, root, sha256, undefined, place)
    },
    execFile(file, args) {
      return new Promise((resolve, reject) => {
        execFile(file, args, { windowsHide: true, timeout: 15000, encoding: 'utf8' }, (error, stdout, stderr) => {
          if (!error) { resolve(); return }
          const failure = error as NodeJS.ErrnoException & { stdout?: string, stderr?: string, status?: number }
          failure.stdout = typeof stdout === 'string' ? stdout : ''
          failure.stderr = typeof stderr === 'string' ? stderr : ''
          if (typeof failure.code === 'number') failure.status = failure.code
          reject(failure)
        })
      })
    },
    async remove(file) { await fs.rm(file, { force: true }) },
    async userSid() {
      const systemRoot = process.env.SystemRoot || 'C:\\Windows'
      const output = await new Promise<string>((resolve, reject) => {
        execFile(path.win32.join(systemRoot, 'System32', 'whoami.exe'), ['/user', '/fo', 'csv', '/nh'], {
          windowsHide: true, timeout: 5000, encoding: 'utf8',
        }, (error, stdout) => error ? reject(error) : resolve(stdout))
      })
      const match = /S-1-(?:5|12)(?:-\d+)+/.exec(output)
      if (!match) throw new ProjectIsolationError('project-protection-failed')
      return match[0]
    },
  }
}

async function installHelper(io: WindowsLaunchIo, sourceExe: string, manifestPath: string, directory: string): Promise<{ exe: string, sha256: string }> {
  const sourceBytes = await io.readFile(sourceExe)
  const manifest = await io.readFile(manifestPath)
  if (!sourceBytes || !manifest) throw new ProjectIsolationError('helper-blocked')
  const decision = helperInstallDecision(path.win32.basename(sourceExe), sourceBytes, manifest.toString('utf8'))
  if (!decision) throw new ProjectIsolationError('helper-blocked')
  const sha256 = sha256Hex(sourceBytes)
  const exe = path.win32.join(directory, `plancia-win-launch-${sha256.slice(0, 8)}.exe`)
  const existing = await io.readFile(exe)
  if (existing && sha256Hex(existing) === sha256) return { exe, sha256 }
  await io.mkdir(directory)
  try {
    await io.writeFile(exe, sourceBytes)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new ProjectIsolationError('helper-blocked')
    const raced = await io.readFile(exe)
    if (!raced || sha256Hex(raced) !== sha256) throw new ProjectIsolationError('helper-blocked')
  }
  return { exe, sha256 }
}

async function verifiedHelper(io: WindowsLaunchIo, sourceExe: string, manifestPath: string): Promise<{ exe: string, sha256: string }> {
  const sourceBytes = await io.readFile(sourceExe)
  const manifest = await io.readFile(manifestPath)
  if (!sourceBytes || !manifest) throw new ProjectIsolationError('helper-blocked')
  if (!helperInstallDecision(path.win32.basename(sourceExe), sourceBytes, manifest.toString('utf8'))) {
    throw new ProjectIsolationError('helper-blocked')
  }
  return { exe: sourceExe, sha256: sha256Hex(sourceBytes) }
}

/**
 * lstat walk only. It does not start the helper. A junction is a symbolic link
 * to Node, so it is not entered. PowerShell -Recurse is not used.
 */
async function rejectLinkedEntries(io: WindowsLaunchIo, root: string): Promise<void> {
  const pending = [root]
  let seen = 0
  while (pending.length > 0) {
    const dir = pending.pop()!
    for (const name of await io.readdir(dir)) {
      if (++seen > TREE_LIMIT) throw new ProjectIsolationError('project-tree-too-large')
      const file = path.win32.join(dir, name)
      const info = await io.lstat(file)
      if (!info) continue
      const reparse = info.isSymbolicLink || info.isReparsePoint === true
      const reason = rejectProjectEntry({ nlink: info.nlink, reparse })
      if (reason === 'hardlink') throw new ProjectIsolationError('project-hardlink')
      if (reason === 'reparse') throw new ProjectIsolationError('project-reparse')
      if (info.isDirectory && !info.isSymbolicLink) pending.push(file)
    }
  }
}

/** Reread the helper bytes. Every spawn, scan, grant and removal starts here. */
async function requireHelperHash(io: WindowsLaunchIo, exe: string, sha256: string): Promise<void> {
  const bytes = await io.readFile(exe)
  if (!bytes || sha256Hex(bytes) !== sha256) throw new ProjectIsolationError('helper-blocked')
}

/** --scan-reparse of a helper whose SHA-256 was already checked, then checked again. */
async function rejectAttributeReparse(io: WindowsLaunchIo, root: string, helper: { exe: string, sha256: string }, place: 'resources' | 'portable'): Promise<void> {
  await requireHelperHash(io, helper.exe, helper.sha256)
  const extra = await io.listAttributeReparse(root, helper.exe, helper.sha256, place)
  if (extra.size > 0) throw new ProjectIsolationError('project-reparse')
}

async function rejectTree(io: WindowsLaunchIo, root: string, helper: { exe: string, sha256: string }, place: 'resources' | 'portable'): Promise<void> {
  await rejectLinkedEntries(io, root)
  await rejectAttributeReparse(io, root, helper, place)
}

function textOf(value: unknown): string {
  return Buffer.isBuffer(value) ? value.toString('utf8') : String(value ?? '')
}

/** Drive, slash, UNC, root-relative and DOMAIN\\name forms become placeholders. */
export function redactDiagnosticLine(line: string): string {
  return line
    .replace(/[A-Za-z]:[\\/][^:\r\n]*/g, '<path>')
    .replace(/(?:\\\\|\/\/)[^:\r\n\s]+/g, '<path>')
    .replace(/(?:^|\s)[\\/][^:\s]*/g, ' <path>')
    .replace(/\b[^\\\s:][^\\\s:]*\\[^\\\s:]+/g, '<account>')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
}

/** Exit code plus the first stderr line, then stdout if stderr is empty. */
export function protectionFailureDetail(error: unknown): string {
  const failure = error as { status?: unknown, code?: unknown, stderr?: unknown, stdout?: unknown }
  const status = typeof failure.status === 'number' ? failure.status : typeof failure.code === 'number' ? failure.code : 1
  const stderr = textOf(failure.stderr)
  const stdout = textOf(failure.stdout)
  const first = [...stderr.split(/\r?\n/), ...stdout.split(/\r?\n/)].map(line => line.trim()).find(Boolean) ?? ''
  return `project-protection-failed:${status}:${redactDiagnosticLine(first).slice(0, 160)}`
}

async function grant(io: WindowsLaunchIo, file: string, args: string[]): Promise<void> {
  try {
    await io.execFile(file, args)
  } catch (error) {
    if (timedOut(error)) throw new ProjectIsolationError('project-acl-timeout')
    throw new ProjectIsolationError('project-protection-failed', protectionFailureDetail(error))
  }
}

async function runHelper(io: WindowsLaunchIo, exe: string, sha256: string, args: string[]): Promise<void> {
  await requireHelperHash(io, exe, sha256)
  await grant(io, exe, args)
}

async function portableHelper(io: WindowsLaunchIo, sourceExe: string, manifestPath: string, localAppData: string, icacls: string): Promise<{ exe: string, sha256: string }> {
  const installed = localHelperPaths(localAppData)
  if (!installed) throw new ProjectIsolationError('helper-blocked')
  await io.mkdir(installed.directory)
  const userSid = await io.userSid()
  const protect = helpersDaclArguments(installed.directory, userSid)
  if (!protect) throw new ProjectIsolationError('project-protection-failed')
  await grant(io, icacls, protect)
  return installHelper(io, sourceExe, manifestPath, installed.directory)
}

/**
 * Grants one session SID on the chosen folder itself. The scan runs before
 * the helper edits the DACL. release removes that ACE; a grant record lets the
 * next startup finish a close that did not. The folder is not copied.
 */
export async function prepareWindowsProjectWrite(input: {
  cwd: string
  shell: ShellChoice
  env: Record<string, string>
  localAppData: string
  sourceExe: string
  sourceManifest: string
  systemRoot: string
  roots?: ProjectWriteRoots
  placement?: 'resources' | 'portable'
}, io: WindowsLaunchIo = realWindowsLaunchIo()): Promise<ProtectedLaunch> {
  if (projectWriteDirectoryProblem(input.cwd) === 'wildcard' || !absoluteWindowsPath(input.cwd) || !absoluteWindowsPath(input.shell.command)) {
    throw new ProjectIsolationError('bad-cwd')
  }
  const real = await io.realpath(input.cwd).catch(() => { throw new ProjectIsolationError('bad-cwd') })
  const info = await io.lstat(real)
  if (!info?.isDirectory || info.isSymbolicLink || info.isReparsePoint) throw new ProjectIsolationError('bad-cwd')
  if (projectWriteDirectoryProblem(real, input.roots ?? {})) throw new ProjectIsolationError('bad-cwd')
  // Hard links and junctions are visible to lstat and do not require the helper.
  // --scan-reparse runs only after the SHA-256 check, on the verified exe.
  await rejectLinkedEntries(io, real)
  const icacls = path.win32.join(input.systemRoot, 'System32', 'icacls.exe')
  const helperPlace = input.placement === 'portable' ? 'portable' : 'resources'
  const helper = helperPlace === 'portable'
    ? await portableHelper(io, input.sourceExe, input.sourceManifest, input.localAppData, icacls)
    : await verifiedHelper(io, input.sourceExe, input.sourceManifest)
  await rejectAttributeReparse(io, real, helper, helperPlace)
  const sid = syntheticWriteSid()
  const temp = path.win32.join(real, '.plancia-tmp')
  let record = ''
  let started = false
  try {
    const grantsDir = path.win32.join(input.localAppData, 'Plancia Comandi', 'grants')
    await io.mkdir(grantsDir)
    for (let attempt = 0; attempt < 3 && !record; attempt++) {
      const candidate = projectGrantRecord(input.localAppData, crypto.randomBytes(16).toString('hex'))
      if (!candidate) throw new ProjectIsolationError('project-protection-failed')
      activeGrantRecords.add(candidate)
      try {
        await io.writeFile(candidate, Buffer.from(`${sid}\r\n${real}\r\n`, 'utf8'))
        record = candidate
      } catch (error) {
        activeGrantRecords.delete(candidate)
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      }
    }
    if (!record) throw new ProjectIsolationError('project-protection-failed')
    const projectGrant = helperAceArguments('grant', real, sid)
    if (!projectGrant) throw new ProjectIsolationError('project-protection-failed')
    await requireHelperHash(io, helper.exe, helper.sha256)
    started = true
    await grant(io, helper.exe, projectGrant)
    await rejectTree(io, real, helper, helperPlace)
    const tempInfo = await io.lstat(temp)
    if (tempInfo && (tempInfo.isSymbolicLink || tempInfo.isReparsePoint || !tempInfo.isDirectory)) {
      throw new ProjectIsolationError('project-reparse')
    }
    if (!tempInfo) await io.mkdir(temp)
    const windowsCommandLine = helperPtyArguments(real, input.shell.command, input.shell.args, sid)
    if (!windowsCommandLine) throw new ProjectIsolationError('project-protection-failed')
    return {
      mode: 'project-write',
      command: helper.exe,
      args: [],
      windowsCommandLine,
      helperSha: helper.sha256,
      helperPlace,
      directory: real,
      env: filterProjectWriteEnv(input.env, temp),
      confirmHelper: () => {
        try { return sha256Hex(readFileSync(helper.exe)) === helper.sha256 } catch { return false }
      },
      release: async () => {
        try {
          const remove = helperAceArguments('remove', real, sid)
          if (!remove) {
            reportDiagnostic('project-isolation-cleanup-failed', Object.assign(new Error('ace'), { code: 'EINVAL' }))
            return
          }
          try {
            await runHelper(io, helper.exe, helper.sha256, remove)
            await io.remove(record)
          } catch (error) {
            reportDiagnostic('project-isolation-cleanup-failed', error)
          }
        } finally {
          activeGrantRecords.delete(record)
        }
      },
    }
  } catch (error) {
    let removed = !started
    if (started) {
      const remove = helperAceArguments('remove', real, sid)
      if (remove) {
        try {
          await runHelper(io, helper.exe, helper.sha256, remove)
          removed = true
        } catch (cleanup) {
          reportDiagnostic('project-isolation-cleanup-failed', cleanup)
          removed = false
        }
      }
    }
    if (removed && record) await io.remove(record).catch(() => undefined)
    if (record) activeGrantRecords.delete(record)
    throw error
  }
}

/**
 * Removes ACEs left in the grants registry. Each record is independent.
 * The verified helper runs only when realpath still names that recorded folder.
 * Records held by a live session are left alone.
 */
export async function recoverWindowsProjectGrants(localAppData: string, helperExe: string, helperManifest: string, io: WindowsLaunchIo = realWindowsLaunchIo()): Promise<void> {
  if (!absoluteWindowsPath(localAppData)) return
  const manifestBytes = await io.readFile(helperManifest)
  const expected = manifestBytes ? parseSha256Manifest(manifestBytes.toString('utf8')) : null
  if (!expected) return
  const grants = path.win32.join(localAppData, 'Plancia Comandi', 'grants')
  const names = await io.readdir(grants).catch(() => [] as string[])
  for (const name of names) {
    if (!name.endsWith('.txt')) continue
    const recordPath = path.win32.join(grants, name)
    if (activeGrantRecords.has(recordPath)) continue
    try {
      const bytes = await io.readFile(recordPath)
      const record = bytes ? parseGrantRecord(bytes.toString('utf8')) : null
      if (!record) continue
      let resolved: string
      try { resolved = await io.realpath(record.directory) } catch (error) {
        if (missing(error)) await io.remove(recordPath)
        continue
      }
      if (!sameWindowsPath(resolved, record.directory)) continue
      const remove = helperAceArguments('remove', resolved, record.sid)
      if (!remove) continue
      await runHelper(io, helperExe, expected, remove)
      await io.remove(recordPath)
    } catch {
      // This record stays for the next startup. The others still run.
    }
  }
}
