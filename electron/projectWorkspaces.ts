import { createHash, randomUUID } from 'node:crypto'
import { cp, lstat, mkdir, mkdtemp, readdir, realpath, rename, rm, rmdir, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import type { ProjectIsolationConfig } from '../src/shared/appConfig'
import { nativeCommand, ProjectIsolationError, projectWriteArgs, SEATBELT_EXECUTABLE } from './projectIsolationCommands'

export interface ProjectWorkspace {
  directory: string
  release(): Promise<void>
}

async function entry(file: string) {
  try { return await lstat(file) } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return undefined
  }
}

async function privateDirectory(directory: string): Promise<void> {
  await mkdir(directory, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') throw error
  })
  const info = await lstat(directory)
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0) {
    throw new ProjectIsolationError('project-copy-failed')
  }
}

function contains(directory: string, file: string): boolean {
  const relative = path.relative(directory, file)
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))
}

async function isApfsVolumeRoot(directory: string, timeout: number): Promise<boolean> {
  const info = await stat(directory)
  if (!info.isDirectory() || info.dev === (await stat(path.dirname(directory))).dev) return false
  const plist = await nativeCommand('/usr/sbin/diskutil', ['info', '-plist', directory], { cwd: '/', timeout })
  const read = (key: string) => nativeCommand('/usr/bin/plutil', ['-extract', key, 'raw', '-'], {
    cwd: '/', timeout, input: plist,
  })
  const [filesystem, mount] = await Promise.all([read('FilesystemType'), read('MountPoint')])
  return filesystem === 'apfs' && await realpath(mount) === directory
}

async function removeEmpty(directory: string): Promise<void> {
  await rmdir(directory).catch(() => { /* Never traverse or remove a mount to clean it up. */ })
}

export class ProjectWorkspaces {
  private readonly leased = new Set<string>()

  constructor(private readonly userData: string, private readonly config: ProjectIsolationConfig) {}

  async acquire(source: string, allowCopy: boolean): Promise<ProjectWorkspace> {
    const storage = path.join(await realpath(this.userData), 'protected-workspaces')
    if (contains(source, storage) || contains(storage, source)) throw new ProjectIsolationError('bad-cwd')
    if (this.leased.has(source)) throw new ProjectIsolationError('project-volume-busy')
    this.leased.add(source)
    try {
      // Select the whole dedicated volume so no file on it is outside the write boundary.
      if (path.dirname(source) === '/Volumes' && await isApfsVolumeRoot(source, this.config.commandTimeoutMs)) {
        const mounts = await nativeCommand('/sbin/mount', [], { cwd: '/', timeout: this.config.commandTimeoutMs })
        if (/\r|\n/.test(source) || mounts.split('\n').some(line => line.includes(' on ' + source + '/'))) {
          throw new ProjectIsolationError('bad-cwd')
        }
        return { directory: source, release: async () => { this.leased.delete(source) } }
      }
      if (!allowCopy) throw new ProjectIsolationError('project-copy-required')
      const workspace = await this.copyWorkspace(source, storage)
      return { directory: workspace.directory, release: async () => {
        try { await workspace.release() } finally { this.leased.delete(source) }
      } }
    } catch (error) {
      this.leased.delete(source)
      if (error instanceof ProjectIsolationError) throw error
      throw new ProjectIsolationError('project-copy-failed')
    }
  }

  private async copyWorkspace(source: string, storage: string): Promise<ProjectWorkspace> {
    await privateDirectory(storage)
    const key = createHash('sha256').update(source).digest('hex')
    const record = path.join(storage, key)
    await privateDirectory(record)
    const image = path.join(record, 'workspace.sparseimage')
    const existing = await entry(image)
    if (existing && (!existing.isFile() || existing.nlink !== 1 || existing.uid !== process.getuid?.())) {
      throw new ProjectIsolationError('project-copy-failed')
    }
    if (!existing) {
      const staging = path.join(record, randomUUID() + '.sparseimage')
      let initialized = false
      try {
        await this.disk(['create', '-quiet', '-size', String(this.config.imageSizeMiB) + 'm', '-fs', 'Case-sensitive APFS',
          '-volname', 'Plancia Project', '-type', 'SPARSE', staging])
        const mounted = await this.mount(staging, record)
        try {
          await this.populate(source, mounted.directory)
        } finally {
          await mounted.release()
        }
        initialized = true
        await rename(staging, image)
      } finally {
        // A still-mounted partial image must be preserved for recovery.
        if (!initialized) {
          const info = await this.disk(['info', '-plist']).catch(() => null)
          if (info && !info.includes(staging)) await unlink(staging).catch(() => {})
        }
      }
    }
    return this.mount(image, record)
  }

  private disk(args: string[]) {
    return nativeCommand('/usr/bin/hdiutil', args, { cwd: '/', timeout: this.config.commandTimeoutMs })
  }

  private async mount(image: string, record: string): Promise<ProjectWorkspace> {
    const directory = await mkdtemp(path.join(record, 'volume-'))
    let attached = false
    try {
      await this.disk(['attach', '-quiet', '-nobrowse', '-noautoopen', '-owners', 'on', '-mountpoint', directory, image])
      attached = true
      if (!await isApfsVolumeRoot(directory, this.config.commandTimeoutMs)) throw new ProjectIsolationError('project-copy-failed')
    } catch (error) {
      if (attached) await this.disk(['detach', '-quiet', directory]).catch(() => {})
      await removeEmpty(directory)
      throw error
    }
    return {
      directory,
      release: async () => {
        await this.disk(['detach', '-quiet', directory])
        await removeEmpty(directory)
      },
    }
  }

  private async populate(source: string, directory: string): Promise<void> {
    const metadata = path.join(source, '.git')
    const git = await entry(metadata)
    if (git && !git.isFile() && !git.isDirectory()) throw new ProjectIsolationError('project-copy-failed')
    const device = (await stat(source)).dev
    if (git) {
      const gitHome = await mkdtemp(path.join(directory, '.plancia-git-home-'))
      const staging = await mkdtemp(path.join(directory, '.plancia-git-clone-'))
      const runGit = (args: string[]) => nativeCommand(SEATBELT_EXECUTABLE, projectWriteArgs(directory, '/usr/bin/git', args), {
        cwd: directory,
        timeout: this.config.gitTimeoutMs,
        env: { PATH: '/usr/bin:/bin', LC_ALL: 'C', HOME: gitHome, TMPDIR: gitHome,
          GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', XCRUN_NO_CACHE: '1' },
      })
      try {
        await runGit(['clone', '--no-local', '--no-hardlinks', '--no-checkout', '--template=', '--', source, staging])
        await rename(path.join(staging, '.git'), path.join(directory, '.git'))
        await runGit(['reset', '--mixed', 'HEAD'])
      } finally {
        await removeEmpty(staging)
        await rm(gitHome, { recursive: true, force: true })
      }
    }
    for (const name of await readdir(source)) {
      if (name === '.git') continue
      await cp(path.join(source, name), path.join(directory, name), {
        recursive: true, dereference: false, verbatimSymlinks: true, force: false, errorOnExist: true,
        filter: async (file) => {
          if ((await lstat(file)).dev !== device) throw new ProjectIsolationError('project-copy-failed')
          return true
        },
      })
    }
  }
}
