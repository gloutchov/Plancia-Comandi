import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import type { BrowserWindow } from 'electron'
import type { IPty } from 'node-pty'
import type { Terminal } from '@xterm/headless'
import { listActiveParents } from './children'
import { ChildProcessPoller } from './childPolling'
import { closeShellTree, runTaskkill } from '../src/shared/windowsShellClose'
import { createScreen, readScreen } from './screen'
import { CustomPatternMatcher } from './customPatterns'
import { reportDiagnostic } from './diagnostics'
import type { ProjectIsolation, ProtectedLaunch } from './projectIsolation'
import { ProjectIsolationError } from './projectIsolationCommands'
import type { SettingsStore } from './settings'
import { migrateWindowsShellId } from '../src/shared/shellSelection'
import { absoluteWindowsPath, helperBlockedCode, launcherFailureCode, sameWindowsPath } from '../src/shared/windowsProjectWrite'
import { windowsPathsOverlap } from '../src/shared/windowsPathPolicy'
import { prepareWindowsProjectWrite } from './windowsProjectLaunch'
import type { ChildPollingLimits, ProcessSnapshotLimits, SessionLimits, StatusPatternLimits } from '../src/shared/appConfig'
import type { ProjectWriteRoots } from '../src/shared/windowsProjectWrite'
import {
  ActivityTracker,
  TitleParser,
  classifyTitle,
  detectSessionStatus,
  shouldNotify,
  stabilizePhase,
} from '../src/shared/status'
import { translate } from '../src/shared/i18n'
import type {
  CreateResult,
  CreateSessionInput,
  CustomPatternWarning,
  Phase,
  ScreenMode,
  SessionEvaluation,
  SessionInfo,
  SessionSnapshot,
  ShellChoice,
  TerminalSnapshot,
} from '../src/shared/types'

const require = createRequire(import.meta.url)

type PtyModule = typeof import('node-pty')

function loadPty(): PtyModule | null {
  try {
    return require('node-pty') as PtyModule
  } catch (error) {
    reportDiagnostic('pty-load-failed', error)
    return null
  }
}

interface LiveSession {
  id: string
  name: string
  autoName: boolean
  index: number
  cwd: string
  shellId: string
  labelKey: string
  pid: number | null
  pty: IPty | null
  screen: Terminal | null
  parser: TitleParser
  tracker: ActivityTracker
  title: string
  titleChangedAt: number | null
  screenText: string
  screenMode: ScreenMode
  hasActiveChild: boolean | null
  backlog: string
  seq: number
  attentionUntil: number
  phase: Phase
  reason: string
  badge: boolean
  exitCode: number | null
  createdAt: number
  evaluation: SessionEvaluation
  exited: boolean
  busySince: number | null
  closing: boolean
  error?: string
  patternWarning?: CustomPatternWarning
  protectedLaunch?: ProtectedLaunch
  mode?: ProtectedLaunch['mode']
  protectedClosed?: Promise<void>
  completeProtectedClose?: () => void
}

function childEnv(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value !== 'string') continue
    if (key === 'ELECTRON_RUN_AS_NODE') continue
    env[key] = value
  }
  env.TERM = 'xterm-256color'
  env.COLORTERM = 'truecolor'
  env.TERM_PROGRAM = 'plancia-comandi'
  if (!env.LANG && !env.LC_ALL) env.LANG = 'C.UTF-8'
  return env
}

export class SessionManager {
  private sessions = new Map<string, LiveSession>()
  private order: string[] = []
  private nextIndex = 1
  private watchingId: string | null = null
  private windowFocused = true
  private pty: PtyModule | null
  private statusTimer: NodeJS.Timeout | undefined
  private statusRevision = 0
  private evaluationSequence = 0
  private lastEvaluationClock: { wall: number; monotonic: number } | null = null
  private lastStatusPublish = Number.NEGATIVE_INFINITY
  private disposed = false
  private childPoller: ChildProcessPoller
  private processDetectionUnavailable = false
  private patternMatcher: CustomPatternMatcher
  private projectOpening = new Set<Promise<CreateResult>>()
  /** Real paths reserved while a project-write open is still in progress. */
  private reservedProjectWrites = new Set<string>()
  private projectCleanup = new Set<Promise<void>>()
  private projectStopping = false

  constructor(
    private deps: {
      getWindow: () => BrowserWindow | null
      settings: SettingsStore
      shells: ShellChoice[]
      home: string
      notify: (title: string, body: string, sessionId: string) => void
      onSessionLifecycleChanged?: () => void
      maxWriteChars: number
      statusPatternLimits: StatusPatternLimits
      childPollingLimits: ChildPollingLimits
      sessionLimits: SessionLimits
      processSnapshotLimits: ProcessSnapshotLimits
      projectIsolation?: ProjectIsolation
      windowsProjectWrite?: {
        localAppData: string
        sourceExe: string
        sourceManifest: string
        systemRoot: string
        roots: ProjectWriteRoots
        placement?: 'resources' | 'portable'
        prepare?: typeof prepareWindowsProjectWrite
      }
    },
    ptyModule: PtyModule | null = loadPty(),
  ) {
    this.pty = ptyModule
    this.patternMatcher = new CustomPatternMatcher(deps.statusPatternLimits, deps.sessionLimits.maxSessions, () => this.tick())
    this.childPoller = new ChildProcessPoller({
      limits: deps.childPollingLimits,
      hasLiveSessions: () => this.liveSessions().length > 0,
      readParents: signal => listActiveParents(signal, deps.processSnapshotLimits),
      onSnapshot: (parents, unavailable) => this.applyChildSnapshot(parents, unavailable),
      onError: error => reportDiagnostic('process-snapshot-failed', error),
    })
  }

  dispose(): void {
    this.disposed = true
    clearInterval(this.statusTimer)
    this.statusTimer = undefined
    this.childPoller.dispose()
    void this.patternMatcher.dispose()
    for (const session of this.sessions.values()) {
      try {
        session.pty?.kill()
      } catch {
        // already gone
      }
      this.releaseProtected(session)
      session.screen?.dispose()
    }
    this.sessions.clear()
    this.deps.onSessionLifecycleChanged?.()
  }

  list(): SessionInfo[] {
    return this.order.flatMap((id) => {
      const session = this.sessions.get(id)
      return session ? [this.toInfo(session)] : []
    })
  }

  snapshot(): SessionSnapshot {
    return { revision: ++this.statusRevision, sessions: this.list() }
  }

  hasRunningSessions(): boolean {
    for (const session of this.sessions.values()) {
      if (!session.exited && session.pid !== null) return true
    }
    return false
  }

  ptyAvailable(): boolean {
    return this.pty != null
  }

  create(input: CreateSessionInput): CreateResult {
    if (input.mode && input.mode !== 'standard') return { ok: false, error: 'project-isolation-unavailable' }
    if (!this.pty) return { ok: false, error: 'pty-missing' }
    if (this.sessions.size + this.projectOpening.size >= this.deps.sessionLimits.maxSessions) {
      return { ok: false, error: 'max-sessions' }
    }
    return this.spawnSession(input)
  }

  open(input: CreateSessionInput): CreateResult | Promise<CreateResult> {
    if (!input.mode || input.mode === 'standard') return this.create(input)
    if (process.platform === 'win32') {
      if (input.mode !== 'project-write' || !this.deps.windowsProjectWrite || this.projectStopping) {
        return { ok: false, error: 'project-isolation-unavailable' }
      }
      if (!this.pty) return { ok: false, error: 'pty-missing' }
      if (this.sessions.size + this.projectOpening.size >= this.deps.sessionLimits.maxSessions) {
        return { ok: false, error: 'max-sessions' }
      }
      const opening = this.openWindowsProjectWrite(input, this.deps.windowsProjectWrite)
      this.projectOpening.add(opening)
      void opening.then(() => this.projectOpening.delete(opening), () => this.projectOpening.delete(opening))
      return opening
    }
    if (!this.deps.projectIsolation || this.projectStopping) return { ok: false, error: 'project-isolation-unavailable' }
    if (!this.pty) return { ok: false, error: 'pty-missing' }
    if (this.sessions.size + this.projectOpening.size >= this.deps.sessionLimits.maxSessions) {
      return { ok: false, error: 'max-sessions' }
    }
    const opening = this.openProtected(input, input.mode, this.deps.projectIsolation)
    this.projectOpening.add(opening)
    void opening.then(() => this.projectOpening.delete(opening), () => this.projectOpening.delete(opening))
    return opening
  }

  hasProtectedResources(): boolean {
    return this.projectOpening.size > 0 || this.projectCleanup.size > 0
      || [...this.sessions.values()].some(session => session.protectedLaunch)
  }

  async finishProtectedSessions(): Promise<void> {
    this.projectStopping = true
    await Promise.allSettled(this.projectOpening)
    for (const session of this.sessions.values()) {
      if (!session.protectedLaunch) continue
      try { session.pty?.kill() } catch { /* The PTY may have already exited. */ }
      this.releaseProtected(session)
    }
    await Promise.allSettled(this.projectCleanup)
  }

  private async openWindowsProjectWrite(input: CreateSessionInput, paths: {
    localAppData: string
    sourceExe: string
    sourceManifest: string
    systemRoot: string
    roots: ProjectWriteRoots
    placement?: 'resources' | 'portable'
    prepare?: typeof prepareWindowsProjectWrite
  }): Promise<CreateResult> {
    const shell = this.selectedShell(input)
    if (!shell) return { ok: false, error: 'bad-shell' }
    const requested = input.cwd?.trim() ?? ''
    if (!absoluteWindowsPath(requested)) return { ok: false, error: 'bad-cwd' }
    if (input.aclConsent !== true || !input.aclConsentPath || !sameWindowsPath(input.aclConsentPath, requested)) {
      return { ok: false, error: 'project-acl-consent' }
    }
    const real = await fs.promises.realpath(requested).catch(() => '')
    if (!real) return { ok: false, error: 'bad-cwd' }
    const held = [...this.reservedProjectWrites]
    for (const session of this.sessions.values()) {
      if (session.mode !== 'project-write' || session.exited || !session.cwd) continue
      held.push(session.cwd)
    }
    if (held.some(folder => windowsPathsOverlap(real, folder))) return { ok: false, error: 'project-overlap' }
    this.reservedProjectWrites.add(real)
    let launch: ProtectedLaunch | undefined
    try {
      const prepare = paths.prepare ?? prepareWindowsProjectWrite
      launch = await prepare({
        cwd: requested, shell, env: childEnv(), ...paths,
      })
      if (this.projectStopping) return { ok: false, error: 'project-protection-failed' }
      const result = this.spawnSession({ ...input, cwd: requested }, launch)
      if (result.ok) launch = undefined
      return result
    } catch (error) {
      if (error instanceof ProjectIsolationError) return { ok: false, error: error.detail ?? error.code }
      reportDiagnostic('project-isolation-failed', error)
      return { ok: false, error: 'project-protection-failed' }
    } finally {
      this.reservedProjectWrites.delete(real)
      if (launch) await launch.release().catch(error => reportDiagnostic('project-isolation-cleanup-failed', error))
    }
  }

  private async openProtected(input: CreateSessionInput, mode: ProtectedLaunch['mode'], isolation: ProjectIsolation): Promise<CreateResult> {
    const shell = this.selectedShell(input)
    if (!shell) return { ok: false, error: 'bad-shell' }
    const requested = input.cwd?.trim()
    if (!requested || !path.isAbsolute(requested)) return { ok: false, error: 'bad-cwd' }
    let source: string
    try {
      source = await fs.promises.realpath(requested)
      if (!this.validDirectory(source)) return { ok: false, error: 'bad-cwd' }
    } catch {
      return { ok: false, error: 'bad-cwd' }
    }
    let launch: ProtectedLaunch | undefined
    try {
      launch = await isolation.prepare(mode, source, input.useWorkspaceCopy === true, shell, childEnv())
      if (this.projectStopping) return { ok: false, error: 'project-protection-failed' }
      const result = this.spawnSession({ ...input, cwd: source }, launch)
      if (result.ok) launch = undefined
      return result
    } catch (error) {
      if (error instanceof ProjectIsolationError) return { ok: false, error: error.detail ?? error.code }
      reportDiagnostic('project-isolation-failed', error)
      return { ok: false, error: 'project-protection-failed' }
    } finally {
      if (launch) await launch.release().catch(error => reportDiagnostic('project-isolation-cleanup-failed', error))
    }
  }

  private selectedShell(input: CreateSessionInput): ShellChoice | undefined {
    const requestedId = migrateWindowsShellId(input.shellId || this.deps.settings.data.lastShellId)
    return this.deps.shells.find(item => item.id === requestedId) ?? this.deps.shells[0]
  }

  private validDirectory(directory: string): boolean {
    // An Electron asar archive reports as a directory, but a child process cannot use it.
    const insideArchive = directory.includes(path.sep + 'app.asar' + path.sep) || directory.endsWith(path.sep + 'app.asar')
    return !insideArchive && fs.existsSync(directory) && fs.statSync(directory).isDirectory()
  }

  private spawnSession(input: CreateSessionInput, launch?: ProtectedLaunch): CreateResult {
    if (!this.pty) return { ok: false, error: 'pty-missing' }
    const shell = this.selectedShell(input)
    if (!shell) return { ok: false, error: 'bad-shell' }
    const cwd = (input.cwd || this.deps.settings.data.lastCwd || this.deps.home).trim() || this.deps.home
    const directory = launch?.directory ?? cwd
    try {
      if (!this.validDirectory(directory)) return { ok: false, error: 'bad-cwd' }
    } catch {
      return { ok: false, error: 'bad-cwd' }
    }

    const id = randomUUID()
    const index = this.nextIndex++
    const customName = input.name?.trim().slice(0, 80) ?? ''
    const createdAt = Date.now()
    const session: LiveSession = {
      id,
      name: customName || `Terminal ${index}`,
      autoName: customName.length === 0,
      index,
      cwd: directory,
      shellId: shell.id,
      labelKey: shell.labelKey,
      pid: null,
      pty: null,
      screen: null,
      parser: new TitleParser(),
      tracker: new ActivityTracker(),
      title: '',
      titleChangedAt: null,
      screenText: '',
      screenMode: 'normal',
      hasActiveChild: null,
      backlog: '',
      seq: 0,
      attentionUntil: 0,
      phase: 'starting',
      reason: 'startup-grace',
      badge: false,
      exitCode: null,
      createdAt,
      evaluation: { sequence: ++this.evaluationSequence, evaluatedAt: createdAt, monotonicMs: performance.now(), lastOutputAt: null },
      exited: false,
      busySince: null,
      closing: false,
      protectedLaunch: launch,
      mode: launch?.mode,
    }
    if (launch) session.protectedClosed = new Promise(resolve => { session.completeProtectedClose = resolve })

    if (launch?.confirmHelper && !launch.confirmHelper()) return { ok: false, error: 'helper-blocked' }

    try {
      session.screen = createScreen(80, 24)
      session.pty = this.pty.spawn(launch?.command ?? shell.command, launch?.windowsCommandLine ?? launch?.args ?? [...shell.args], {
        name: 'xterm-256color',
        cols: 80,
        rows: 24,
        cwd: directory,
        env: launch?.env ?? childEnv(),
        // The shipped conpty.dll does not call child_process.fork on close. runAsNode stays off.
        ...(process.platform === 'win32' ? { useConptyDll: true } : {}),
      })
      session.pid = session.pty.pid
    } catch (error) {
      session.screen?.dispose()
      reportDiagnostic('pty-spawn-failed', error)
      // conpty.cc throws "Cannot create process, error code: N" from pty.connect
      // before spawn returns, so this catch is the synchronous failure path.
      const blocked = helperBlockedCode(error instanceof Error ? error : { message: '' })
      if (launch?.windowsCommandLine && blocked) {
        const sha = launch.helperSha ?? ''
        const place = launch.helperPlace === 'portable' ? 'portable' : 'resources'
        return { ok: false, error: sha ? `helper-blocked:${blocked}:${sha}:${place}` : 'helper-blocked' }
      }
      return { ok: false, error: 'pty-spawn-failed' }
    }

    session.pty.onData((data) => this.onData(session, data))
    session.pty.onExit(({ exitCode }) => this.onExit(session, exitCode))

    this.sessions.set(id, session)
    this.order.push(id)
    this.deps.settings.update({ lastShellId: shell.id, lastCwd: cwd })
    this.push()
    this.syncSessionLifecycle()
    return { ok: true, session: this.toInfo(session) }
  }

  write(id: string, data: string): void {
    if (typeof data !== 'string' || !data) return
    const session = this.sessions.get(id)
    if (!session || session.exited) return
    const limit = this.deps.maxWriteChars
    const payload = data.length > limit ? data.slice(0, limit) : data
    try {
      session.pty?.write(payload)
    } catch (error) {
      reportDiagnostic('pty-write-failed', error)
    }
  }

  resize(id: string, cols: number, rows: number): void {
    if (!Number.isInteger(cols) || !Number.isInteger(rows)) return
    if (cols < 2 || rows < 2 || cols > 500 || rows > 200) return
    const session = this.sessions.get(id)
    if (!session || session.exited) return
    try {
      session.screen?.resize(cols, rows)
    } catch {
      // The headless screen is only a status aid.
    }
    try {
      session.pty?.resize(cols, rows)
    } catch (error) {
      reportDiagnostic('pty-resize-failed', error)
    }
  }

  rename(id: string, name: string): void {
    const session = this.sessions.get(id)
    if (!session || typeof name !== 'string') return
    const trimmed = name.trim().slice(0, 80)
    if (!trimmed) return
    session.name = trimmed
    session.autoName = false
    this.push()
  }

  close(id: string): void | Promise<void> {
    const session = this.sessions.get(id)
    if (!session) return
    this.patternMatcher.cancel(id)
    if (session.exited || !session.pty) {
      this.remove(id)
      return session.protectedClosed
    }
    session.closing = true
    this.syncSessionLifecycle()
    const pty = session.pty
    // IPty.pid is the console shell: WindowsTerminal copies the agent's innerPid into pid.
    void closeShellTree(process.platform, session.pid ?? pty.pid, () => {
      pty.kill()
    }, runTaskkill, process.env.SystemRoot).catch(() => {
      this.remove(id)
    })
    setTimeout(() => {
      if (this.sessions.has(id)) this.remove(id)
    }, 900)
    return session.protectedClosed
  }

  subscribe(id: string): TerminalSnapshot {
    const session = this.sessions.get(id)
    if (!session) return { seq: 0, data: '' }
    return { seq: session.seq, data: session.backlog }
  }

  setWatching(id: string | null, windowFocused: boolean): void {
    const regainedFocus = windowFocused && !this.windowFocused
    this.watchingId = id
    this.windowFocused = windowFocused
    const session = id ? this.sessions.get(id) : undefined
    const clearBadge = session?.badge === true && windowFocused
    if (session && clearBadge) session.badge = false
    if (regainedFocus) this.tick({ publish: true })
    else if (clearBadge) this.push()
  }

  retick(): void {
    this.tick()
  }

  resumeStatus(): void {
    this.tick({ publish: true, resume: true })
  }

  private onData(session: LiveSession, data: string): void {
    session.seq += 1
    session.backlog += data
    if (session.backlog.length > this.deps.sessionLimits.maxBacklogChars) {
      session.backlog = session.backlog.slice(-this.deps.sessionLimits.retainedBacklogChars)
    }
    const now = Date.now()
    const config = this.deps.settings.data.status
    for (const title of session.parser.push(data)) {
      session.title = title
      session.titleChangedAt = now
      if (classifyTitle(title) === 'busy') session.tracker.markActivity(now)
    }
    session.tracker.noteOutput(now, data, config)
    try {
      session.screen?.write(data)
    } catch {
      // Screen parsing is best-effort.
    }
    const win = this.deps.getWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send('terminal:data', { id: session.id, seq: session.seq, data })
    }
  }

  private onExit(session: LiveSession, exitCode: number): void {
    this.patternMatcher.cancel(session.id)
    session.patternWarning = undefined
    session.exited = true
    session.exitCode = exitCode
    if (session.mode === 'project-write') {
      const launcher = launcherFailureCode(exitCode)
      if (launcher) session.error = launcher
    }
    session.phase = 'exited'
    session.reason = 'process-exited'
    session.evaluation = this.evaluateAt(Date.now(), session)
    session.hasActiveChild = false
    session.pid = null
    this.releaseProtected(session)
    this.syncSessionLifecycle()
    if (session.closing) this.remove(session.id)
    else this.push()
  }

  private remove(id: string): void {
    const session = this.sessions.get(id)
    if (!session) return
    this.patternMatcher.cancel(id)
    this.releaseProtected(session)
    session.screen?.dispose()
    this.sessions.delete(id)
    this.order = this.order.filter((item) => item !== id)
    this.syncSessionLifecycle()
    this.push()
  }

  private releaseProtected(session: LiveSession): void {
    const launch = session.protectedLaunch
    if (!launch) return
    session.protectedLaunch = undefined
    const cleanup = launch.release().catch(error => {
      reportDiagnostic('project-isolation-cleanup-failed', error)
      session.error = session.mode === 'project-write' ? 'project-acl-remove-failed' : 'project-volume-busy'
      this.push()
    })
    this.projectCleanup.add(cleanup)
    void cleanup.finally(() => {
      this.projectCleanup.delete(cleanup)
      session.completeProtectedClose?.()
    })
  }

  private evaluateAt(now: number, session: LiveSession, monotonicMs = performance.now()): SessionEvaluation {
    return { sequence: ++this.evaluationSequence, evaluatedAt: now, monotonicMs, lastOutputAt: session.tracker.lastOutputAt }
  }

  private tick({ publish = false, resume = false } = {}): void {
    if (this.disposed) return
    const live = this.liveSessions()
    if (live.length === 0) {
      if (publish) this.push()
      return
    }
    const now = Date.now()
    const monotonic = performance.now()
    const previousClock = this.lastEvaluationClock
    const staleAfter = this.deps.sessionLimits.statusStaleAfterMs
    const recovery = resume || (previousClock !== null && (
      now < previousClock.wall || now - previousClock.wall >= staleAfter || monotonic - previousClock.monotonic >= staleAfter
    ))
    this.lastEvaluationClock = { wall: now, monotonic }
    const settings = this.deps.settings.data
    const config = settings.status
    this.patternMatcher.setPatterns(config)
    let changed = false
    for (const session of live) {
      if (recovery) {
        changed ||= session.badge
        session.badge = false
        session.busySince = null
        session.attentionUntil = 0
      }
      if (session.screen) {
        try {
          const snap = readScreen(session.screen)
          session.screenText = snap.text
          session.screenMode = snap.mode
        } catch {
          session.screenMode = 'unknown'
        }
      }
      const custom = this.patternMatcher.evaluate(session.id, session.screenText)
      if (custom.warning !== session.patternWarning) {
        session.patternWarning = custom.warning
        changed = true
      }
      const detected = detectSessionStatus(
        {
          now,
          startedAt: session.createdAt,
          exited: false,
          lastOutputAt: session.tracker.lastOutputAt,
          lastActivityAt: session.tracker.lastActivityAt,
          visibleText: session.screenText,
          title: session.title,
          titleChangedAt: session.titleChangedAt,
          screenMode: session.screenMode,
          hasActiveChild: session.hasActiveChild,
        },
        config,
        custom.matches,
      )
      const stable = stabilizePhase(detected, session.attentionUntil, now, config.attentionHoldMs)
      session.attentionUntil = stable.attentionUntil
      session.evaluation = this.evaluateAt(now, session, monotonic)
      if (stable.result.phase === session.phase && stable.result.reason === session.reason) continue

      const previous = session.phase
      const next = stable.result.phase
      if (!recovery && previous !== 'busy' && next === 'busy') session.busySince = now
      const watching = this.windowFocused && this.watchingId === session.id
      if (
        !recovery && (next !== 'idle' || session.busySince !== null) && shouldNotify({
          previous,
          next,
          watching,
          busyStartedAt: session.busySince,
          now,
          minBusyForNotifyMs: config.minBusyForNotifyMs,
        })
      ) {
        if (settings.notifyBadge) session.badge = true
        if (settings.notifyDesktop) this.notify(session, next)
      }
      if (next === 'busy' || next === 'starting') session.badge = false
      session.phase = next
      session.reason = stable.result.reason
      changed = true
    }
    if (publish || changed || monotonic - this.lastStatusPublish >= this.deps.sessionLimits.statusHeartbeatMs) this.push()
  }

  private notify(session: LiveSession, phase: Phase): void {
    const locale = this.deps.settings.data.locale
    const name = this.displayName(session)
    if (phase === 'attention') {
      this.deps.notify(
        translate(locale, 'notifyAttentionTitle'),
        translate(locale, 'notifyAttentionBody', { name }),
        session.id,
      )
      return
    }
    this.deps.notify(translate(locale, 'notifyIdleTitle'), translate(locale, 'notifyIdleBody', { name }), session.id)
  }

  private displayName(session: LiveSession): string {
    if (!session.autoName) return session.name
    return translate(this.deps.settings.data.locale, 'defaultSession', { n: session.index })
  }

  private syncSessionLifecycle(): void {
    const running = !this.disposed && this.liveSessions().length > 0
    if (running) {
      this.statusTimer ??= setInterval(() => this.tick(), this.deps.sessionLimits.statusIntervalMs)
    } else {
      clearInterval(this.statusTimer)
      this.statusTimer = undefined
      this.lastEvaluationClock = null
    }
    this.childPoller.sync()
    this.deps.onSessionLifecycleChanged?.()
  }

  private liveSessions(): LiveSession[] {
    return [...this.sessions.values()].filter(session => !session.exited && !session.closing && session.pid !== null)
  }

  private applyChildSnapshot(parents: Set<number> | null, unavailable: boolean): void {
    let changed = this.processDetectionUnavailable !== unavailable
    this.processDetectionUnavailable = unavailable
    for (const session of this.liveSessions()) {
      const hasChild = parents === null ? null : parents.has(session.pid!)
      if (session.hasActiveChild !== hasChild) changed = true
      session.hasActiveChild = hasChild
    }
    if (changed) this.tick({ publish: true })
  }

  private push(): void {
    const win = this.deps.getWindow()
    if (!win || win.isDestroyed()) return
    const snapshot = this.snapshot()
    this.lastStatusPublish = performance.now()
    win.webContents.send('sessions:updated', snapshot.sessions, snapshot.revision)
  }

  private toInfo(session: LiveSession): SessionInfo {
    return {
      id: session.id,
      name: session.name,
      autoName: session.autoName,
      index: session.index,
      cwd: session.cwd,
      ...(session.mode ? { mode: session.mode } : {}),
      shellId: session.shellId,
      labelKey: session.labelKey,
      pid: session.pid,
      phase: session.phase,
      reason: session.reason,
      badge: session.badge,
      exitCode: session.exitCode,
      createdAt: session.createdAt,
      evaluation: session.evaluation,
      error: session.error,
      patternWarning: session.patternWarning,
      processDetectionUnavailable: this.processDetectionUnavailable && !session.exited && !session.closing,
    }
  }
}
