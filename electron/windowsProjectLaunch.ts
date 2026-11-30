import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { ProjectIsolationError } from './projectIsolationCommands'
import type { ProtectedLaunch } from './projectIsolation'
import type { ShellChoice } from '../src/shared/types'
import {
  absoluteWindowsPath, filterProjectWriteEnv, helperInstallDecision, helperPtyArguments,
  helpersDaclArguments, icaclsGrantArguments, localHelperPaths, projectWriteDirectoryProblem,
  readStoredSid, rejectProjectEntry, sha256Hex, syntheticWriteSid, type ProjectWriteRoots,
} from '../src/shared/windowsProjectWrite'

const TREE_LIMIT = 20_000

export interface LaunchStat {
  isDirectory: boolean
  isSymbolicLink: boolean
  nlink: number
}

export interface WindowsLaunchIo {
  readFile(file: string): Promise<Buffer | undefined>
  mkdir(dir: string): Promise<void>
  writeFile(file: string, data: Buffer): Promise<void>
  lstat(file: string): Promise<LaunchStat | undefined>
  realpath(file: string): Promise<string>
  readdir(dir: string): Promise<string[]>
  execFile(file: string, args: string[]): Promise<void>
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
        return { isDirectory: info.isDirectory(), isSymbolicLink: info.isSymbolicLink(), nlink: info.nlink }
      } catch (error) {
        if (missing(error)) return undefined
        throw error
      }
    },
    realpath(file) { return fs.realpath(file) },
    readdir(dir) { return fs.readdir(dir) },
    execFile(file, args) {
      return new Promise((resolve, reject) => {
        execFile(file, args, { windowsHide: true, timeout: 15000 }, error => error ? reject(error) : resolve())
      })
    },
    async userSid() {
      const systemRoot = process.env.SystemRoot || 'C:\\Windows'
      const output = await new Promise<string>((resolve, reject) => {
        execFile(path.win32.join(systemRoot, 'System32', 'whoami.exe'), ['/user', '/fo', 'csv', '/nh'], {
          windowsHide: true, timeout: 5000, encoding: 'utf8',
        }, (error, stdout) => error ? reject(error) : resolve(stdout))
      })
      const match = /S-1-5(?:-\d+)+/.exec(output)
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

async function sessionSid(io: WindowsLaunchIo, sidFile: string): Promise<string> {
  const existing = await io.readFile(sidFile)
  const stored = existing ? readStoredSid(existing.toString('utf8')) : null
  if (stored) return stored
  const sid = syntheticWriteSid()
  await io.mkdir(path.win32.dirname(sidFile))
  try {
    await io.writeFile(sidFile, Buffer.from(`${sid}\n`, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new ProjectIsolationError('project-protection-failed')
    const again = await io.readFile(sidFile)
    const raced = again ? readStoredSid(again.toString('utf8')) : null
    if (!raced) throw new ProjectIsolationError('project-protection-failed')
    return raced
  }
  return sid
}

async function rejectTree(io: WindowsLaunchIo, root: string): Promise<void> {
  const pending = [root]
  let seen = 0
  while (pending.length > 0) {
    const dir = pending.pop()!
    for (const name of await io.readdir(dir)) {
      if (++seen > TREE_LIMIT) throw new ProjectIsolationError('project-protection-failed')
      const file = path.win32.join(dir, name)
      const info = await io.lstat(file)
      if (!info) continue
      let targetInside: boolean | null = null
      if (info.isSymbolicLink) {
        try {
          const target = path.win32.normalize(await io.realpath(file)).toLowerCase()
          const base = path.win32.normalize(root).toLowerCase()
          targetInside = target === base || target.startsWith(base + '\\')
        } catch { targetInside = null }
      }
      if (rejectProjectEntry({ nlink: info.nlink, reparse: info.isSymbolicLink, targetInside: info.isSymbolicLink ? targetInside : null })) {
        throw new ProjectIsolationError('project-protection-failed')
      }
      if (info.isDirectory && !info.isSymbolicLink) pending.push(file)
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

/**
 * Copies the production helper under %LOCALAPPDATA%, protects that directory,
 * checks the chosen tree, then adds one inheritable ACE. The DACL of the
 * project is not replaced. A blocked helper does not become a Standard session.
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
}, io: WindowsLaunchIo = realWindowsLaunchIo()): Promise<ProtectedLaunch> {
  if (projectWriteDirectoryProblem(input.cwd) === 'wildcard' || !absoluteWindowsPath(input.cwd) || !absoluteWindowsPath(input.shell.command)) {
    throw new ProjectIsolationError('bad-cwd')
  }
  const real = await io.realpath(input.cwd).catch(() => { throw new ProjectIsolationError('bad-cwd') })
  const info = await io.lstat(real)
  if (!info?.isDirectory || info.isSymbolicLink) throw new ProjectIsolationError('bad-cwd')
  if (projectWriteDirectoryProblem(real, input.roots ?? {})) throw new ProjectIsolationError('bad-cwd')
  await rejectTree(io, real)
  const temp = path.win32.join(real, '.plancia-tmp')
  const tempInfo = await io.lstat(temp)
  if (tempInfo?.isSymbolicLink) throw new ProjectIsolationError('project-protection-failed')
  const installed = localHelperPaths(input.localAppData)
  if (!installed) throw new ProjectIsolationError('helper-blocked')
  await io.mkdir(installed.directory)
  const userSid = await io.userSid()
  const protect = helpersDaclArguments(installed.directory, userSid)
  if (!protect) throw new ProjectIsolationError('project-protection-failed')
  const icacls = path.win32.join(input.systemRoot, 'System32', 'icacls.exe')
  await grant(io, icacls, protect)
  const helper = await installHelper(io, input.sourceExe, input.sourceManifest, installed.directory)
  const sid = await sessionSid(io, installed.sidFile)
  const projectGrant = icaclsGrantArguments(real, sid)
  const tempGrant = icaclsGrantArguments(temp, sid)
  if (!projectGrant || !tempGrant) throw new ProjectIsolationError('project-protection-failed')
  await grant(io, icacls, projectGrant)
  if (!tempInfo) await io.mkdir(temp)
  const created = await io.lstat(temp)
  if (!created?.isDirectory || created.isSymbolicLink) throw new ProjectIsolationError('project-protection-failed')
  await grant(io, icacls, tempGrant)
  const windowsCommandLine = helperPtyArguments(real, input.shell.command, input.shell.args, sid)
  if (!windowsCommandLine) throw new ProjectIsolationError('project-protection-failed')
  return {
    mode: 'project-write',
    command: helper.exe,
    args: [],
    windowsCommandLine,
    helperSha: helper.sha256,
    directory: real,
    env: filterProjectWriteEnv(input.env, temp),
    release: async () => {},
  }
}
