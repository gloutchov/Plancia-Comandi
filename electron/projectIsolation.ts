import path from 'node:path'
import type { ProjectIsolationConfig } from '../src/shared/appConfig'
import type { SessionMode, ShellChoice } from '../src/shared/types'
import { ProjectDocker } from './projectDocker'
import {
  nativeCommand, ProjectIsolationError, projectWriteArgs, SEATBELT_EXECUTABLE,
} from './projectIsolationCommands'
import { ProjectWorkspaces } from './projectWorkspaces'

export interface ProtectedLaunch {
  mode: Exclude<SessionMode, 'standard'>
  command: string
  args: string[]
  directory: string
  env: NodeJS.ProcessEnv
  /** Prebuilt Windows command line for node-pty. An argv array would split a quoted Program Files path. */
  windowsCommandLine?: string
  /** SHA-256 of the helper that will be started. Shown to the user if policy blocks it. */
  helperSha?: string
  /** Installed and development helpers stay in resources. Only the portable build uses LocalAppData. */
  helperPlace?: 'resources' | 'portable'
  /** Reread the helper bytes immediately before spawn. False means do not start it. */
  confirmHelper?(): boolean
  release(): Promise<void>
}

export class ProjectIsolation {
  private readonly workspaces: ProjectWorkspaces
  private readonly docker: ProjectDocker

  constructor(home: string, userData: string, private readonly config: ProjectIsolationConfig) {
    this.workspaces = new ProjectWorkspaces(userData, config)
    this.docker = new ProjectDocker(home, userData, config)
  }

  async prepare(mode: ProtectedLaunch['mode'], source: string, useCopy: boolean, shell: ShellChoice,
    env: NodeJS.ProcessEnv): Promise<ProtectedLaunch> {
    const image = mode === 'isolated' ? await this.docker.preflight() : undefined
    const workspace = await this.workspaces.acquire(source, useCopy)
    try {
      const directory = workspace.directory
      if (image) {
        const container = await this.docker.start(directory, image)
        return {
          mode, directory, command: container.command, args: container.args, env: container.env,
          release: async () => {
            // If Docker did not remove our container, preserve its mounted image.
            await container.release()
            await workspace.release()
          },
        }
      }
      const command = SEATBELT_EXECUTABLE
      await nativeCommand(command, projectWriteArgs(directory, '/usr/bin/true', []), {
        cwd: directory, timeout: this.config.commandTimeoutMs,
      })
      const protectedEnv = Object.fromEntries(Object.entries(env).filter(([key]) => !/^(DYLD_|LD_|SSH_AUTH_SOCK$)/.test(key)))
      return {
        mode, directory, command, args: projectWriteArgs(directory, shell.command, shell.args),
        env: { ...protectedEnv, TMPDIR: directory + path.sep },
        release: workspace.release,
      }
    } catch (error) {
      await workspace.release().catch(() => {})
      if (error instanceof ProjectIsolationError) throw error
      throw new ProjectIsolationError('project-protection-failed')
    }
  }
}
