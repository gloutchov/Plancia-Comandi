import path from 'node:path'

export interface WindowsIsolationFacts {
  currentBuild: string | null
  updateBuildRevision: number | null
}

export interface WindowsIsolationAvailability {
  build: number | null
  updateBuildRevision: number | null
  /** The 1.5 s deadline won. False when the host was read, even if the build is absent. */
  timedOut: boolean
  /**
   * These flags stay false. Project-write is offered through windowsProjectWriteAvailable.
   * Isolated environment is not part of 0.5.0.
   */
  levels: { projectWrite: false; isolated: false }
}

/** Absolute reg.exe. Never rely on PATH. SystemRoot falls back to C:\Windows. */
export function windowsRegExecutable(systemRoot: string | undefined): string {
  const root = systemRoot && systemRoot.trim().length > 0 ? systemRoot : 'C:\\Windows'
  return path.win32.join(root, 'System32', 'reg.exe')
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
  return { currentBuild: null, updateBuildRevision: null }
}

export function interpretWindowsIsolation(facts: WindowsIsolationFacts, timedOut = false): WindowsIsolationAvailability {
  const build = facts.currentBuild != null && /^\d+$/.test(facts.currentBuild) ? Number(facts.currentBuild) : null
  const updateBuildRevision = facts.updateBuildRevision != null && Number.isInteger(facts.updateBuildRevision)
    ? facts.updateBuildRevision : null
  return {
    build,
    updateBuildRevision,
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
