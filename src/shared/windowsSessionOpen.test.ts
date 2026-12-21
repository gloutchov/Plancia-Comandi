import { afterEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { SessionManager } from '../../electron/sessions'
import { prepareWindowsProjectWrite } from '../../electron/windowsProjectLaunch'
import { SettingsStore } from '../../electron/settings'
import { APP_CONFIG_DEFAULTS } from './appConfig'

// These tests simulate Windows even on macOS and must not spawn a real process probe.
vi.mock('../../electron/children', () => ({ listActiveParents: vi.fn(async () => new Set<number>()) }))

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!

afterEach(() => {
  Object.defineProperty(process, 'platform', platform)
})

function manager(spawn: ReturnType<typeof vi.fn>, prepare: typeof prepareWindowsProjectWrite) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-win-open-'))
  const settings = new SettingsStore(root, { userData: path.join(root, 'profile'), appData: root, maxBytes: 262_144 })
  const session = new SessionManager({
    getWindow: () => null,
    settings,
    shells: [{ id: 'cmd', labelKey: 'shellCmd', command: 'C:\\Windows\\System32\\cmd.exe', args: ['/d'] }],
    home: 'C:\\Users\\me',
    notify: () => undefined,
    maxWriteChars: 200_000,
    statusPatternLimits: APP_CONFIG_DEFAULTS.statusPatterns,
    childPollingLimits: APP_CONFIG_DEFAULTS.childPolling,
    sessionLimits: APP_CONFIG_DEFAULTS.sessions,
    processSnapshotLimits: APP_CONFIG_DEFAULTS.processSnapshot,
    windowsProjectWrite: {
      localAppData: 'C:\\Users\\me\\AppData\\Local',
      sourceExe: 'C:\\source\\plancia-win-launch.exe',
      sourceManifest: 'C:\\source\\plancia-win-launch.exe.sha256',
      systemRoot: 'C:\\Windows',
      roots: { userProfile: 'C:\\Users\\me' },
      prepare,
    },
  }, { spawn } as unknown as typeof import('node-pty'))
  return { session, root }
}

describe('Windows project-write session open', () => {
  it('does not open a Standard session when the helper is blocked or the mode is isolated', async () => {
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' })
    vi.spyOn(fs.promises, 'realpath').mockImplementation(async (value) => String(value))
    const spawn = vi.fn(() => { throw new Error('Cannot create process, error code: 1260') })
    let root = ''
    const prepare = vi.fn(async () => ({
      mode: 'project-write' as const,
      command: 'C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers\\plancia-win-launch-aaaaaaaa.exe',
      args: [],
      windowsCommandLine: '--sid S-1-9-1-2-3-4 --command-line cmd',
      helperSha: 'a'.repeat(64),
      directory: root,
      env: {},
      release: async () => undefined,
    }))
    const created = manager(spawn, prepare as unknown as typeof prepareWindowsProjectWrite)
    root = created.root
    const session = created.session
    try {
      const mismatch = await session.open({
        mode: 'project-write', cwd: 'D:\\work\\app', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\other',
      })
      expect(mismatch).toEqual({ ok: false, error: 'project-acl-consent' })
      expect(spawn).not.toHaveBeenCalled()
      const blocked = await session.open({
        mode: 'project-write', cwd: 'D:\\work\\app', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\work\\app',
      })
      expect(blocked).toEqual({ ok: false, error: `helper-blocked:1260:${'a'.repeat(64)}:resources` })
      expect(session.list()).toEqual([])
      expect(spawn).toHaveBeenCalledOnce()
      prepare.mockImplementation(async () => ({
        mode: 'project-write' as const,
        command: 'C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers\\plancia-win-launch-aaaaaaaa.exe',
        args: [],
        windowsCommandLine: '--sid S-1-9-1-2-3-4 --command-line cmd',
        helperSha: 'a'.repeat(64),
        directory: root,
        env: {},
        confirmHelper: () => false,
        release: async () => undefined,
      }))
      const stale = await session.open({
        mode: 'project-write', cwd: 'D:\\work\\app', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\work\\app',
      })
      expect(stale).toEqual({ ok: false, error: 'helper-blocked' })
      expect(spawn).toHaveBeenCalledOnce()
      const isolated = await session.open({ mode: 'isolated', cwd: 'D:\\work\\app', shellId: 'cmd' })
      expect(isolated).toEqual({ ok: false, error: 'project-isolation-unavailable' })
      expect(spawn).toHaveBeenCalledOnce()
      expect(prepare).toHaveBeenCalledTimes(2)
    } finally {
      session.dispose()
      fs.rmSync(root, { recursive: true, force: true })
      vi.restoreAllMocks()
    }
  })

  it('refuses a project-write folder that overlaps a live one', async () => {
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' })
    vi.spyOn(fs.promises, 'realpath').mockImplementation(async (value) => String(value))
    const spawn = vi.fn(() => ({ pid: 4, onData() {}, onExit() {}, kill() {} }))
    let root = ''
    const prepare = vi.fn(async () => ({
      mode: 'project-write' as const,
      command: 'C:\\Windows\\System32\\cmd.exe',
      args: [],
      windowsCommandLine: '--sid S-1-9-1-2-3-4 --command-line cmd',
      helperSha: 'b'.repeat(64),
      directory: 'D:\\proj',
      env: {},
      release: async () => undefined,
    }))
    const created = manager(spawn, prepare as unknown as typeof prepareWindowsProjectWrite)
    root = created.root
    const session = created.session
    vi.spyOn(fs, 'existsSync').mockReturnValue(true)
    vi.spyOn(fs, 'statSync').mockReturnValue({ isDirectory: () => true } as fs.Stats)
    try {
      const opened = await session.open({
        mode: 'project-write', cwd: 'D:\\proj', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\proj',
      })
      expect(opened.ok).toBe(true)
      const nested = await session.open({
        mode: 'project-write', cwd: 'D:\\proj\\src', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\proj\\src',
      })
      expect(nested).toEqual({ ok: false, error: 'project-overlap' })
      expect(prepare).toHaveBeenCalledOnce()
    } finally {
      session.dispose()
      fs.rmSync(root, { recursive: true, force: true })
      vi.restoreAllMocks()
    }
  })

  it('reserves a folder before the scan so a nested open cannot pass too', async () => {
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' })
    vi.spyOn(fs.promises, 'realpath').mockImplementation(async (value) => String(value))
    vi.spyOn(fs, 'existsSync').mockReturnValue(true)
    vi.spyOn(fs, 'statSync').mockReturnValue({ isDirectory: () => true } as fs.Stats)
    let releasePrepare: () => void = () => undefined
    const gate = new Promise<void>(resolve => { releasePrepare = resolve })
    const spawn = vi.fn(() => ({ pid: 4, onData() {}, onExit() {}, kill() {} }))
    let root = ''
    const prepare = vi.fn(async () => {
      await gate
      return {
        mode: 'project-write' as const,
        command: 'C:\\Windows\\System32\\cmd.exe',
        args: [],
        windowsCommandLine: '--sid S-1-9-1-2-3-4 --command-line cmd',
        helperSha: 'b'.repeat(64),
        directory: 'D:\\proj',
        env: {},
        release: async () => undefined,
      }
    })
    const created = manager(spawn, prepare as unknown as typeof prepareWindowsProjectWrite)
    root = created.root
    const session = created.session
    try {
      const first = session.open({
        mode: 'project-write', cwd: 'D:\\proj', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\proj',
      })
      const second = session.open({
        mode: 'project-write', cwd: 'D:\\proj\\src', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\proj\\src',
      })
      const nested = await second
      expect(nested).toEqual({ ok: false, error: 'project-overlap' })
      expect(prepare).toHaveBeenCalledOnce()
      releasePrepare()
      await first
    } finally {
      session.dispose()
      fs.rmSync(root, { recursive: true, force: true })
      vi.restoreAllMocks()
    }
  })

  it('releases the folder reservation after prepare fails', async () => {
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' })
    vi.spyOn(fs.promises, 'realpath').mockImplementation(async (value) => String(value))
    vi.spyOn(fs, 'existsSync').mockReturnValue(true)
    vi.spyOn(fs, 'statSync').mockReturnValue({ isDirectory: () => true } as fs.Stats)
    const spawn = vi.fn(() => ({ pid: 4, onData() {}, onExit() {}, kill() {} }))
    let root = ''
    let attempts = 0
    const prepare = vi.fn(async () => {
      attempts += 1
      if (attempts === 1) throw Object.assign(new Error('project-protection-failed'), { code: 'project-protection-failed' })
      return {
        mode: 'project-write' as const,
        command: 'C:\\Windows\\System32\\cmd.exe',
        args: [],
        windowsCommandLine: '--sid S-1-9-1-2-3-4 --command-line cmd',
        helperSha: 'b'.repeat(64),
        directory: 'D:\\proj',
        env: {},
        release: async () => undefined,
      }
    })
    const created = manager(spawn, prepare as unknown as typeof prepareWindowsProjectWrite)
    root = created.root
    const session = created.session
    try {
      const failed = await session.open({
        mode: 'project-write', cwd: 'D:\\proj', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\proj',
      })
      expect(failed.ok).toBe(false)
      const again = await session.open({
        mode: 'project-write', cwd: 'D:\\proj\\src', shellId: 'cmd',
        aclConsent: true, aclConsentPath: 'D:\\proj\\src',
      })
      expect(again.ok).toBe(true)
      expect(prepare).toHaveBeenCalledTimes(2)
    } finally {
      session.dispose()
      fs.rmSync(root, { recursive: true, force: true })
      vi.restoreAllMocks()
    }
  })
})
