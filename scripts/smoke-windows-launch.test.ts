import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { prepareWindowsProjectWrite } from '../electron/windowsProjectLaunch'
import { helperArguments, helperExecutable, helperPtyArguments, syntheticWriteSid } from '../src/shared/windowsProjectWrite'

const executable = helperExecutable(process.cwd())
const smokeExecutable = path.win32.join(process.cwd(), 'prebuilds', 'win32-x64', 'plancia-win-launch-smoke.exe')
const onWindows = process.platform === 'win32'
const required = onWindows && process.env.GITHUB_ACTIONS === 'true'
const runnable = onWindows && fs.existsSync(executable)
const smokeRunnable = onWindows && fs.existsSync(smokeExecutable)
const windowsTimeout = 60_000
const jobTimeout = 90_000
const cleanupExitMs = 5_000
const pingListMs = 5_000

function systemRoot(): string {
  return process.env.SystemRoot || 'C:\\Windows'
}

function expectExit(code: number | null, expected: number, stderr: string): void {
  expect(code, stderr.trim() || 'helper stderr empty').toBe(expected)
}

function awaitExit(child: ChildProcess, timeout: number): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('helper timed out'))
    }, timeout)
    child.once('exit', code => {
      clearTimeout(timer)
      resolve(code)
    })
  })
}

/** 127/8 address from the pid. Host octets of 0 or 255 become 1. */
function loopbackAddress(pid: number, salt = 0): string {
  const mixed = (pid ^ salt) >>> 0
  const host = (value: number) => {
    const octet = value & 255
    return octet === 0 || octet === 255 ? 1 : octet
  }
  return `127.${host(mixed >> 16)}.${host(mixed >> 8)}.${host(mixed)}`
}

/** Counts the marker only as a whole command-line token, so 127.0.0.1 does not match 127.0.0.10. */
function countPingMarker(listing: string, marker: string): number {
  const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return (listing.match(new RegExp(`\\b${escaped}\\b`, 'g')) ?? []).length
}

function pingCount(marker: string): number {
  const powershell = path.win32.join(systemRoot(), 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const listing = execFileSync(powershell, ['-NoProfile', '-Command',
    "Get-CimInstance Win32_Process -Filter \"Name='ping.exe'\" | Select-Object -ExpandProperty CommandLine"],
  { encoding: 'utf8', timeout: pingListMs, windowsHide: true })
  return countPingMarker(listing, marker)
}

async function until(predicate: () => boolean, deadline: number): Promise<boolean> {
  const started = Date.now()
  while (Date.now() - started < deadline) {
    if (predicate()) return true
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  return predicate()
}

/** Registers the exit listener before the caller stops the process. Resolves on exit or after 5 s. */
function armExit(listen: (done: () => void) => void, alreadyExited: boolean): Promise<void> {
  return new Promise(resolve => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, cleanupExitMs)
    listen(finish)
    if (alreadyExited) finish()
  })
}

function removeWorkdir(cwd: string): void {
  try {
    fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: string }).code) : ''
    if (code === 'EPERM' || code === 'EBUSY' || code === 'ENOTEMPTY') {
      throw new Error(`cleanup left ${cwd} locked (${code}) after 10 retries; a process may have survived the job`)
    }
    throw error
  }
}

interface HelperCleanup {
  armExit: () => Promise<void>
  stop?: () => void
  /** Ping command-line marker started by this test. Checked before the directory is removed. */
  pingMarker?: string
  cwd?: string
  extra?: () => void
}

async function requireNoPing(marker: string): Promise<void> {
  let listError: unknown
  const gone = await until(() => {
    try {
      listError = undefined
      return pingCount(marker) === 0
    } catch (error) {
      listError = error
      return false
    }
  }, cleanupExitMs)
  if (!gone && listError) {
    const detail = listError instanceof Error ? listError.message : String(listError)
    throw new Error(`cleanup could not list ping processes: ${detail}`)
  }
  if (!gone) throw new Error(`cleanup still sees ping matching ${marker}; a process may have survived the job`)
}

/** One teardown for the four helper launches: stop, wait for exit, require ping to be gone, then remove the directory. */
async function releaseHelper(cleanup: HelperCleanup): Promise<void> {
  const waited = cleanup.armExit()
  try { cleanup.stop?.() } catch { /* already closed */ }
  await waited
  if (cleanup.pingMarker) await requireNoPing(cleanup.pingMarker)
  let extraError: unknown
  try {
    cleanup.extra?.()
  } catch (error) {
    extraError = error
  }
  let removeError: unknown
  try {
    if (cleanup.cwd) removeWorkdir(cleanup.cwd)
  } catch (error) {
    removeError = error
  }
  if (extraError) throw extraError
  if (removeError) throw removeError
}

/** A cleanup failure is reported only when the body passed. A body failure is always the error that escapes. */
async function finishHelper(body: () => Promise<void>, cleanup: HelperCleanup): Promise<void> {
  let bodyError: unknown
  try {
    await body()
  } catch (error) {
    bodyError = error
  }
  let cleanupError: unknown
  try {
    await releaseHelper(cleanup)
  } catch (error) {
    cleanupError = error
  }
  if (bodyError) throw bodyError
  if (cleanupError) throw cleanupError
}

function childHasExited(child: ChildProcess | undefined): boolean {
  return !child || child.exitCode !== null || child.signalCode !== null
}

describe('Windows project-write helper', () => {
  it('builds a private loopback address and matches it as a whole token', () => {
    expect(loopbackAddress(0)).toBe('127.1.1.1')
    expect(loopbackAddress(255)).toBe('127.1.1.1')
    expect(loopbackAddress(0x010203)).toBe('127.1.2.3')
    expect(loopbackAddress(process.pid)).not.toMatch(/\.0\.|\.255(\.|$)|\.0$/)
    expect(countPingMarker('ping 127.0.0.1 -n 47', '127.0.0.1')).toBe(1)
    expect(countPingMarker('ping 127.0.0.10 -n 47', '127.0.0.1')).toBe(0)
    expect(countPingMarker('ping 127.0.0.1', '127.0.0.10')).toBe(0)
  })

  it('is compiled before the suite on the Windows runner', () => {
    if (!required) return
    expect(fs.existsSync(executable), executable).toBe(true)
    expect(fs.existsSync(smokeExecutable), smokeExecutable).toBe(true)
  }, windowsTimeout)

  it.skipIf(!runnable)('reports KILL_ON_JOB_CLOSE and the UI restriction class', async () => {
    const child = spawn(executable, ['--sid', syntheticWriteSid(), '--probe'], { windowsHide: true })
    await finishHelper(async () => {
      let stdout = ''
      let stderr = ''
      child.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString('utf8') })
      child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8') })
      expectExit(await awaitExit(child, 15000), 0, stderr)
      const match = /probe-ok limit=0x([0-9a-fA-F]+) ui=0x([0-9a-fA-F]+)/.exec(stdout)
      expect(match).not.toBeNull()
      const limit = Number.parseInt(match?.[1] ?? '', 16)
      const ui = Number.parseInt(match?.[2] ?? '', 16)
      expect(limit & 0x2000).toBe(0x2000)
      expect(limit & 0x1).toBe(0)
      expect(limit & 0x20).toBe(0)
      expect(limit & 0x40).toBe(0)
      expect(limit & 0x80).toBe(0)
      expect(limit & 0x1800).toBe(0)
      expect(ui).toBe(0xe1)
    }, {
      armExit: () => armExit(done => { child.once('exit', done) }, childHasExited(child)),
      stop: () => { child.kill() },
    })
  }, windowsTimeout)

  it.skipIf(!runnable)('returns 7 from cmd and denies a user file and HKCU', async () => {
    const root = systemRoot()
    const cmd = path.win32.join(root, 'System32', 'cmd.exe')
    const reg = path.win32.join(root, 'System32', 'reg.exe')
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-launch-'))
    const sid = syntheticWriteSid()
    const marker = path.win32.join(process.env.USERPROFILE || cwd, `plancia-m45-deny-${process.pid}.txt`)
    const key = 'HKCU\\Software\\PlanciaM45Deny'
    let active: ChildProcess | undefined
    await finishHelper(async () => {
      const run = async (args: string[]) => {
        const child = spawn(executable, args, { windowsHide: false })
        active = child
        let stderr = ''
        child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8') })
        return { code: await awaitExit(child, 15000), stderr }
      }
      const exitCode = await run(helperArguments(cwd, cmd, ['/d', '/c', 'exit', '7'], sid) ?? [])
      expectExit(exitCode.code, 7, exitCode.stderr)

      const deniedFile = await run(helperArguments(cwd, cmd, ['/d', '/c', 'copy', '/y', 'NUL', marker], sid) ?? [])
      expect(deniedFile.code, deniedFile.stderr.trim() || 'helper stderr empty').not.toBe(0)
      expect(fs.existsSync(marker)).toBe(false)

      const deniedKey = await run(helperArguments(cwd, reg, ['add', key, '/f'], sid) ?? [])
      expect(deniedKey.code, deniedKey.stderr.trim() || 'helper stderr empty').not.toBe(0)
    }, {
      cwd,
      armExit: () => armExit(done => { active?.once('exit', done) }, childHasExited(active)),
      stop: () => { active?.kill() },
      extra: () => {
        if (spawnSync(reg, ['query', key], { windowsHide: true, timeout: 5000 }).status === 0) {
          execFileSync(reg, ['delete', key, '/f'], { windowsHide: true, timeout: 5000 })
        }
        fs.rmSync(marker, { force: true, maxRetries: 10, retryDelay: 200 })
      },
    })
  }, windowsTimeout)

  it.skipIf(!runnable)('keeps the shell and the helper alive after Ctrl+C through ConPTY', async () => {
    const cmd = path.win32.join(systemRoot(), 'System32', 'cmd.exe')
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-ctrl-'))
    const sid = syntheticWriteSid()
    const ptyArgs = helperPtyArguments(cwd, cmd, ['/d'], sid)
    const imported = await import('node-pty') as {
      spawn?: typeof import('node-pty').spawn
      default?: { spawn?: typeof import('node-pty').spawn }
    }
    const spawnPty = imported.spawn ?? imported.default?.spawn
    if (!spawnPty || !ptyArgs) throw new Error('node-pty spawn missing')
    const term = spawnPty(executable, ptyArgs, {
      name: 'xterm-256color', cols: 80, rows: 24, cwd, useConptyDll: true,
    })
    let output = ''
    let exited = false
    term.onData(data => { output += data })
    term.onExit(() => { exited = true })
    const address = loopbackAddress(process.pid)
    await finishHelper(async () => {
      const prompted = await until(() => output.includes('>'), 10000)
      expect(prompted, output).toBe(true)
      term.write(`ping -n 47 ${address}\r`)
      const started = await until(() => /Pinging|Reply from|Esecuzione di Ping|Risposta da/.test(output), 10000)
      expect(started, output).toBe(true)
      term.write('\x03')
      const interrupted = await until(() => output.includes('^C') || output.includes('\u0003'), 8000)
      expect(interrupted, output).toBe(true)
      term.write('echo ctrl-smoke-^ok\r')
      const marked = await until(() => output.includes('ctrl-smoke-ok'), 8000)
      expect(marked, output).toBe(true)
      expect(exited, output).toBe(false)
    }, {
      cwd,
      pingMarker: address,
      armExit: () => armExit(done => { term.onExit(() => { exited = true; done() }) }, exited),
      stop: () => { term.kill() },
    })
  }, windowsTimeout)

  it.skipIf(!runnable)('kills background pings when the helper dies', async () => {
    const cmd = path.win32.join(systemRoot(), 'System32', 'cmd.exe')
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-job-'))
    const sid = syntheticWriteSid()
    const address = loopbackAddress(process.pid, 0x00a5a5)
    const child = spawn(executable, helperArguments(cwd, cmd, ['/d', '/c', `start /b ping -n 40 ${address} & ping -n 40 ${address}`], sid) ?? [], {
      windowsHide: false, stdio: ['ignore', 'ignore', 'pipe'],
    })
    let stderr = ''
    child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8') })
    await finishHelper(async () => {
      const visible = await until(() => {
        try { return pingCount(address) >= 2 } catch { return false }
      }, 20000)
      expect(visible, stderr.trim() || 'helper stderr empty').toBe(true)
      child.kill()
      await awaitExit(child, 8000)
      const gone = await until(() => {
        try { return pingCount(address) === 0 } catch { return false }
      }, 15000)
      expect(gone).toBe(true)
    }, {
      cwd,
      pingMarker: address,
      armExit: () => armExit(done => { child.once('exit', done) }, childHasExited(child)),
      stop: () => { child.kill() },
    })
  }, jobTimeout)

  it.skipIf(!onWindows)('rejects a junction and a hard link before changing access', async () => {
    const cmd = path.win32.join(systemRoot(), 'System32', 'cmd.exe')
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-hard-'))
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-out-'))
    const junctionRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-junc-'))
    const request = (cwd: string) => prepareWindowsProjectWrite({
      cwd,
      shell: { id: 'cmd', labelKey: 'shellCmd', command: cmd, args: ['/d'] },
      env: {},
      localAppData: process.env.LOCALAPPDATA || path.win32.join(root, 'local'),
      sourceExe: path.join(root, 'unused.exe'),
      sourceManifest: path.join(root, 'unused.sha256'),
      systemRoot: systemRoot(),
    })
    let body: unknown
    try {
      fs.writeFileSync(path.join(root, 'file.txt'), 'x')
      execFileSync(cmd, ['/d', '/c', 'mklink', '/H', path.join(root, 'hard.txt'), path.join(root, 'file.txt')], { windowsHide: true })
      await expect(request(root)).rejects.toMatchObject({ code: 'project-hardlink' })
      fs.writeFileSync(path.join(outside, 'out.txt'), 'y')
      execFileSync(cmd, ['/d', '/c', 'mklink', '/J', path.join(junctionRoot, 'link'), outside], { windowsHide: true })
      await expect(request(junctionRoot)).rejects.toMatchObject({ code: 'project-reparse' })
    } catch (error) {
      body = error
    } finally {
      for (const dir of [root, outside, junctionRoot]) {
        try { removeWorkdir(dir) } catch (error) { if (!body) body = error }
      }
    }
    if (body) throw body
  }, windowsTimeout)

  it.skipIf(!onWindows || !fs.existsSync(executable) || !fs.existsSync(`${executable}.sha256`))('prepares a clean folder with a scan before and after the ACE', async () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-prep-'))
    const local = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-prep-local-'))
    fs.writeFileSync(path.join(project, 'readme.txt'), 'ok')
    let launch: Awaited<ReturnType<typeof prepareWindowsProjectWrite>> | undefined
    let body: unknown
    try {
      launch = await prepareWindowsProjectWrite({
        cwd: project,
        shell: { id: 'cmd', labelKey: 'shellCmd', command: path.win32.join(systemRoot(), 'System32', 'cmd.exe'), args: ['/d'] },
        env: {},
        localAppData: local,
        sourceExe: executable,
        sourceManifest: `${executable}.sha256`,
        systemRoot: systemRoot(),
      })
      expect(launch.helperSha).toMatch(/^[a-f0-9]{64}$/)
      expect(fs.existsSync(path.join(launch.directory, '.plancia-tmp'))).toBe(true)
      await launch.release()
      launch = undefined
      const grants = path.join(local, 'Plancia Comandi', 'grants')
      expect(fs.existsSync(grants) ? fs.readdirSync(grants) : []).toEqual([])
    } catch (error) {
      const detail = error && typeof error === 'object' && 'detail' in error ? String((error as { detail?: unknown }).detail ?? '') : ''
      const stderr = error && typeof error === 'object' && 'stderr' in error ? String((error as { stderr?: unknown }).stderr ?? '') : ''
      const dacl = `${detail}\n${stderr}`.split(/\r?\n/).find(line => line.includes('dacl-write')) ?? ''
      console.error(JSON.stringify({ prepareDetail: detail, daclWrite: dacl }))
      body = error
    } finally {
      if (launch) await launch.release().catch(error => { if (!body) body = error })
      for (const dir of [project, local]) {
        try { removeWorkdir(dir) } catch (error) { if (!body) body = error }
      }
    }
    if (body) throw body
  }, windowsTimeout)

  it.skipIf(!runnable)('does not rewrite the ACL of a folder reached through a junction', () => {
    const cmd = path.win32.join(systemRoot(), 'System32', 'cmd.exe')
    const icacls = path.win32.join(systemRoot(), 'System32', 'icacls.exe')
    const project = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-ace-'))
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-ace-out-'))
    const acl = (dir: string) => execFileSync(icacls, [dir], { encoding: 'utf8', windowsHide: true })
    fs.writeFileSync(path.join(project, 'readme.txt'), 'ok')
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'no')
    execFileSync(cmd, ['/d', '/c', 'mklink', '/J', path.join(project, 'link'), outside], { windowsHide: true })
    const before = acl(outside)
    const sid = syntheticWriteSid()
    let body: unknown
    try {
      const granted = spawnSync(executable, ['--grant-ace', project, '--sid', sid], { encoding: 'utf8', windowsHide: true })
      expect(granted.status, `${granted.stderr || ''}\n${granted.stdout || ''}`).toBe(0)
      expect(acl(outside)).toBe(before)
      const removed = spawnSync(executable, ['--remove-ace', project, '--sid', sid], { encoding: 'utf8', windowsHide: true })
      expect(removed.status, `${removed.stderr || ''}\n${removed.stdout || ''}`).toBe(0)
      expect(acl(outside)).toBe(before)
      const junction = spawnSync(executable, ['--grant-ace', path.join(project, 'link'), '--sid', sid], { encoding: 'utf8', windowsHide: true })
      expect(junction.status, `${junction.stderr || ''}`).not.toBe(0)
      expect(acl(outside)).toBe(before)
    } catch (error) {
      body = error
    } finally {
      for (const dir of [project, outside]) {
        try { removeWorkdir(dir) } catch (error) { if (!body) body = error }
      }
    }
    if (body) throw body
  }, windowsTimeout)

  it.skipIf(!runnable)('reports a junction from file attributes and skips a normal file', () => {
    const cmd = path.win32.join(systemRoot(), 'System32', 'cmd.exe')
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-attr-'))
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-attr-out-'))
    let body: unknown
    try {
      fs.writeFileSync(path.join(root, 'plain.txt'), 'x')
      execFileSync(cmd, ['/d', '/c', 'mklink', '/J', path.join(root, 'link'), outside], { windowsHide: true })
      const result = execFileSync(executable, ['--scan-reparse', root], { encoding: 'utf8', windowsHide: true })
      const lines = result.split(/\r?\n/).filter(Boolean)
      const junction = lines.find(line => line.toLowerCase().includes('\\link'))
      expect(junction, result).toBeTruthy()
      const attributes = Number.parseInt(junction!.split('\t')[0], 16)
      expect(attributes & 0x400).toBe(0x400)
      expect(lines.some(line => line.toLowerCase().includes('plain.txt'))).toBe(false)
    } catch (error) {
      body = error
    } finally {
      for (const dir of [root, outside]) {
        try { removeWorkdir(dir) } catch (error) { if (!body) body = error }
      }
    }
    if (body) throw body
  })

  it.skipIf(!smokeRunnable)('rejects breakaway from the smoke executable', async () => {
    const breakaway = spawn(smokeExecutable, ['--breakaway-smoke'], { windowsHide: false })
    expect(await awaitExit(breakaway, 15000)).toBe(0)
  }, windowsTimeout)
})
