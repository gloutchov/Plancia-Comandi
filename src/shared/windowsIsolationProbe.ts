import path from 'node:path'

/** Minimum CurrentBuild.UBR for MXC ProcessContainer, from the published Windows table. */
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
  wslReady: boolean
  dockerPerUser: boolean
}

export interface WindowsIsolationAvailability {
  build: number | null
  updateBuildRevision: number | null
  mxcProcessContainer: boolean
  wsl: boolean
  dockerPerUser: boolean
  /** Protected profiles stay off until a later M45 batch enables them. */
  levels: { projectWrite: false; isolated: false }
}

export function perUserDockerExecutables(localAppData: string): string[] {
  return [
    path.join(localAppData, 'Docker', 'resources', 'bin', 'docker.exe'),
    path.join(localAppData, 'Programs', 'Docker', 'Docker', 'resources', 'bin', 'docker.exe'),
  ]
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

export function interpretWindowsIsolation(facts: WindowsIsolationFacts): WindowsIsolationAvailability {
  const build = facts.currentBuild != null && /^\d+$/.test(facts.currentBuild) ? Number(facts.currentBuild) : null
  const updateBuildRevision = facts.updateBuildRevision != null && Number.isInteger(facts.updateBuildRevision)
    ? facts.updateBuildRevision : null
  return {
    build,
    updateBuildRevision,
    mxcProcessContainer: facts.processModelDll && windowsBuildMeetsMxc(build, updateBuildRevision),
    wsl: facts.wslReady,
    dockerPerUser: facts.dockerPerUser,
    levels: { projectWrite: false, isolated: false },
  }
}
