import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { projectIsolationSupported } from '../../electron/projectIsolationCommands'
import {
  interpretWindowsIsolation, parseWindowsVersionQuery, perUserDockerExecutables, windowsBuildMeetsMxc,
} from './windowsIsolationProbe'

describe('Windows isolation availability', () => {
  it('keeps protected profiles off on Windows', () => {
    expect(projectIsolationSupported('win32', 'x64')).toBe(false)
    expect(projectIsolationSupported('darwin', 'arm64')).toBe(true)
    const availability = interpretWindowsIsolation({
      currentBuild: '26300', updateBuildRevision: 9974, processModelDll: true, wslReady: false, dockerPerUser: false,
    })
    expect(availability.levels).toEqual({ projectWrite: false, isolated: false })
    expect(availability.mxcProcessContainer).toBe(true)
    expect(availability.wsl).toBe(false)
  })

  it('requires the published build and processmodel.dll before reporting MXC', () => {
    expect(windowsBuildMeetsMxc(26300, 9550)).toBe(true)
    expect(windowsBuildMeetsMxc(26300, 9549)).toBe(false)
    expect(windowsBuildMeetsMxc(26100, 9278)).toBe(true)
    expect(windowsBuildMeetsMxc(27000, 99999)).toBe(false)
    expect(windowsBuildMeetsMxc(null, 9974)).toBe(false)
    expect(interpretWindowsIsolation({
      currentBuild: '26300', updateBuildRevision: 9974, processModelDll: false, wslReady: true, dockerPerUser: true,
    }).mxcProcessContainer).toBe(false)
  })

  it('reads CurrentBuild and UBR from reg query text', () => {
    const text = [
      'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion',
      '    CurrentBuild    REG_SZ    26300',
      '    UBR    REG_DWORD    0x26f6',
    ].join('\r\n')
    expect(parseWindowsVersionQuery(text)).toEqual({ currentBuild: '26300', updateBuildRevision: 0x26f6 })
    expect(parseWindowsVersionQuery('UBR    REG_DWORD    9974')).toEqual({
      currentBuild: null, updateBuildRevision: 9974,
    })
  })

  it('looks only at per-user Docker executables', () => {
    const files = perUserDockerExecutables(path.join('C:', 'Users', 'Fixture', 'AppData', 'Local'))
    expect(files.some(file => file.includes(`${path.sep}Docker${path.sep}resources${path.sep}bin${path.sep}docker.exe`))).toBe(true)
    expect(files.some(file => file.includes('Program Files'))).toBe(false)
  })
})
