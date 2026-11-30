import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  interpretWindowsIsolation, parseWindowsVersionQuery, perUserDockerExecutables,
  type WindowsIsolationAvailability, type WindowsIsolationFacts,
} from '../src/shared/windowsIsolationProbe'

function query(args: string[]): string {
  return execFileSync('reg.exe', args, {
    timeout: 3000, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
  })
}

export function readWindowsIsolationFacts(localAppData: string, systemRoot: string): WindowsIsolationFacts {
  const key = 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'
  let text = ''
  try {
    text = query(['query', key, '/v', 'CurrentBuild']) + query(['query', key, '/v', 'UBR'])
  } catch {
    text = ''
  }
  const version = parseWindowsVersionQuery(text)
  let wslReady = false
  try {
    query(['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss'])
    wslReady = true
  } catch {
    wslReady = false
  }
  const dockerPerUser = perUserDockerExecutables(localAppData).some(file => {
    try { return fs.statSync(file).isFile() } catch { return false }
  })
  let processModelDll = false
  try {
    processModelDll = fs.statSync(path.join(systemRoot, 'System32', 'processmodel.dll')).isFile()
  } catch {
    processModelDll = false
  }
  return {
    currentBuild: version.currentBuild,
    updateBuildRevision: version.updateBuildRevision,
    processModelDll,
    wslReady,
    dockerPerUser,
  }
}

export function windowsIsolationAvailability(): WindowsIsolationAvailability | undefined {
  if (process.platform !== 'win32') return undefined
  try {
    const localAppData = process.env.LOCALAPPDATA ?? path.join(process.env.USERPROFILE ?? '', 'AppData', 'Local')
    const systemRoot = process.env.SystemRoot ?? 'C:\\Windows'
    return interpretWindowsIsolation(readWindowsIsolationFacts(localAppData, systemRoot))
  } catch {
    return undefined
  }
}
