import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { projectIsolationSupported } from '../../electron/projectIsolationCommands'
import {
  interpretWindowsIsolation, parseWindowsVersionQuery, probeWithin, windowsRegExecutable, type WindowsIsolationFacts,
} from './windowsIsolationProbe'

describe('Windows isolation availability', () => {
  it('keeps isolated environment off on Windows', () => {
    expect(projectIsolationSupported('win32', 'x64')).toBe(false)
    expect(projectIsolationSupported('darwin', 'arm64')).toBe(true)
    const availability = interpretWindowsIsolation({ currentBuild: '26100', updateBuildRevision: 12000 })
    expect(availability.levels).toEqual({ projectWrite: false, isolated: false })
    expect(availability.build).toBe(26100)
    expect(availability.timedOut).toBe(false)
  })

  it('reads CurrentBuild and UBR from reg query text', () => {
    const text = [
      'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion',
      '    CurrentBuild    REG_SZ    26100',
      '    UBR    REG_DWORD    0x2ee0',
    ].join('\r\n')
    expect(parseWindowsVersionQuery(text)).toEqual({ currentBuild: '26100', updateBuildRevision: 0x2ee0 })
    expect(parseWindowsVersionQuery('UBR    REG_DWORD    12000')).toEqual({
      currentBuild: null, updateBuildRevision: 12000,
    })
  })

  it('marks a deadline separately from a host that was read and has no build', async () => {
    const hung = new Promise<WindowsIsolationFacts>(() => {})
    const timedOut = await probeWithin(hung, 20)
    expect(timedOut.timedOut).toBe(true)
    expect(timedOut.build).toBeNull()
    expect(timedOut.levels).toEqual({ projectWrite: false, isolated: false })
    const absent = interpretWindowsIsolation({ currentBuild: null, updateBuildRevision: null })
    expect(absent.timedOut).toBe(false)
    expect(absent.build).toBeNull()
  })

  it('calls System32 reg.exe from SystemRoot, never a bare name', () => {
    expect(windowsRegExecutable(undefined)).toBe(path.win32.join('C:\\Windows', 'System32', 'reg.exe'))
    expect(windowsRegExecutable('   ')).toBe(path.win32.join('C:\\Windows', 'System32', 'reg.exe'))
    expect(windowsRegExecutable('D:\\Win')).toBe(path.win32.join('D:\\Win', 'System32', 'reg.exe'))
    expect(windowsRegExecutable('D:\\Win').endsWith('reg.exe')).toBe(true)
    expect(path.win32.basename(windowsRegExecutable('D:\\Win'))).not.toBe(windowsRegExecutable('D:\\Win'))
  })
})
