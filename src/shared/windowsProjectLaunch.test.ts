import { describe, expect, it } from 'vitest'
import { prepareWindowsProjectWrite, type LaunchStat, type WindowsLaunchIo } from '../../electron/windowsProjectLaunch'
import { sha256Hex } from './windowsProjectWrite'

const shell = { id: 'cmd', labelKey: 'shellCmd', command: 'C:\\Windows\\System32\\cmd.exe', args: ['/d'] }
const roots = {
  userProfile: 'C:\\Users\\me',
  appData: 'C:\\Users\\me\\AppData\\Roaming',
  localAppData: 'C:\\Users\\me\\AppData\\Local',
  systemRoot: 'C:\\Windows',
  programFiles: ['C:\\Program Files'],
  installDir: 'C:\\Apps\\Plancia',
  helpersDir: 'C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers',
}

function memory(initial: Record<string, LaunchStat & { data?: Buffer, children?: string[] }>) {
  const nodes = new Map(Object.entries(initial))
  const calls: string[][] = []
  const io: WindowsLaunchIo = {
    async readFile(file) { return nodes.get(file)?.data },
    async mkdir(dir) {
      if (!nodes.has(dir)) nodes.set(dir, { isDirectory: true, isSymbolicLink: false, nlink: 1, children: [] })
    },
    async writeFile(file, data) {
      if (nodes.has(file)) { const error = new Error('exists') as NodeJS.ErrnoException; error.code = 'EEXIST'; throw error }
      nodes.set(file, { isDirectory: false, isSymbolicLink: false, nlink: 1, data })
    },
    async lstat(file) {
      const node = nodes.get(file)
      return node ? { isDirectory: node.isDirectory, isSymbolicLink: node.isSymbolicLink, nlink: node.nlink } : undefined
    },
    async realpath(file) {
      const node = nodes.get(file)
      if (!node) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return file
    },
    async readdir(dir) { return nodes.get(dir)?.children ?? [] },
    async execFile(_file, args) { calls.push(args) },
    async userSid() { return 'S-1-5-21-1-2-3-1001' },
  }
  return { io, calls, nodes }
}

const bytes = Buffer.from('helper-bytes')
const digest = sha256Hex(bytes)

function baseNodes(): Record<string, LaunchStat & { data?: Buffer, children?: string[] }> {
  return {
    'D:\\work\\app': { isDirectory: true, isSymbolicLink: false, nlink: 1, children: ['readme.txt'] },
    'D:\\work\\app\\readme.txt': { isDirectory: false, isSymbolicLink: false, nlink: 1, data: Buffer.from('hi') },
    'C:\\source\\plancia-win-launch.exe': { isDirectory: false, isSymbolicLink: false, nlink: 1, data: bytes },
    'C:\\source\\plancia-win-launch.exe.sha256': { isDirectory: false, isSymbolicLink: false, nlink: 1, data: Buffer.from(`${digest}\n`) },
  }
}

const input = {
  cwd: 'D:\\work\\app', shell, env: { PATH: 'C:\\Windows' },
  localAppData: 'C:\\Users\\me\\AppData\\Local',
  sourceExe: 'C:\\source\\plancia-win-launch.exe',
  sourceManifest: 'C:\\source\\plancia-win-launch.exe.sha256',
  systemRoot: 'C:\\Windows', roots,
}

describe('Windows project-write preparation', () => {
  it('copies the helper, protects its directory, and grants one ACE', async () => {
    const world = memory(baseNodes())
    const launch = await prepareWindowsProjectWrite(input, world.io)
    expect(launch.command).toBe(`C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers\\plancia-win-launch-${digest.slice(0, 8)}.exe`)
    expect(launch.windowsCommandLine?.startsWith(launch.command)).toBe(false)
    expect(launch.helperSha).toBe(digest)
    expect(world.calls[0]).toContain('/inheritance:r')
    expect(world.calls.some(call => call.includes('/grant') && call.some(arg => arg.includes(':(OI)(CI)M')))).toBe(true)
    expect(world.calls.some(call => call.some(arg => arg.endsWith('.tmp')))).toBe(false)
    expect([...world.nodes.keys()].some(name => name.endsWith('.tmp'))).toBe(false)
  })

  it('keeps a helper whose hash already matches and refuses a missing manifest', async () => {
    const world = memory(baseNodes())
    world.nodes.set(`C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers\\plancia-win-launch-${digest.slice(0, 8)}.exe`, {
      isDirectory: false, isSymbolicLink: false, nlink: 1, data: bytes,
    })
    await prepareWindowsProjectWrite(input, world.io)
    const broken = memory(baseNodes())
    broken.nodes.delete('C:\\source\\plancia-win-launch.exe.sha256')
    await expect(prepareWindowsProjectWrite(input, broken.io)).rejects.toMatchObject({ code: 'helper-blocked' })
    expect(broken.calls.some(call => call.includes('/grant'))).toBe(false)
  })

  it('rejects a hard link and an outward reparse point before icacls', async () => {
    const linked = memory(baseNodes())
    linked.nodes.set('D:\\work\\app\\readme.txt', { isDirectory: false, isSymbolicLink: false, nlink: 2, data: Buffer.from('hi') })
    await expect(prepareWindowsProjectWrite(input, linked.io)).rejects.toMatchObject({ code: 'project-protection-failed' })
    expect(linked.calls).toEqual([])
    const linkedOut = memory(baseNodes())
    linkedOut.nodes.set('D:\\work\\app\\outside', { isDirectory: false, isSymbolicLink: true, nlink: 1 })
    linkedOut.nodes.get('D:\\work\\app')!.children = ['readme.txt', 'outside']
    linkedOut.io.realpath = async file => file.endsWith('\\outside') ? 'C:\\outside\\file' : file
    await expect(prepareWindowsProjectWrite(input, linkedOut.io)).rejects.toMatchObject({ code: 'project-protection-failed' })
  })

  it('rejects wildcards and reports an icacls timeout', async () => {
    const world = memory(baseNodes())
    await expect(prepareWindowsProjectWrite({ ...input, cwd: 'D:\\work\\*' }, world.io)).rejects.toMatchObject({ code: 'bad-cwd' })
    const slow = memory(baseNodes())
    slow.io.execFile = async () => { throw Object.assign(new Error('timed out'), { code: 'ETIMEDOUT', killed: true }) }
    await expect(prepareWindowsProjectWrite(input, slow.io)).rejects.toMatchObject({ code: 'project-acl-timeout' })
  })
})
