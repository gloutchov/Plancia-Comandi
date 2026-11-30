import { describe, expect, it } from 'vitest'
import type { WindowsIsolationAvailability } from './windowsIsolationProbe'
import {
  absoluteWindowsPath, filterProjectWriteEnv, helperArguments, helperBlocked, helperExecutable,
  helperInstallDecision, helperPtyArguments, helperSource, helpersDaclArguments, icaclsGrantArguments, icaclsRemoveArguments, localHelperPaths,
  projectWriteDirectoryProblem,
  parseGrantRecord, parseSha256Manifest, projectGrantRecord, projectWriteReady, rejectProjectEntry, selectWindowsWriteBackend, sha256Hex,
  syntheticWriteSid, validWriteSid, windowsCommandLine, windowsHelperPlacement, windowsPowerShellCommand,
} from './windowsProjectWrite'

function probe(overrides: Partial<WindowsIsolationAvailability> = {}): WindowsIsolationAvailability {
  return {
    build: 26100,
    updateBuildRevision: 12000,
    mxcProcessContainer: true,
    wslRegistered: false,
    dockerPerUser: false,
    timedOut: false,
    levels: { projectWrite: false, isolated: false },
    ...overrides,
  }
}

describe('Windows project-write policy', () => {
  it('filters Windows environment keys without regard to case', () => {
    const env = filterProjectWriteEnv({
      Path: 'C:\\Windows', dyld_insert: 'no', Ld_Preload: 'no', ssh_auth_sock: 'sock',
      Electron_Run_As_Node: '1', Tmp: 'C:\\Old',
    }, 'D:\\copy\\tmp')
    expect(env.Path).toBe('C:\\Windows')
    expect(env.TEMP).toBe('D:\\copy\\tmp')
    expect(env.TMP).toBe('D:\\copy\\tmp')
    expect(env.Tmp).toBeUndefined()
    expect(env.dyld_insert).toBeUndefined()
    expect(env.Ld_Preload).toBeUndefined()
    expect(env.ssh_auth_sock).toBeUndefined()
  })

  it('stays on batch 1 until a ConPTY prototype is proven', () => {
    const ready = probe({ build: 26300, updateBuildRevision: 9974, mxcProcessContainer: true })
    expect(selectWindowsWriteBackend(ready)).toBe('batch1')
    expect(selectWindowsWriteBackend(ready, true)).toBe('mxc')
    expect(selectWindowsWriteBackend({ ...ready, timedOut: true }, true)).toBe('batch1')
    expect(selectWindowsWriteBackend(undefined, true)).toBe('batch1')
  })

  it('offers the profile only when the probe was read and the helper exists', () => {
    expect(projectWriteReady(undefined, true, true)).toBe(false)
    expect(projectWriteReady(probe(), true, true)).toBe(true)
    expect(projectWriteReady(probe(), false, true)).toBe(false)
    expect(projectWriteReady(probe({ timedOut: true }), true, true)).toBe(false)
    expect(projectWriteReady(probe({ build: null }), true, true)).toBe(false)
    expect(projectWriteReady(probe(), true, false)).toBe(false)
  })

  it('quotes like Windows and refuses a relative shell or directory', () => {
    expect(windowsCommandLine('C:\\Windows\\System32\\cmd.exe', ['/d', '/c', 'echo', 'a\\"b', 'D:\\copia\\'])).toContain('"D:\\copia\\\\"')
    expect(windowsCommandLine('C:\\tool.exe', ['a\\"b'])).toBe('C:\\tool.exe "a\\\\\\"b"')
    expect(windowsCommandLine('C:\\Windows\\System32\\cmd.exe', ['/c', 'a&b|c<d>e'])).toContain('"a&b|c<d>e"')
    const sid = syntheticWriteSid()
    expect(validWriteSid(sid)).toBe(true)
    expect(validWriteSid('S-1-5-100-1')).toBe(false)
    expect(helperArguments('copy', 'C:\\Windows\\System32\\cmd.exe', [], sid)).toBeNull()
    expect(helperArguments('D:\\copy', 'powershell.exe', [], sid)).toBeNull()
    expect(helperArguments('D:\\copy', 'C:\\Windows\\System32\\cmd.exe', ['/d'], sid)?.slice(0, 7)).toEqual([
      '--sid', sid, '--cwd', 'D:\\copy', '--shell', 'C:\\Windows\\System32\\cmd.exe', '--command-line',
    ])
    expect(helperExecutable('C:\\app')).toMatch(/prebuilds\\win32-x64\\plancia-win-launch\.exe$/)
    expect(absoluteWindowsPath(windowsPowerShellCommand('D:\\Win'))).toBe(true)
    expect(absoluteWindowsPath('\\\\server\\share')).toBe(false)
    expect(absoluteWindowsPath('\\\\?\\C:\\Windows')).toBe(false)
    expect(absoluteWindowsPath('C:relative')).toBe(false)
    expect(windowsPowerShellCommand(undefined)).toBe('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')
    const shell = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe'
    const inner = windowsCommandLine(shell, ['-NoLogo', '-Command', 'a b'])
    expect(inner).toBe('"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -NoLogo -Command "a b"')
    const ptyArgs = helperPtyArguments('D:\\copy', shell, ['-NoLogo', '-Command', 'a b'], sid)
    expect(ptyArgs).toContain('--command-line "\\"C:\\Program Files\\PowerShell\\7\\pwsh.exe\\" -NoLogo -Command \\"a b\\""')
    expect(ptyArgs?.includes('--shell "C:\\Program Files\\PowerShell\\7\\pwsh.exe"')).toBe(true)
  })

  it('installs only the production helper and adds one ACE without resetting the DACL', () => {
    const bytes = Buffer.from('plancia-helper')
    const digest = sha256Hex(bytes)
    expect(parseSha256Manifest(`${digest}\n`)).toBe(digest)
    expect(parseSha256Manifest('abc')).toBeNull()
    expect(helperInstallDecision('plancia-win-launch.exe', bytes, `${digest}\n`)).toBe('copy')
    expect(helperInstallDecision('plancia-win-launch.exe', bytes, `${digest}\n`, bytes)).toBe('keep')
    expect(helperInstallDecision('plancia-win-launch-smoke.exe', bytes, `${digest}\n`)).toBeNull()
    expect(helperInstallDecision('plancia-win-launch.exe', bytes, `${'a'.repeat(64)}\n`)).toBeNull()
    expect(helperSource('C:\\app', true).exe).toBe('C:\\app\\helpers\\plancia-win-launch.exe')
    expect(localHelperPaths('C:\\Users\\me\\AppData\\Local')?.directory).toMatch(/Plancia Comandi\\helpers$/)
    expect(localHelperPaths('relative')).toBeNull()
    expect(localHelperPaths('C:\\Users\\me\\AppData\\Local')).not.toHaveProperty('exe')
    const sid = syntheticWriteSid()
    const grantId = 'a'.repeat(32)
    expect(projectGrantRecord('C:\\Users\\me\\AppData\\Local', grantId)).toMatch(/grants\\a{32}\.txt$/)
    expect(projectGrantRecord('C:\\Users\\me\\AppData\\Local', 'abcd1234')).toBeNull()
    const grant = icaclsGrantArguments('D:\\project', sid)
    expect(grant).toEqual(['D:\\project', '/grant', `*${sid}:(OI)(CI)M`])
    expect(grant?.join(' ')).not.toMatch(/\/reset|\/T|admin/i)
    expect(icaclsGrantArguments('D:\\project', 'S-1-5-32-544')).toBeNull()
    expect(icaclsGrantArguments('D:\\work\\*', sid)).toBeNull()
    expect(icaclsGrantArguments('D:\\Progetti\\città', sid)?.[0]).toBe('D:\\Progetti\\città')
    expect(icaclsRemoveArguments('D:\\project', sid)).toEqual(['D:\\project', '/remove', `*${sid}`])
    expect(windowsHelperPlacement(true, 'D:\\portable')).toBe('portable')
    expect(windowsHelperPlacement(true, undefined)).toBe('resources')
    expect(windowsHelperPlacement(false, 'D:\\portable')).toBe('resources')
    expect(parseGrantRecord(`${sid}\r\nD:\\copy\r\n`)).toEqual({ sid, directory: 'D:\\copy' })
    const roots = {
      userProfile: 'C:\\Users\\me', appData: 'C:\\Users\\me\\AppData\\Roaming',
      localAppData: 'C:\\Users\\me\\AppData\\Local', systemRoot: 'C:\\Windows',
      programFiles: ['C:\\Program Files', 'C:\\Program Files (x86)'],
      installDir: 'C:\\Users\\me\\AppData\\Local\\Programs\\Plancia Comandi',
      helpersDir: 'C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers',
    }
    expect(projectWriteDirectoryProblem('C:\\', roots)).toBe('volume-root')
    expect(projectWriteDirectoryProblem('C:\\Users', roots)).toBe('profile')
    expect(projectWriteDirectoryProblem('C:\\Users\\me', roots)).toBe('profile')
    expect(projectWriteDirectoryProblem('C:\\Users\\me\\Projects\\app', roots)).toBeNull()
    expect(projectWriteDirectoryProblem('C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers', roots)).toBe('helpers')
    expect(projectWriteDirectoryProblem('C:\\Windows\\System32', roots)).toBe('windows')
    expect(projectWriteDirectoryProblem('C:\\Program Files\\Git', roots)).toBe('program-files')
    expect(projectWriteDirectoryProblem('D:\\work\\*', roots)).toBe('wildcard')
    expect(helpersDaclArguments('C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers', 'S-1-5-21-1-2-3-1001')).toContain('/inheritance:r')
    expect(helpersDaclArguments('D:\\helpers', 'S-1-12-1-2-3-4-5')).toContain('/inheritance:r')
    expect(helpersDaclArguments('D:\\helpers', 'S-1-9-1-2-3-4')).toBeNull()
    expect(projectWriteDirectoryProblem('C:\\ProgramData\\Vendor', { ...roots, sensitiveDirs: ['C:\\ProgramData', 'C:\\Users\\Public', 'C:\\Users\\me\\AppData\\LocalLow', 'C:\\Users\\me\\.ssh'] })).toBe('sensitive')
  })

  it('reads the Win32 code from node-pty and does not treat a generic error as a block', () => {
    expect(helperBlocked(new Error('Cannot create process, error code: 5'))).toBe(true)
    expect(helperBlocked(new Error('Cannot create process, error code: 1260'))).toBe(true)
    expect(helperBlocked(new Error('Cannot create process, error code: 4551'))).toBe(true)
    expect(helperBlocked(new Error('Cannot create process, error code: 2'))).toBe(false)
    expect(helperBlocked(Object.assign(new Error('UNKNOWN'), { code: 'UNKNOWN' }))).toBe(false)
  })

  it('rejects an extra hard link and a reparse point whose target is not inside the copy', () => {
    expect(rejectProjectEntry({ nlink: 2, reparse: false })).toBe('hardlink')
    expect(rejectProjectEntry({ nlink: 1, reparse: true })).toBe('reparse')
    expect(rejectProjectEntry({ nlink: 1, reparse: false })).toBeNull()
  })
})
