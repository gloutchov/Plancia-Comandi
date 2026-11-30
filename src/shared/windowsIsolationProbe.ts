import path from 'node:path'

/**
 * Minimum CurrentBuild.UBR for MXC ProcessContainer.
 * Source: https://github.com/microsoft/mxc/blob/main/docs/backends/process-container/os-version-support.md
 * That table includes 24H2 26100.9278, 25H2 26200.9278, 26H2 26300.9550 and 26H1 28000.2804.
 */
export const MXC_PROCESS_CONTAINER_BUILDS = [
  { build: 26100, ubr: 9278 },
  { build: 26200, ubr: 9278 },
  { build: 26300, ubr: 9550 },
  { build: 28000, ubr: 2804 },
] as const

export interface WindowsIsolationFacts {
  currentBuild: string | null
  updateBuildRevision: number | null
  processModelDll: boolean
  /** HKCU Lxss exists: a distro is registered. It does not mean WSL is running. */
  wslRegistered: boolean
  dockerPerUser: boolean
}

export interface WindowsIsolationAvailability {
  build: number | null
  updateBuildRevision: number | null
  mxcProcessContainer: boolean
  /** A registered WSL distro, not a running engine. */
  wslRegistered: boolean
  dockerPerUser: boolean
  /** The 1.5 s deadline won. False when the host was read, even if every feature is absent. */
  timedOut: boolean
  /** Protected profiles stay off until a later M45 batch enables them. */
  levels: { projectWrite: false; isolated: false }
}

/**
 * Per-user Docker Desktop installs under %LOCALAPPDATA%\Programs\DockerDesktop
 * (https://docs.docker.com/desktop/setup/install/windows-install/).
 * The CLI is <application directory>\resources\bin\docker.exe, the same relative
 * layout as the all-users install (https://github.com/docker/for-win/issues/14596).
 */
export function perUserDockerExecutables(localAppData: string): string[] {
  return [
    path.win32.join(localAppData, 'Programs', 'DockerDesktop', 'resources', 'bin', 'docker.exe'),
  ]
}

/** Absolute reg.exe. Never rely on PATH. SystemRoot falls back to C:\Windows. */
export function windowsRegExecutable(systemRoot: string | undefined): string {
  const root = systemRoot && systemRoot.trim().length > 0 ? systemRoot : 'C:\\Windows'
  return path.win32.join(root, 'System32', 'reg.exe')
}

export function windowsBuildMeetsMxc(build: number | null, ubr: number | null): boolean {
  if (build == null || ubr == null || !Number.isInteger(build) || !Number.isInteger(ubr)) return false
  const row = MXC_PROCESS_CONTAINER_BUILDS.find(item => item.build === build)
  return row != null && ubr >= row.ubr
}

export function parseWindowsVersionQuery(text: string): { currentBuild: string | null; updateBuildRevision: number | null } {
  const build = /CurrentBuild\s+REG_SZ\s+(\d+)/.exec(text)
  const ubr = /UBR\s+REG_DWORD\s+(0x[0-9a-fA-F]+|\d+)/.exec(text)
  const raw = ubr?.[1]
  const parsed = raw == null ? null : raw.startsWith('0x') ? Number.parseInt(raw.slice(2), 16) : Number(raw)
  return {
    currentBuild: build?.[1] ?? null,
    updateBuildRevision: parsed != null && Number.isInteger(parsed) ? parsed : null,
  }
}

export function emptyWindowsIsolationFacts(): WindowsIsolationFacts {
  return {
    currentBuild: null, updateBuildRevision: null, processModelDll: false, wslRegistered: false, dockerPerUser: false,
  }
}

export function interpretWindowsIsolation(facts: WindowsIsolationFacts, timedOut = false): WindowsIsolationAvailability {
  const build = facts.currentBuild != null && /^\d+$/.test(facts.currentBuild) ? Number(facts.currentBuild) : null
  const updateBuildRevision = facts.updateBuildRevision != null && Number.isInteger(facts.updateBuildRevision)
    ? facts.updateBuildRevision : null
  return {
    build,
    updateBuildRevision,
    mxcProcessContainer: facts.processModelDll && windowsBuildMeetsMxc(build, updateBuildRevision),
    wslRegistered: facts.wslRegistered,
    dockerPerUser: facts.dockerPerUser,
    timedOut,
    levels: { projectWrite: false, isolated: false },
  }
}

/** Resolves with timedOut when work does not settle before timeoutMs. A settled failure is not a timeout. */
export function probeWithin(work: Promise<WindowsIsolationFacts>, timeoutMs: number): Promise<WindowsIsolationAvailability> {
  return new Promise(resolve => {
    let settled = false
    const finish = (value: WindowsIsolationAvailability) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => finish(interpretWindowsIsolation(emptyWindowsIsolationFacts(), true)), timeoutMs)
    work.then(
      facts => finish(interpretWindowsIsolation(facts, false)),
      () => finish(interpretWindowsIsolation(emptyWindowsIsolationFacts(), false)),
    )
  })
}
