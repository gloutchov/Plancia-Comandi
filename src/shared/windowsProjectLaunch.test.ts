import { describe, expect, it, vi } from 'vitest'
import { classifyScanExit, parseScanOutput, prepareWindowsProjectWrite, protectionFailureDetail, realWindowsLaunchIo, recoverWindowsProjectGrants, redactDiagnosticLine, scanAttributeReparse, type LaunchStat, type WindowsLaunchIo } from '../../electron/windowsProjectLaunch'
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

function memory(initial: Record<string, LaunchStat & { data?: Buffer, children?: string[], attributeReparse?: boolean }>) {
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
      const parent = file.slice(0, file.lastIndexOf('\\'))
      const name = file.slice(parent.length + 1)
      const dir = nodes.get(parent)
      if (dir?.children && !dir.children.includes(name)) dir.children.push(name)
    },
    async lstat(file) {
      const node = nodes.get(file)
      return node ? { isDirectory: node.isDirectory, isSymbolicLink: node.isSymbolicLink, isReparsePoint: node.isReparsePoint, nlink: node.nlink } : undefined
    },
    async realpath(file) {
      const node = nodes.get(file)
      if (!node) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return file
    },
    async readdir(dir) { return nodes.get(dir)?.children ?? [] },
    async listAttributeReparse() {
      const found = new Set<string>()
      for (const [file, node] of nodes) if (node.attributeReparse) found.add(file.toLowerCase())
      return found
    },
    async execFile(_file, args) { calls.push(args) },
    async remove(file) { nodes.delete(file) },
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

describe('helper reparse scan', () => {
  it('parses attribute lines and reads exit 2 from code, not status', async () => {
    expect(parseScanOutput('400\tD:\\proj\\link\n')).toEqual(new Set(['d:\\proj\\link']))
    expect(classifyScanExit(null)).toBe('ok')
    expect(classifyScanExit({ code: 2, status: 0 })).toBe('too-large')
    expect(classifyScanExit({ status: 2, code: 'ENOENT' })).toBe('blocked')
    expect(classifyScanExit({ code: 1260 })).toBe('blocked')
    const calls: string[][] = []
    await expect(scanAttributeReparse('C:\\checked.exe', 'D:\\proj', 'ab'.repeat(32), async (file, args) => {
      calls.push([file, ...args])
      return { error: { code: 2, status: 0 }, stdout: '' }
    })).rejects.toMatchObject({ code: 'project-tree-too-large' })
    await expect(scanAttributeReparse('C:\\checked.exe', 'D:\\proj', 'ab'.repeat(32), async () => {
      return { error: { status: 2, code: 'ENOENT' }, stdout: '' }
    })).rejects.toMatchObject({ code: 'helper-blocked', detail: undefined })
    const sha = 'cd'.repeat(32)
    await expect(scanAttributeReparse('C:\\checked.exe', 'D:\\proj', sha, async () => {
      return { error: { code: 'UNKNOWN' }, stdout: '' }
    })).rejects.toMatchObject({ code: 'helper-blocked', detail: `helper-blocked:1260:${sha}:resources` })
    expect(calls[0]?.slice(0, 2)).toEqual(['C:\\checked.exe', '--scan-reparse'])
  })
})

describe('Windows project-write preparation', () => {
  it('grants the chosen folder and removes that ACE on release', async () => {
    const world = memory(baseNodes())
    const launch = await prepareWindowsProjectWrite(input, world.io)
    expect(launch.command).toBe('C:\\source\\plancia-win-launch.exe')
    expect(launch.directory).toBe('D:\\work\\app')
    expect([...world.nodes.keys()].some(name => /\\grants\\[a-f0-9]{32}\.txt$/.test(name))).toBe(true)
    expect([...world.nodes.keys()].some(name => name.includes('Plancia Comandi\\work'))).toBe(false)
    const grant = world.calls.find(call => call[0] === '--grant-ace' && call[1] === 'D:\\work\\app')
    expect(grant?.[2]).toBe('--sid')
    await launch.release()
    expect(world.calls.some(call => call[0] === '--remove-ace' && call[1] === 'D:\\work\\app')).toBe(true)
  })

  it('copies the helper only for the portable build', async () => {
    const world = memory(baseNodes())
    const launch = await prepareWindowsProjectWrite({ ...input, placement: 'portable' }, world.io)
    expect(launch.command).toBe(`C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers\\plancia-win-launch-${digest.slice(0, 8)}.exe`)
    expect(world.calls[0]).toContain('/inheritance:r')
    expect(world.calls.some(call => call[0] === '--grant-ace' && call[1] === 'D:\\work\\app')).toBe(true)
  })

  it('keeps a helper whose hash already matches and refuses a missing manifest', async () => {
    const world = memory(baseNodes())
    world.nodes.set(`C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\helpers\\plancia-win-launch-${digest.slice(0, 8)}.exe`, {
      isDirectory: false, isSymbolicLink: false, nlink: 1, data: bytes,
    })
    const written: string[] = []
    const writeFile = world.io.writeFile
    world.io.writeFile = async (file, data) => { written.push(file); return writeFile(file, data) }
    await prepareWindowsProjectWrite({ ...input, placement: 'portable' }, world.io)
    expect(written.some(file => file.includes('plancia-win-launch-'))).toBe(false)
    const broken = memory(baseNodes())
    broken.nodes.delete('C:\\source\\plancia-win-launch.exe.sha256')
    let scanned = false
    broken.io.listAttributeReparse = async () => { scanned = true; return new Set() }
    await expect(prepareWindowsProjectWrite(input, broken.io)).rejects.toMatchObject({ code: 'helper-blocked' })
    expect(scanned).toBe(false)
    expect(broken.calls.some(call => call[0] === '--grant-ace')).toBe(false)
  })

  it('reads the manifest before either helper scan and removes an ACE the second scan rejects', async () => {
    const world = memory(baseNodes())
    const order: string[] = []
    const readFile = world.io.readFile
    world.io.readFile = async (file) => {
      if (file.endsWith('.sha256') || file.endsWith('.exe')) order.push(`read:${file}`)
      return readFile(file)
    }
    let scans = 0
    world.io.listAttributeReparse = async (_root, exe) => {
      order.push(`scan:${exe}`)
      scans += 1
      if (scans === 2) return new Set(['d:\\work\\app\\late'])
      return new Set()
    }
    await expect(prepareWindowsProjectWrite(input, world.io)).rejects.toMatchObject({ code: 'project-reparse' })
    const firstScan = order.findIndex(item => item.startsWith('scan:'))
    const manifest = order.findIndex(item => item.startsWith('read:') && item.endsWith('.sha256'))
    expect(manifest).toBeGreaterThanOrEqual(0)
    expect(firstScan).toBeGreaterThan(manifest)
    expect(order.filter(item => item.startsWith('scan:')).every(item => item.endsWith('plancia-win-launch.exe'))).toBe(true)
    expect(world.calls.some(call => call[0] === '--remove-ace' && call[1] === 'D:\\work\\app')).toBe(true)
  })

  it('keeps the grant record when removing the ACE fails', async () => {
    const world = memory(baseNodes())
    let scans = 0
    world.io.listAttributeReparse = async () => {
      scans += 1
      return scans === 2 ? new Set(['d:\\work\\app\\late']) : new Set()
    }
    world.io.execFile = async (_file, args) => {
      if (args[0] === '--remove-ace') throw new Error('remove failed')
      world.calls.push(args)
    }
    await expect(prepareWindowsProjectWrite(input, world.io)).rejects.toMatchObject({ code: 'project-reparse' })
    expect([...world.nodes.keys()].some(name => /\\grants\\[a-f0-9]{32}\.txt$/.test(name))).toBe(true)
  })

  it('rejects a hard link and an outward reparse point before icacls', async () => {
    const linked = memory(baseNodes())
    linked.nodes.set('D:\\work\\app\\readme.txt', { isDirectory: false, isSymbolicLink: false, nlink: 2, data: Buffer.from('hi') })
    linked.nodes.delete('C:\\source\\plancia-win-launch.exe.sha256')
    let scanned = false
    linked.io.listAttributeReparse = async () => { scanned = true; return new Set() }
    await expect(prepareWindowsProjectWrite(input, linked.io)).rejects.toMatchObject({ code: 'project-hardlink' })
    expect(scanned).toBe(false)
    expect(linked.calls).toEqual([])
    const junction = memory(baseNodes())
    junction.nodes.delete('C:\\source\\plancia-win-launch.exe.sha256')
    junction.nodes.set('D:\\work\\app\\join', { isDirectory: true, isSymbolicLink: true, nlink: 1 })
    junction.nodes.get('D:\\work\\app')!.children = ['readme.txt', 'join']
    let junctionScanned = false
    junction.io.listAttributeReparse = async () => { junctionScanned = true; return new Set() }
    await expect(prepareWindowsProjectWrite(input, junction.io)).rejects.toMatchObject({ code: 'project-reparse' })
    expect(junctionScanned).toBe(false)
    const outward = memory(baseNodes())
    outward.nodes.delete('C:\\source\\plancia-win-launch.exe.sha256')
    outward.nodes.set('D:\\work\\app\\out', { isDirectory: false, isSymbolicLink: true, nlink: 1 })
    outward.nodes.get('D:\\work\\app')!.children = ['readme.txt', 'out']
    outward.io.realpath = async file => file.endsWith('\\out') ? 'C:\\outside\\secret' : file
    let outwardScanned = false
    outward.io.listAttributeReparse = async () => { outwardScanned = true; return new Set() }
    await expect(prepareWindowsProjectWrite(input, outward.io)).rejects.toMatchObject({ code: 'project-reparse' })
    expect(outwardScanned).toBe(false)
    const linkedOut = memory(baseNodes())
    linkedOut.nodes.set('D:\\work\\app\\outside', { isDirectory: false, isSymbolicLink: true, nlink: 1 })
    linkedOut.nodes.get('D:\\work\\app')!.children = ['readme.txt', 'outside']
    linkedOut.io.realpath = async file => file.endsWith('\\outside') ? 'C:\\outside\\file' : file
    await expect(prepareWindowsProjectWrite(input, linkedOut.io)).rejects.toMatchObject({ code: 'project-reparse' })
    const cloud = memory(baseNodes())
    cloud.nodes.get('D:\\work\\app')!.children = ['readme.txt', 'cloud']
    cloud.nodes.set('D:\\work\\app\\cloud', { isDirectory: false, isSymbolicLink: false, isReparsePoint: false, attributeReparse: true, nlink: 1 })
    await expect(prepareWindowsProjectWrite(input, cloud.io)).rejects.toMatchObject({ code: 'project-reparse' })
    expect(cloud.calls).toEqual([])
  })

  it('leaves a live grant alone and removes only a recorded folder that still matches', async () => {
    const live = memory(baseNodes())
    const launch = await prepareWindowsProjectWrite(input, live.io)
    await recoverWindowsProjectGrants(input.localAppData, input.sourceExe, input.sourceManifest, live.io)
    expect(live.calls.some(call => call[0] === '--remove-ace')).toBe(false)
    await launch.release()
    const world = memory({})
    const sid = 'S-1-9-1-2-3-4'
    const grants = 'C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\grants'
    const file = (name: string, directory: string) => {
      world.nodes.set(`${grants}\\${name}`, { isDirectory: false, isSymbolicLink: false, nlink: 1, data: Buffer.from(`${sid}\r\n${directory}\r\n`) })
    }
    world.nodes.set(grants, { isDirectory: true, isSymbolicLink: false, nlink: 1, children: ['boom.txt', 'ok.txt', 'moved.txt'] })
    file('ok.txt', 'D:\\kept')
    file('moved.txt', 'D:\\moved')
    file('boom.txt', 'D:\\boom')
    for (const directory of ['D:\\kept', 'D:\\moved', 'D:\\boom']) {
      world.nodes.set(directory, { isDirectory: true, isSymbolicLink: false, nlink: 1, children: [] })
    }
    world.nodes.set('C:\\source\\plancia-win-launch.exe', { isDirectory: false, isSymbolicLink: false, nlink: 1, data: bytes })
    world.nodes.set('C:\\source\\plancia-win-launch.exe.sha256', { isDirectory: false, isSymbolicLink: false, nlink: 1, data: Buffer.from(`${digest}\n`) })
    world.io.realpath = async (entry) => entry === 'D:\\moved' ? 'E:\\elsewhere' : entry
    let boomed = false
    world.io.execFile = async (_exe, args) => {
      if (args[1] === 'D:\\boom') { boomed = true; throw new Error('ace') }
      world.calls.push(args)
    }
    await recoverWindowsProjectGrants('C:\\Users\\me\\AppData\\Local', 'C:\\source\\plancia-win-launch.exe', 'C:\\source\\plancia-win-launch.exe.sha256', world.io)
    expect(world.calls.some(call => call[0] === '--remove-ace' && call[1] === 'D:\\kept')).toBe(true)
    expect(world.calls.some(call => call.includes('E:\\elsewhere') || call[0] === 'D:\\moved')).toBe(false)
    expect(boomed).toBe(true)
    expect(world.nodes.has(`${grants}\\ok.txt`)).toBe(false)
    expect(world.nodes.has(`${grants}\\boom.txt`)).toBe(true)
    expect(world.nodes.has(`${grants}\\moved.txt`)).toBe(true)
  })

  it('does not delete another session record when the new id already exists', async () => {
    const world = memory(baseNodes())
    const grants = 'C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\grants'
    world.nodes.set(grants, { isDirectory: true, isSymbolicLink: false, nlink: 1, children: [] })
    let collided = false
    const writeFile = world.io.writeFile
    world.io.writeFile = async (file, data) => {
      if (!collided && file.includes('\\grants\\')) {
        collided = true
        world.nodes.set(file, { isDirectory: false, isSymbolicLink: false, nlink: 1, data: Buffer.from('other-session') })
        const error = new Error('exists') as NodeJS.ErrnoException
        error.code = 'EEXIST'
        throw error
      }
      return writeFile(file, data)
    }
    await prepareWindowsProjectWrite(input, world.io)
    expect([...world.nodes.values()].some(node => node.data?.toString() === 'other-session')).toBe(true)
  })

  it('rejects wildcards and reports an icacls timeout', async () => {
    const world = memory(baseNodes())
    await expect(prepareWindowsProjectWrite({ ...input, cwd: 'D:\\work\\*' }, world.io)).rejects.toMatchObject({ code: 'bad-cwd' })
    const slow = memory(baseNodes())
    slow.io.execFile = async () => { throw Object.assign(new Error('timed out'), { code: 'ETIMEDOUT', killed: true }) }
    await expect(prepareWindowsProjectWrite(input, slow.io)).rejects.toMatchObject({ code: 'project-acl-timeout' })
    expect([...slow.nodes.keys()].some(name => /\\grants\\[a-f0-9]{32}\.txt$/.test(name))).toBe(true)
    const denied = memory(baseNodes())
    const real = realWindowsLaunchIo()
    denied.io.execFile = () => real.execFile(process.execPath, ['-e', 'process.stderr.write("dacl-write denied\\n"); process.exit(17)'])
    await expect(prepareWindowsProjectWrite(input, denied.io)).rejects.toMatchObject({
      code: 'project-protection-failed',
      detail: 'project-protection-failed:17:dacl-write denied',
    })
    expect(redactDiagnosticLine('C:/Users/me/file: denied')).toBe('<path>: denied')
    expect(redactDiagnosticLine('\\\\server\\share\\dir: denied')).toBe('<path>: denied')
    expect(redactDiagnosticLine('\\Users\\me\\file: denied')).toBe('<path>: denied')
    expect(redactDiagnosticLine('CORP\\alice: denied')).toBe('<account>: denied')
    expect(protectionFailureDetail(Object.assign(new Error('ace'), {
      status: 5,
      stderr: 'C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\plancia-prep-x: Access is denied.\r\n',
    }))).toBe('project-protection-failed:5:<path>: Access is denied.')
  })

  it('rereads the helper hash before every helper call and keeps a record when the hash changes', async () => {
    const world = memory(baseNodes())
    const reads: string[] = []
    const readFile = world.io.readFile
    world.io.readFile = async (file) => {
      if (file.endsWith('plancia-win-launch.exe')) reads.push('read')
      return readFile(file)
    }
    const execFile = world.io.execFile
    world.io.execFile = async (file, args) => {
      if (args[0] === '--grant-ace' || args[0] === '--remove-ace') {
        expect(reads.at(-1)).toBe('read')
        reads.push(`exec:${args[0]}`)
      }
      return execFile(file, args)
    }
    const launch = await prepareWindowsProjectWrite(input, world.io)
    await launch.release()
    expect(reads.filter(item => item.startsWith('exec:'))).toEqual(['exec:--grant-ace', 'exec:--remove-ace'])
    const stale = memory(baseNodes())
    const opened = await prepareWindowsProjectWrite(input, stale.io)
    stale.nodes.get('C:\\source\\plancia-win-launch.exe')!.data = Buffer.from('tampered')
    const logged: string[] = []
    const spy = vi.spyOn(console, 'error').mockImplementation(line => { logged.push(String(line)) })
    try {
      await opened.release()
    } finally {
      spy.mockRestore()
    }
    expect(logged.some(line => line.includes('project-isolation-cleanup-failed'))).toBe(true)
    expect([...stale.nodes.keys()].some(name => /\\grants\\[a-f0-9]{32}\.txt$/.test(name))).toBe(true)
    const grants = 'C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\grants'
    const again = memory({})
    again.nodes.set(grants, { isDirectory: true, isSymbolicLink: false, nlink: 1, children: ['one.txt', 'two.txt'] })
    again.nodes.set('C:\\source\\plancia-win-launch.exe.sha256', { isDirectory: false, isSymbolicLink: false, nlink: 1, data: Buffer.from(`${digest}\n`) })
    again.nodes.set('C:\\source\\plancia-win-launch.exe', { isDirectory: false, isSymbolicLink: false, nlink: 1, data: bytes })
    for (const directory of ['D:\\one', 'D:\\two']) {
      again.nodes.set(`${grants}\\${directory.endsWith('one') ? 'one' : 'two'}.txt`, {
        isDirectory: false, isSymbolicLink: false, nlink: 1, data: Buffer.from(`S-1-9-1-2-3-4\r\n${directory}\r\n`),
      })
      again.nodes.set(directory, { isDirectory: true, isSymbolicLink: false, nlink: 1, children: [] })
    }
    let exeReads = 0
    const againRead = again.io.readFile
    again.io.readFile = async (file) => {
      if (file.endsWith('plancia-win-launch.exe')) exeReads += 1
      return againRead(file)
    }
    let removes = 0
    again.io.execFile = async (_file, args) => {
      if (args[0] === '--remove-ace') {
        expect(exeReads).toBeGreaterThan(removes)
        removes += 1
      }
    }
    await recoverWindowsProjectGrants('C:\\Users\\me\\AppData\\Local', 'C:\\source\\plancia-win-launch.exe', 'C:\\source\\plancia-win-launch.exe.sha256', again.io)
    expect(removes).toBe(2)
    expect(exeReads).toBeGreaterThanOrEqual(2)
  })
})
