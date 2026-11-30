import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { projectIsolationSupported } from '../../electron/projectIsolationCommands'
import {
  interpretWindowsIsolation, parseWindowsVersionQuery, perUserDockerExecutables, windowsBuildMeetsMxc,
  windowsRegExecutable,
} from './windowsIsolationProbe'

describe('Windows isolation availability', () => {
  it('keeps protected profiles off on Windows', () => {
    expect(projectIsolationSupported('win32', 'x64')).toBe(false)
    expect(projectIsolationSupported('darwin', 'arm64')).toBe(true)
    const availability = interpretWindowsIsolation({
      currentBuild: '26300', updateBuildRevision: 9974, processModelDll: true, wslRegistered: false, dockerPerUser: false,
    })
    expect(availability.levels).toEqual({ projectWrite: false, isolated: false })
    expect(availability.mxcProcessContainer).toBe(true)
    expect(availability.wslRegistered).toBe(false)
  })

  it('requires the published build and processmodel.dll before reporting MXC', () => {
    expect(windowsBuildMeetsMxc(26300, 9550)).toBe(true)
    expect(windowsBuildMeetsMxc(26300, 9549)).toBe(false)
    expect(windowsBuildMeetsMxc(26100, 9278)).toBe(true)
    expect(windowsBuildMeetsMxc(26200, 9278)).toBe(true)
    expect(windowsBuildMeetsMxc(27000, 99999)).toBe(false)
    expect(windowsBuildMeetsMxc(null, 9974)).toBe(false)
    expect(interpretWindowsIsolation({
      currentBuild: '26300', updateBuildRevision: 9974, processModelDll: false, wslRegistered: true, dockerPerUser: true,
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

  it('uses the documented per-user Docker Desktop CLI', () => {
    const files = perUserDockerExecutables(path.join('C:', 'Users', 'Fixture', 'AppData', 'Local'))
    expect(files).toEqual([
      path.win32.join('C:', 'Users', 'Fixture', 'AppData', 'Local', 'Programs', 'DockerDesktop', 'resources', 'bin', 'docker.exe'),
    ])
    expect(files.some(file => file.includes('Program Files'))).toBe(false)
  })

  it('calls System32 reg.exe from SystemRoot, never a bare name', () => {
    expect(windowsRegExecutable(undefined)).toBe(path.win32.join('C:\\Windows', 'System32', 'reg.exe'))
    expect(windowsRegExecutable('   ')).toBe(path.win32.join('C:\\Windows', 'System32', 'reg.exe'))
    expect(windowsRegExecutable('D:\\Win')).toBe(path.win32.join('D:\\Win', 'System32', 'reg.exe'))
    expect(windowsRegExecutable('D:\\Win').endsWith('reg.exe')).toBe(true)
    expect(path.win32.basename(windowsRegExecutable('D:\\Win'))).not.toBe(windowsRegExecutable('D:\\Win'))
  })
})
