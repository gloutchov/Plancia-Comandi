import { execFile } from 'node:child_process'

const MAX_COMMAND_OUTPUT = 256 * 1024

export function nativeCommand(file: string, args: readonly string[], options: {
  cwd: string
  timeout: number
  env?: NodeJS.ProcessEnv
  input?: string
}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, {
      cwd: options.cwd, timeout: options.timeout, maxBuffer: MAX_COMMAND_OUTPUT, encoding: 'utf8',
      env: options.env ?? { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LC_ALL: 'C' },
    }, (error, stdout) => {
      if (error) reject(error)
      else resolve(stdout.trim())
    })
    child.stdin?.on('error', () => { /* A utility may exit before consuming its input. */ })
    child.stdin?.end(options.input)
  })
}

export type ProjectIsolationErrorCode =
  | 'bad-cwd' | 'project-isolation-unavailable' | 'project-copy-required' | 'project-copy-failed' | 'project-volume-busy'
  | 'project-docker-unavailable' | 'project-image-unavailable' | 'project-grpc-required' | 'project-protection-failed'
  | 'helper-blocked' | 'project-acl-timeout' | 'project-acl-consent'
  | 'project-tree-too-large' | 'project-hardlink' | 'project-reparse'

export class ProjectIsolationError extends Error {
  /** `detail` is the user-facing code when it is more specific than `code`, such as helper-blocked:1260:<sha>:<place>. */
  constructor(readonly code: ProjectIsolationErrorCode, readonly detail?: string) {
    super(detail ?? code)
  }
}

export function projectIsolationSupported(platform = process.platform, arch = process.arch): boolean {
  return platform === 'darwin' && arch === 'arm64'
}

// Default-deny also covers Unix sockets, Apple Events and Mach service lookups.
// The PTY descriptors are opened by node-pty before entering this profile.
const PROJECT_WRITE_PROFILE = [
  '(version 1)',
  '(deny default)',
  '(allow process-exec process-fork file-read* sysctl-read)',
  '(allow file-write* (subpath (param "PROJECT")) (literal "/dev/null"))',
  '(allow file-ioctl)',
  '(allow network-outbound (remote tcp) (remote udp))',
].join('\n')

export const SEATBELT_EXECUTABLE = '/usr/bin/sandbox-exec'

export function projectWriteArgs(directory: string, command: string, args: readonly string[]): string[] {
  return ['-p', PROJECT_WRITE_PROFILE, '-D', 'PROJECT=' + directory, command, ...args]
}
