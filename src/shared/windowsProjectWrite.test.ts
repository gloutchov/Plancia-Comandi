import { describe, expect, it } from 'vitest'
import type { WindowsIsolationAvailability } from './windowsIsolationProbe'
import {
  filterProjectWriteEnv, helperArguments, helperBlocked, helperExecutable, projectWriteReady, rejectProjectEntry,
} from './windowsProjectWrite'

function probe(overrides: Partial<WindowsIsolationAvailability> = {}): WindowsIsolationAvailability {
  return {
    build: 26300,
    updateBuildRevision: 9974,
    mxcProcessContainer: true,
    wslRegistered: false,
    dockerPerUser: false,
    timedOut: false,
    levels: { projectWrite: false, isolated: false },
    ...overrides,
  }
}

describe('Windows project-write policy', () => {
  it('filters the environment like Seatbelt and pins TEMP and TMP', () => {
    const env = filterProjectWriteEnv({
      PATH: 'C:\\Windows', DYLD_INSERT_LIBRARIES: 'no', LD_PRELOAD: 'no', SSH_AUTH_SOCK: 'sock',
      ELECTRON_RUN_AS_NODE: '1', TEMP: 'C:\\Temp', empty: undefined,
    }, 'D:\\copy\\tmp')
    expect(env.PATH).toBe('C:\\Windows')
    expect(env.TEMP).toBe('D:\\copy\\tmp')
    expect(env.TMP).toBe('D:\\copy\\tmp')
    expect(env.DYLD_INSERT_LIBRARIES).toBeUndefined()
    expect(env.LD_PRELOAD).toBeUndefined()
    expect(env.SSH_AUTH_SOCK).toBeUndefined()
    expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined()
  })

  it('offers the profile only when the probe was read and the helper exists', () => {
    expect(projectWriteReady(probe(), true, true)).toBe(true)
    expect(projectWriteReady(probe(), false, true)).toBe(false)
    expect(projectWriteReady(probe({ timedOut: true }), true, true)).toBe(false)
    expect(projectWriteReady(probe({ build: null }), true, true)).toBe(false)
    expect(projectWriteReady(probe(), true, false)).toBe(false)
    expect(projectWriteReady(undefined, true, true)).toBe(false)
  })

  it('builds helper arguments and treats an access failure as a blocked helper', () => {
    expect(helperExecutable('app')).toMatch(/prebuilds\\win32-x64\\plancia-win-launch\.exe$/)
    expect(helperArguments('D:\\copy', 'C:\\Windows\\System32\\cmd.exe', ['/d'])).toEqual([
      '--cwd', 'D:\\copy', '--shell', 'C:\\Windows\\System32\\cmd.exe', '--',
      'C:\\Windows\\System32\\cmd.exe', '/d',
    ])
    expect(helperBlocked({ name: 'Error', code: 'EACCES' } as NodeJS.ErrnoException)).toBe(true)
    expect(helperBlocked({ name: 'Error', errno: 5 } as NodeJS.ErrnoException)).toBe(true)
    expect(helperBlocked({ name: 'Error', code: 'ENOENT' } as NodeJS.ErrnoException)).toBe(false)
  })

  it('rejects an extra hard link and a reparse point that leaves the copy', () => {
    expect(rejectProjectEntry({ nlink: 2, reparse: false, targetInside: null })).toBe('hardlink')
    expect(rejectProjectEntry({ nlink: 1, reparse: true, targetInside: false })).toBe('reparse')
    expect(rejectProjectEntry({ nlink: 1, reparse: true, targetInside: true })).toBeNull()
    expect(rejectProjectEntry({ nlink: 1, reparse: false, targetInside: null })).toBeNull()
  })
})
