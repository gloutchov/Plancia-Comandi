import { execFile } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { ProjectIsolationError } from './projectIsolationCommands'
import type { ProtectedLaunch } from './projectIsolation'
import type { ShellChoice } from '../src/shared/types'
import {
  absoluteWindowsPath, filterProjectWriteEnv, helperInstallDecision, helperPtyArguments,
  helpersDaclArguments, icaclsGrantArguments, icaclsRemoveArguments, localHelperPaths,
  parseGrantRecord, projectWorkPaths, projectWriteDirectoryProblem, rejectProjectEntry,
  sha256Hex, syntheticWriteSid, type ProjectWriteRoots,
} from '../src/shared/windowsProjectWrite'

const TREE_LIMIT = 20_000

export interface LaunchStat {
  isDirectory: boolean
  isSymbolicLink: boolean
  /** OneDrive placeholders, volume mount points and other reparse points that are not links. */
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
  /** Full names of reparse points, including those Node does not report as links. */
  listReparse(root: string): Promise<Set<string>>
  execFile(file: string, args: string[]): Promise<void>
  remove(file: string): Promise<void>
  removeTree(dir: string): Promise<void>
  userSid(): Promise<string>
}

function missing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT'
}

function timedOut(error: unknown): boolean {
  const failure = error as { code?: string, killed?: boolean }
  return failure.code === 'ETIMEDOUT' || failure.killed === true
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
          isReparsePoint: info.isSymbolicLink(),
          nlink: info.nlink,
        }
      } catch (error) {
        if (missing(error)) return undefined
        throw error
      }
    },
    realpath(file) { return fs.realpath(file) },
    readdir(dir) { return fs.readdir(dir) },
    async listReparse(root) {
      if (process.platform !== 'win32') return new Set()
      const powershell = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
      const script = [
        "$ErrorActionPreference='Stop'",
        '$n=0',
        'Get-ChildItem -LiteralPath $env:PLANCIA_TREE -Force -Recurse | ForEach-Object {',
        '  $n++',
        '  if ($n -gt 20000) { Write-Output PLANCIA_TOO_MANY; exit 2 }',
        '  if (($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { $_.FullName }',
        '}',
      ].join('\n')
      return new Promise((resolve, reject) => {
        execFile(powershell, ['-NoProfile', '-Command', script], {
          windowsHide: true, timeout: 20000, encoding: 'utf8',
          env: { ...process.env, PLANCIA_TREE: root },
        }, (error, stdout) => {
          if (String(stdout).includes('PLANCIA_TOO_MANY')) {
            reject(new ProjectIsolationError('project-tree-too-large'))
            return
          }
          if (error) {
            reject(new ProjectIsolationError('project-protection-failed'))
            return
          }
          resolve(new Set(String(stdout).split(/\r?\n/).map(line => path.win32.normalize(line.trim()).toLowerCase()).filter(Boolean)))
        })
      })
    },
    execFile(file, args) {
      return new Promise((resolve, reject) => {
        execFile(file, args, { windowsHide: true, timeout: 15000 }, error => error ? reject(error) : resolve())
      })
    },
    async remove(file) { await fs.rm(file, { force: true }) },
    async removeTree(dir) { await fs.rm(dir, { recursive: true, force: true }) },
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

/** Copies regular files only. An inward link is not recreated; an outward one aborts the copy. */
async function copyRegularTree(io: WindowsLaunchIo, source: string, dest: string): Promise<void> {
  await io.mkdir(dest)
  const base = path.win32.normalize(source).toLowerCase()
  const pending = [{ from: source, to: dest }]
  let seen = 0
  while (pending.length > 0) {
    const current = pending.pop()!
    for (const name of await io.readdir(current.from)) {
      if (++seen > TREE_LIMIT) throw new ProjectIsolationError('project-tree-too-large')
      const from = path.win32.join(current.from, name)
      const info = await io.lstat(from)
      if (!info) continue
      if (info.nlink > 1) throw new ProjectIsolationError('project-hardlink')
      if ((info.isReparsePoint === true && !info.isSymbolicLink) || info.isSymbolicLink) {
        let targetInside: boolean | null = null
        if (info.isSymbolicLink) {
          try {
            const target = path.win32.normalize(await io.realpath(from)).toLowerCase()
            targetInside = target === base || target.startsWith(base + '\\')
          } catch { targetInside = null }
        }
        const reason = rejectProjectEntry({ nlink: info.nlink, reparse: true, targetInside: info.isSymbolicLink ? targetInside : null })
        if (reason === 'hardlink') throw new ProjectIsolationError('project-hardlink')
        if (reason === 'reparse') throw new ProjectIsolationError('project-reparse')
        continue
      }
      const to = path.win32.join(current.to, name)
      if (info.isDirectory) {
        await io.mkdir(to)
        pending.push({ from, to })
      } else {
        const data = await io.readFile(from)
        if (!data) throw new ProjectIsolationError('project-protection-failed')
        await io.writeFile(to, data)
      }
    }
  }
}

async function rejectTree(io: WindowsLaunchIo, root: string): Promise<void> {
  const listed = await io.listReparse(root)
  const pending = [root]
  let seen = 0
  const base = path.win32.normalize(root).toLowerCase()
  while (pending.length > 0) {
    const dir = pending.pop()!
    for (const name of await io.readdir(dir)) {
      if (++seen > TREE_LIMIT) throw new ProjectIsolationError('project-tree-too-large')
      const file = path.win32.join(dir, name)
      const info = await io.lstat(file)
      if (!info) continue
      const listedReparse = listed.has(path.win32.normalize(file).toLowerCase())
      if ((info.isReparsePoint === true || listedReparse) && !info.isSymbolicLink) {
        throw new ProjectIsolationError('project-reparse')
      }
      const reparse = info.isSymbolicLink
      let targetInside: boolean | null = null
      if (reparse) {
        try {
          const target = path.win32.normalize(await io.realpath(file)).toLowerCase()
          targetInside = target === base || target.startsWith(base + '\\')
        } catch { targetInside = null }
      }
      const reason = rejectProjectEntry({ nlink: info.nlink, reparse, targetInside })
      if (reason === 'hardlink') throw new ProjectIsolationError('project-hardlink')
      if (reason === 'reparse') throw new ProjectIsolationError('project-reparse')
      if (info.isDirectory && !reparse) pending.push(file)
    }
  }
}

async function grant(io: WindowsLaunchIo, icacls: string, args: string[]): Promise<void> {
  try {
    await io.execFile(icacls, args)
  } catch (error) {
    if (timedOut(error)) throw new ProjectIsolationError('project-acl-timeout')
    throw new ProjectIsolationError('project-protection-failed')
  }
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
 * Copies the chosen folder into an unprotected work directory, then grants the
 * session SID on that copy only. The original folder is not modified. release
 * removes the ACE; a grant record lets the next startup finish a failed close.
 * Results stay in the copy and are not written back.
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
  await rejectTree(io, real)
  const icacls = path.win32.join(input.systemRoot, 'System32', 'icacls.exe')
  const helper = input.placement === 'portable'
    ? await portableHelper(io, input.sourceExe, input.sourceManifest, input.localAppData, icacls)
    : await verifiedHelper(io, input.sourceExe, input.sourceManifest)
  const paths = projectWorkPaths(input.localAppData, crypto.randomBytes(4).toString('hex'))
  if (!paths) throw new ProjectIsolationError('project-protection-failed')
  const sid = syntheticWriteSid()
  const temp = path.win32.join(paths.directory, '.plancia-tmp')
  let granted = false
  try {
    await copyRegularTree(io, real, paths.directory)
    await io.mkdir(path.win32.dirname(paths.record))
    await io.writeFile(paths.record, Buffer.from(`${sid}\r\n${paths.directory}\r\n`, 'utf8'))
    const projectGrant = icaclsGrantArguments(paths.directory, sid)
    if (!projectGrant) throw new ProjectIsolationError('project-protection-failed')
    await grant(io, icacls, projectGrant)
    granted = true
    await io.mkdir(temp)
    const windowsCommandLine = helperPtyArguments(paths.directory, input.shell.command, input.shell.args, sid)
    if (!windowsCommandLine) throw new ProjectIsolationError('project-protection-failed')
    return {
      mode: 'project-write',
      command: helper.exe,
      args: [],
      windowsCommandLine,
      helperSha: helper.sha256,
      directory: paths.directory,
      env: filterProjectWriteEnv(input.env, temp),
      release: async () => {
        const remove = icaclsRemoveArguments(paths.directory, sid)
        if (!remove) return
        await io.execFile(icacls, remove)
        await io.remove(paths.record)
      },
    }
  } catch (error) {
    if (granted) {
      const remove = icaclsRemoveArguments(paths.directory, sid)
      if (remove) await io.execFile(icacls, remove).catch(() => undefined)
    }
    await io.remove(paths.record).catch(() => undefined)
    await io.removeTree(paths.directory).catch(() => undefined)
    throw error
  }
}

/** Removes ACEs left behind when a session did not finish release. The work copy itself stays. */
export async function recoverWindowsProjectGrants(localAppData: string, systemRoot: string, io: WindowsLaunchIo = realWindowsLaunchIo()): Promise<void> {
  if (!absoluteWindowsPath(localAppData)) return
  const grants = path.win32.join(localAppData, 'Plancia Comandi', 'grants')
  const names = await io.readdir(grants).catch(() => [] as string[])
  const icacls = path.win32.join(systemRoot, 'System32', 'icacls.exe')
  for (const name of names) {
    if (!name.endsWith('.txt')) continue
    const recordPath = path.win32.join(grants, name)
    const bytes = await io.readFile(recordPath)
    const record = bytes ? parseGrantRecord(bytes.toString('utf8')) : null
    if (!record) continue
    const remove = icaclsRemoveArguments(record.directory, record.sid)
    if (!remove) continue
    await io.execFile(icacls, remove)
    await io.remove(recordPath)
  }
}
