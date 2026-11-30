import { execFile } from 'node:child_process'
import {
  parseWindowsVersionQuery, probeWithin, windowsRegExecutable,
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

/** CurrentBuild and UBR only. Project-write uses this read; MXC, WSL and Docker are not probed. */
export async function readWindowsIsolationFacts(systemRoot: string): Promise<WindowsIsolationFacts> {
  const versionKey = 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'
  const [buildText, ubrText] = await Promise.all([
    query(systemRoot, ['query', versionKey, '/v', 'CurrentBuild']).catch(() => ''),
    query(systemRoot, ['query', versionKey, '/v', 'UBR']).catch(() => ''),
  ])
  return parseWindowsVersionQuery(buildText + ubrText)
}

export async function windowsIsolationAvailability(): Promise<WindowsIsolationAvailability | undefined> {
  if (process.platform !== 'win32') return undefined
  const systemRoot = process.env.SystemRoot ?? 'C:\\Windows'
  return probeWithin(readWindowsIsolationFacts(systemRoot), PROBE_TIMEOUT_MS)
}
