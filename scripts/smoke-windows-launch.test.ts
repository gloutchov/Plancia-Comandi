import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { helperArguments, helperExecutable, syntheticWriteSid } from '../src/shared/windowsProjectWrite'

const executable = helperExecutable(process.cwd())
const onWindows = process.platform === 'win32'
const required = onWindows && process.env.GITHUB_ACTIONS === 'true'
const runnable = onWindows && fs.existsSync(executable)

function systemRoot(): string {
  return process.env.SystemRoot || 'C:\\Windows'
}

function awaitExit(child: ReturnType<typeof spawn>, timeout: number): Promise<number | null> {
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

describe('Windows project-write helper', () => {
  it('is compiled before the suite on the Windows runner', () => {
    if (!required) return
    expect(fs.existsSync(executable), executable).toBe(true)
  })

  it.skipIf(!runnable)('returns 7 from cmd and denies a user file and HKCU', async () => {
    const root = systemRoot()
    const cmd = path.win32.join(root, 'System32', 'cmd.exe')
    const reg = path.win32.join(root, 'System32', 'reg.exe')
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-launch-'))
    const sid = syntheticWriteSid()
    const exitCode = await awaitExit(spawn(executable, helperArguments(cwd, cmd, ['/d', '/c', 'exit', '7'], sid) ?? [], {
      windowsHide: false,
    }), 15000)
    expect(exitCode).toBe(7)

    const marker = path.win32.join(process.env.USERPROFILE || cwd, `plancia-m45-deny-${process.pid}.txt`)
    const deniedFile = await awaitExit(spawn(executable, helperArguments(cwd, cmd, ['/d', '/c', 'copy', '/y', 'NUL', marker], sid) ?? [], {
      windowsHide: false,
    }), 15000)
    expect(deniedFile).not.toBe(0)
    expect(fs.existsSync(marker)).toBe(false)

    const deniedKey = await awaitExit(spawn(executable, helperArguments(cwd, reg, ['add', 'HKCU\\Software\\PlanciaM45Deny', '/f'], sid) ?? [], {
      windowsHide: false,
    }), 15000)
    expect(deniedKey).not.toBe(0)
    execFileSync(reg, ['delete', 'HKCU\\Software\\PlanciaM45Deny', '/f'], { windowsHide: true, timeout: 5000 })
    fs.rmSync(cwd, { recursive: true, force: true })
  })

  it.skipIf(!runnable)('lets Ctrl+C stop ping without leaving the helper on the deadline', async () => {
    const cmd = path.win32.join(systemRoot(), 'System32', 'cmd.exe')
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-ctrl-'))
    const sid = syntheticWriteSid()
    const started = Date.now()
    const child = spawn(executable, [
      '--sid', sid, '--cwd', cwd, '--shell', cmd,
      '--command-line', `${cmd} /d /c ping -n 30 127.0.0.1`,
      '--ctrl-smoke',
    ], { windowsHide: false })
    const code = await awaitExit(child, 12000)
    expect(Date.now() - started).toBeLessThan(10000)
    expect(code).not.toBe(0x5005)
    fs.rmSync(cwd, { recursive: true, force: true })
  })

  it.skipIf(!runnable)('kills a background child with the job and rejects breakaway', async () => {
    const cmd = path.win32.join(systemRoot(), 'System32', 'cmd.exe')
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plancia-job-'))
    const sid = syntheticWriteSid()
    const child = spawn(executable, helperArguments(cwd, cmd, ['/d', '/c', 'start /b ping -n 40 203.0.113.9 & ping -n 40 203.0.113.9'], sid) ?? [], {
      windowsHide: false, stdio: ['ignore', 'ignore', 'pipe'],
    })
    let stderr = ''
    child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8') })
    const started = Date.now()
    while (!/shell \d+/.test(stderr)) {
      if (Date.now() - started > 8000) throw new Error(`shell pid missing: ${stderr}`)
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    child.kill()
    await awaitExit(child, 8000)
    const powershell = path.win32.join(systemRoot(), 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    const listing = execFileSync(powershell, ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process -Filter \"Name='ping.exe'\" | Select-Object -ExpandProperty CommandLine"],
    { encoding: 'utf8', timeout: 10000, windowsHide: true })
    expect(listing).not.toContain('203.0.113.9')
    const breakaway = spawn(executable, ['--breakaway-smoke'], { windowsHide: false })
    expect(await awaitExit(breakaway, 10000)).toBe(0)
    fs.rmSync(cwd, { recursive: true, force: true })
  })
})
