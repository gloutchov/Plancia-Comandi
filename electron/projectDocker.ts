import { randomUUID } from 'node:crypto'
import { access, lstat, mkdtemp, rmdir } from 'node:fs/promises'
import path from 'node:path'
import type { ProjectIsolationConfig } from '../src/shared/appConfig'
import { nativeCommand, ProjectIsolationError } from './projectIsolationCommands'

const DOCKER = '/Applications/Docker.app/Contents/Resources/bin/docker'
const FILESYSTEM_CHECK = 'test "$(awk \'$2 == "/project" {print $3; exit}\' /proc/mounts)" = fuse.grpcfuse'
const CONTAINER_ID = /^[0-9a-f]{64}$/
const OWNER_LABEL = 'it.plancia.comandi.session'
const RESTRICTED_FLAGS = [
  '--network', 'none', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
  '--tmpfs', '/session-home:mode=1777', '--tmpfs', '/tmp:mode=1777', '--tmpfs', '/git:mode=1777',
  '--env', 'HOME=/session-home', '--env', 'TMPDIR=/tmp', '--env', 'TERM=xterm-256color',
  '--env', 'GIT_CONFIG_COUNT=1', '--env', 'GIT_CONFIG_KEY_0=safe.directory', '--env', 'GIT_CONFIG_VALUE_0=/project',
]

function bindMount(directory: string, readOnly = false): string {
  // Docker's --mount parser takes CSV, including quoted paths containing commas.
  const field = '"src=' + directory.replaceAll('"', '""') + '"'
  return 'type=bind,' + field + ',dst=/project,bind-recursive=disabled' + (readOnly ? ',readonly' : '')
}

export interface DockerProjectSession {
  command: string
  args: string[]
  env: NodeJS.ProcessEnv
  release(): Promise<void>
}

export class ProjectDocker {
  private readonly socket: string
  private readonly env: NodeJS.ProcessEnv

  constructor(home: string, private readonly userData: string, private readonly config: ProjectIsolationConfig) {
    this.socket = path.join(home, '.docker/run/docker.sock')
    // Docker inherits neither the user's Docker contexts/configuration nor host credentials.
    this.env = { PATH: '/usr/bin:/bin', LC_ALL: 'C', HOME: userData, TERM: 'xterm-256color' }
  }

  private base(): string[] {
    return ['--host', 'unix://' + this.socket, '--config', this.userData]
  }

  private run(...args: string[]) {
    return nativeCommand(DOCKER, [...this.base(), ...args], {
      cwd: this.userData, env: this.env, timeout: this.config.commandTimeoutMs,
    })
  }

  async preflight(): Promise<string> {
    try {
      await access(DOCKER)
      const socket = await lstat(this.socket)
      if (!socket.isSocket() || socket.uid !== process.getuid?.()) throw new Error('Unexpected Docker socket')
      if (await this.run('version', '--format', '{{.Server.Os}}/{{.Server.Arch}}') !== 'linux/arm64') {
        throw new Error('Unexpected Docker runtime')
      }
    } catch {
      throw new ProjectIsolationError('project-docker-unavailable')
    }

    let image: { Id?: string; Os?: string; Architecture?: string; Config?: { Volumes?: object | null } }
    try {
      image = JSON.parse(await this.run('image', 'inspect', '--format', '{{json .}}', this.config.dockerImage))
      if (!image.Id || !/^sha256:[0-9a-f]{64}$/.test(image.Id) || image.Os !== 'linux' ||
        image.Architecture !== 'arm64' || Object.keys(image.Config?.Volumes ?? {}).some(volume => volume !== '/git')) {
        throw new Error('Unexpected Docker image')
      }
    } catch {
      throw new ProjectIsolationError('project-image-unavailable')
    }

    // Probe with an empty ordinary directory first. VirtioFS must not touch the
    // dedicated disk image, because it may hold it open after container removal.
    const probe = await mkdtemp(path.join(this.userData, 'project-sharing-'))
    const name = 'plancia-probe-' + randomUUID()
    try {
      await this.run('run', '--name', name, '--label', OWNER_LABEL + '=' + name,
        '--rm', '--pull', 'never', ...RESTRICTED_FLAGS, '--mount', bindMount(probe, true),
        '--entrypoint', '/bin/sh', image.Id, '-ec', 'command -v git >/dev/null; ' + FILESYSTEM_CHECK)
    } catch {
      await this.removeOwned(name).catch(() => {})
      throw new ProjectIsolationError('project-grpc-required')
    } finally {
      await rmdir(probe).catch(() => {})
    }
    return image.Id
  }

  async start(directory: string, image: string): Promise<DockerProjectSession> {
    const name = 'plancia-session-' + randomUUID()
    let id: string
    try {
      const created = await this.run('create', '--name', name, '--label', OWNER_LABEL + '=' + name,
        '--pull', 'never', ...RESTRICTED_FLAGS, '--mount', bindMount(directory), '--workdir', '/project',
        '--user', String(process.getuid?.()) + ':' + String(process.getgid?.()),
        '--entrypoint', '/bin/sh', image, '-ec', FILESYSTEM_CHECK + '; exec /bin/sleep infinity')
      if (!CONTAINER_ID.test(created)) throw new Error('Invalid Docker container id')
      id = created
      await this.run('start', id)
      await this.run('exec', id, '/bin/sh', '-ec', FILESYSTEM_CHECK + '; test -w /project; command -v git >/dev/null')
    } catch {
      await this.removeOwned(name).catch(() => {})
      throw new ProjectIsolationError('project-protection-failed')
    }
    return {
      command: DOCKER,
      args: [...this.base(), 'exec', '--interactive', '--tty', id, '/bin/sh', '-i'],
      env: this.env,
      release: () => this.removeOwned(name),
    }
  }

  private async removeOwned(name: string): Promise<void> {
    const rows = await this.run('container', 'ls', '--all', '--no-trunc', '--quiet',
      '--filter', 'name=^/' + name + '$', '--filter', 'label=' + OWNER_LABEL + '=' + name)
    if (!rows) return
    if (!CONTAINER_ID.test(rows)) throw new Error('Docker container does not match the session')
    await this.run('container', 'rm', '--force', rows)
  }
}
