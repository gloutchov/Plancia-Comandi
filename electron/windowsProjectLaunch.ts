import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { ProjectIsolationError } from './projectIsolationCommands'
import type { ProtectedLaunch } from './projectIsolation'
import type { ShellChoice } from '../src/shared/types'
import {
  absoluteWindowsPath, filterProjectWriteEnv, helperInstallDecision, helperPtyArguments,
  icaclsGrantArguments, localHelperPaths, readStoredSid, syntheticWriteSid,
} from '../src/shared/windowsProjectWrite'

async function readOptional(file: string): Promise<Buffer | undefined> {
  try {
    return await fs.readFile(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

async function installHelper(sourceExe: string, manifestPath: string, destination: string): Promise<void> {
  const sourceBytes = await readOptional(sourceExe)
  const manifest = await readOptional(manifestPath)
  if (!sourceBytes || !manifest) throw new ProjectIsolationError('helper-blocked')
  const destinationBytes = await readOptional(destination)
  const decision = helperInstallDecision(path.win32.basename(sourceExe), sourceBytes, manifest.toString('utf8'), destinationBytes)
  if (!decision) throw new ProjectIsolationError('helper-blocked')
  if (decision === 'keep') return
  await fs.mkdir(path.win32.dirname(destination), { recursive: true })
  const temporary = `${destination}.${process.pid}.tmp`
  await fs.writeFile(temporary, sourceBytes)
  await fs.rename(temporary, destination)
}

async function sessionSid(sidFile: string): Promise<string> {
  const existing = await readOptional(sidFile)
  const stored = existing ? readStoredSid(existing.toString('utf8')) : null
  if (stored) return stored
  const sid = syntheticWriteSid()
  await fs.mkdir(path.win32.dirname(sidFile), { recursive: true })
  await fs.writeFile(sidFile, `${sid}\n`, { mode: 0o600 })
  return sid
}

function runFile(file: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, timeout: 15000 }, error => {
      if (error) reject(error)
      else resolve()
    })
  })
}

/**
 * Copies the production helper under %LOCALAPPDATA% and adds one inheritable ACE
 * for the stored synthetic SID. The DACL is not replaced. A blocked helper does
 * not become a Standard session.
 */
export async function prepareWindowsProjectWrite(input: {
  cwd: string
  shell: ShellChoice
  env: Record<string, string>
  localAppData: string
  sourceExe: string
  sourceManifest: string
  systemRoot: string
}): Promise<ProtectedLaunch> {
  if (!absoluteWindowsPath(input.cwd) || !absoluteWindowsPath(input.shell.command)) {
    throw new ProjectIsolationError('bad-cwd')
  }
  const installed = localHelperPaths(input.localAppData)
  if (!installed) throw new ProjectIsolationError('helper-blocked')
  await installHelper(input.sourceExe, input.sourceManifest, installed.exe)
  const sid = await sessionSid(installed.sidFile)
  const grant = icaclsGrantArguments(input.cwd, sid)
  const grantTemp = icaclsGrantArguments(path.win32.join(input.cwd, '.plancia-tmp'), sid)
  if (!grant || !grantTemp) throw new ProjectIsolationError('project-protection-failed')
  const icacls = path.win32.join(input.systemRoot, 'System32', 'icacls.exe')
  try {
    await runFile(icacls, grant)
    await fs.mkdir(path.win32.join(input.cwd, '.plancia-tmp'), { recursive: true })
    await runFile(icacls, grantTemp)
  } catch {
    throw new ProjectIsolationError('project-protection-failed')
  }
  const windowsCommandLine = helperPtyArguments(input.cwd, input.shell.command, input.shell.args, sid)
  if (!windowsCommandLine) throw new ProjectIsolationError('project-protection-failed')
  return {
    mode: 'project-write',
    command: installed.exe,
    args: [],
    windowsCommandLine,
    directory: input.cwd,
    env: filterProjectWriteEnv(input.env, path.win32.join(input.cwd, '.plancia-tmp')),
    release: async () => {},
  }
}
