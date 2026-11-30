import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  parseWindowsVersionQuery, perUserDockerExecutables, probeWithin, windowsRegExecutable,
  type WindowsIsolationAvailability, type WindowsIsolationFacts,
} from '../src/shared/windowsIsolationProbe'

const PROBE_TIMEOUT_MS = 1500

function query(systemRoot: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(windowsRegExecutable(systemRoot), args, {
      timeout: PROBE_TIMEOUT_MS, encoding: 'utf8', windowsHide: true,
    }, (error, stdout) => {
      if (error) reject(error)
      else resolve(stdout)
    })
  })
}

async function fileExists(file: string): Promise<boolean> {
  try {
    return (await fs.stat(file)).isFile()
  } catch {
    return false
  }
}

export async function readWindowsIsolationFacts(localAppData: string, systemRoot: string): Promise<WindowsIsolationFacts> {
  const versionKey = 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'
  const [buildText, ubrText, wslRegistered, processModelDll, dockerPerUser] = await Promise.all([
    query(systemRoot, ['query', versionKey, '/v', 'CurrentBuild']).catch(() => ''),
    query(systemRoot, ['query', versionKey, '/v', 'UBR']).catch(() => ''),
    query(systemRoot, ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss']).then(() => true, () => false),
    fileExists(path.join(systemRoot, 'System32', 'processmodel.dll')),
    Promise.all(perUserDockerExecutables(localAppData).map(fileExists)).then(found => found.some(Boolean)),
  ])
  const version = parseWindowsVersionQuery(buildText + ubrText)
  return {
    currentBuild: version.currentBuild,
    updateBuildRevision: version.updateBuildRevision,
    processModelDll,
    wslRegistered,
    dockerPerUser,
  }
}

export async function windowsIsolationAvailability(): Promise<WindowsIsolationAvailability | undefined> {
  if (process.platform !== 'win32') return undefined
  const localAppData = process.env.LOCALAPPDATA ?? path.join(process.env.USERPROFILE ?? '', 'AppData', 'Local')
  const systemRoot = process.env.SystemRoot ?? 'C:\\Windows'
  return probeWithin(readWindowsIsolationFacts(localAppData, systemRoot), PROBE_TIMEOUT_MS)
}
