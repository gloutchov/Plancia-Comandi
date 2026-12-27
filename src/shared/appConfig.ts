import fs from 'node:fs'
import path from 'node:path'

export interface ClipboardImageConfig {
  /** Single path segment under the Electron user-data directory. */
  directoryName: string
  /** Filename prefix. Generated names are `${filePrefix}-<time>-<hex>.png`. */
  filePrefix: string
  maxBytes: number
  maxEdgePx: number
  maxKeep: number
  maxAgeHours: number
}

export interface AppConfig {
  clipboardImages: ClipboardImageConfig
  terminal: {
    maxWriteChars: number
  }
  drop: {
    maxFiles: number
    maxPathChars: number
  }
  statusPatterns: StatusPatternLimits
  settings: { maxBytes: number }
  diagnostics: { maxBytes: number }
  childPolling: ChildPollingLimits
  sessions: SessionLimits
  processSnapshot: ProcessSnapshotLimits
  projectIsolation: ProjectIsolationConfig
}

export interface ProjectIsolationConfig {
  imageSizeMiB: number
  commandTimeoutMs: number
  gitTimeoutMs: number
  dockerImage: string
}

export interface SessionLimits {
  maxSessions: number
  maxBacklogChars: number
  retainedBacklogChars: number
  statusIntervalMs: number
  statusHeartbeatMs: number
  statusStaleAfterMs: number
}

export interface ProcessSnapshotLimits {
  unixTimeoutMs: number
  windowsTimeoutMs: number
}

export interface ChildPollingLimits {
  intervalMs: number
  initialBackoffMs: number
  maxBackoffMs: number
  unavailableAfter: number
}

export interface StatusPatternLimits {
  budgetMs: number
  startupTimeoutMs: number
  maxInputChars: number
  workerMemoryMb: number
}

export interface RuntimeLimits {
  maxPasteChars: number
  maxDroppedFiles: number
  maxPathChars: number
}

export interface BootLimits extends RuntimeLimits {
  maxSessions: number
}

const DIRECTORY_NAME = /^[a-z0-9][a-z0-9-]{0,40}$/
const FILE_PREFIX = /^[a-z][a-z0-9-]{0,20}$/

/** Missing/invalid fields use these defaults; finite numbers are rounded and clamped. */
export const APP_CONFIG_DEFAULTS: AppConfig = {
  clipboardImages: {
    directoryName: 'clipboard-images',
    filePrefix: 'img',
    maxBytes: 12_582_912,
    maxEdgePx: 8000,
    maxKeep: 40,
    maxAgeHours: 24,
  },
  terminal: {
    maxWriteChars: 200_000,
  },
  drop: {
    maxFiles: 20,
    maxPathChars: 4096,
  },
  statusPatterns: {
    budgetMs: 50,
    startupTimeoutMs: 2000,
    maxInputChars: 4096,
    workerMemoryMb: 32,
  },
  settings: { maxBytes: 262_144 },
  diagnostics: { maxBytes: 65_536 },
  childPolling: {
    intervalMs: 2500,
    initialBackoffMs: 10_000,
    maxBackoffMs: 60_000,
    unavailableAfter: 3,
  },
  sessions: {
    maxSessions: 12,
    maxBacklogChars: 300_000,
    retainedBacklogChars: 250_000,
    statusIntervalMs: 400,
    statusHeartbeatMs: 2000,
    statusStaleAfterMs: 8000,
  },
  processSnapshot: { unixTimeoutMs: 4000, windowsTimeoutMs: 8000 },
  projectIsolation: { imageSizeMiB: 8192, commandTimeoutMs: 15000, gitTimeoutMs: 120000, dockerImage: 'alpine/git:2.52.0' },
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

function asDirectoryName(value: unknown, fallback: string): string {
  return typeof value === 'string' && DIRECTORY_NAME.test(value) ? value : fallback
}

function asFilePrefix(value: unknown, fallback: string): string {
  return typeof value === 'string' && FILE_PREFIX.test(value) ? value : fallback
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

/**
 * Accepts a partial object. Unknown keys are ignored. Each invalid field
 * falls back independently so one bad value does not discard the rest.
 */
export function validateAppConfig(input: unknown): AppConfig {
  const source = record(input)
  const images = record(source.clipboardImages)
  const terminal = record(source.terminal)
  const drop = record(source.drop)
  const patterns = record(source.statusPatterns)
  const settings = record(source.settings)
  const diagnostics = record(source.diagnostics)
  const children = record(source.childPolling)
  const sessions = record(source.sessions)
  const snapshot = record(source.processSnapshot)
  const isolation = record(source.projectIsolation)
  const defaults = APP_CONFIG_DEFAULTS
  const childNumber = (key: keyof ChildPollingLimits, min: number, max: number) =>
    clamp(typeof children[key] === 'number' ? children[key] : undefined, min, max, defaults.childPolling[key])
  const initialBackoffMs = childNumber('initialBackoffMs', 10_000, 60_000)
  const strictNumber = (value: unknown, min: number, max: number, fallback: number) =>
    clamp(typeof value === 'number' ? value : undefined, min, max, fallback)
  const maxBacklogChars = strictNumber(sessions.maxBacklogChars, 1000, 2_000_000, defaults.sessions.maxBacklogChars)
  const statusIntervalMs = strictNumber(sessions.statusIntervalMs, 100, 5000, defaults.sessions.statusIntervalMs)
  const minHeartbeatMs = Math.max(1000, statusIntervalMs)
  const statusHeartbeatMs = strictNumber(sessions.statusHeartbeatMs, minHeartbeatMs, 20_000, Math.max(minHeartbeatMs, defaults.sessions.statusHeartbeatMs))
  const minStaleAfterMs = statusHeartbeatMs * 3
  return {
    clipboardImages: {
      directoryName: asDirectoryName(images.directoryName, defaults.clipboardImages.directoryName),
      filePrefix: asFilePrefix(images.filePrefix, defaults.clipboardImages.filePrefix),
      maxBytes: clamp(images.maxBytes, 65_536, 33_554_432, defaults.clipboardImages.maxBytes),
      maxEdgePx: clamp(images.maxEdgePx, 256, 16_000, defaults.clipboardImages.maxEdgePx),
      maxKeep: clamp(images.maxKeep, 1, 200, defaults.clipboardImages.maxKeep),
      maxAgeHours: clamp(images.maxAgeHours, 1, 24 * 30, defaults.clipboardImages.maxAgeHours),
    },
    terminal: {
      maxWriteChars: clamp(terminal.maxWriteChars, 1_000, 1_000_000, defaults.terminal.maxWriteChars),
    },
    drop: {
      maxFiles: clamp(drop.maxFiles, 1, 50, defaults.drop.maxFiles),
      maxPathChars: clamp(drop.maxPathChars, 32, 32_767, defaults.drop.maxPathChars),
    },
    statusPatterns: {
      budgetMs: clamp(patterns.budgetMs, 10, 250, defaults.statusPatterns.budgetMs),
      startupTimeoutMs: clamp(patterns.startupTimeoutMs, 500, 10_000, defaults.statusPatterns.startupTimeoutMs),
      maxInputChars: clamp(patterns.maxInputChars, 256, 32_768, defaults.statusPatterns.maxInputChars),
      workerMemoryMb: clamp(patterns.workerMemoryMb, 16, 128, defaults.statusPatterns.workerMemoryMb),
    },
    settings: { maxBytes: clamp(typeof settings.maxBytes === 'number' ? settings.maxBytes : undefined, 16_384, 1_048_576, defaults.settings.maxBytes) },
    diagnostics: { maxBytes: clamp(typeof diagnostics.maxBytes === 'number' ? diagnostics.maxBytes : undefined, 4096, 1_048_576, defaults.diagnostics.maxBytes) },
    childPolling: {
      intervalMs: childNumber('intervalMs', 1000, 60_000),
      initialBackoffMs,
      maxBackoffMs: childNumber('maxBackoffMs', initialBackoffMs, 60_000),
      unavailableAfter: childNumber('unavailableAfter', 1, 10),
    },
    sessions: {
      maxSessions: strictNumber(sessions.maxSessions, 1, 32, defaults.sessions.maxSessions),
      maxBacklogChars,
      retainedBacklogChars: strictNumber(sessions.retainedBacklogChars, 1000, maxBacklogChars, Math.min(defaults.sessions.retainedBacklogChars, maxBacklogChars)),
      statusIntervalMs,
      statusHeartbeatMs,
      statusStaleAfterMs: strictNumber(sessions.statusStaleAfterMs, minStaleAfterMs, 120_000, Math.max(minStaleAfterMs, defaults.sessions.statusStaleAfterMs)),
    },
    processSnapshot: {
      unixTimeoutMs: strictNumber(snapshot.unixTimeoutMs, 500, 60_000, defaults.processSnapshot.unixTimeoutMs),
      windowsTimeoutMs: strictNumber(snapshot.windowsTimeoutMs, 500, 60_000, defaults.processSnapshot.windowsTimeoutMs),
    },
    projectIsolation: {
      imageSizeMiB: strictNumber(isolation.imageSizeMiB, 128, 1_048_576, defaults.projectIsolation.imageSizeMiB),
      commandTimeoutMs: strictNumber(isolation.commandTimeoutMs, 1000, 60_000, defaults.projectIsolation.commandTimeoutMs),
      gitTimeoutMs: strictNumber(isolation.gitTimeoutMs, 1000, 600_000, defaults.projectIsolation.gitTimeoutMs),
      dockerImage: typeof isolation.dockerImage === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._/@:-]{0,254}$/.test(isolation.dockerImage)
        ? isolation.dockerImage : defaults.projectIsolation.dockerImage,
    },
  }
}

/**
 * xterm.js bracketed paste wraps the text with ESC [200~ and ESC [201~,
 * six characters each. The paste budget leaves that room so the closing
 * marker is not cut off and the write is not dropped.
 */
export const BRACKETED_PASTE_WRAP = '\u001b[200~'.length + '\u001b[201~'.length

export function runtimeLimits(config: AppConfig): BootLimits {
  return {
    maxSessions: config.sessions.maxSessions,
    maxPasteChars: Math.max(1, config.terminal.maxWriteChars - BRACKETED_PASTE_WRAP),
    maxDroppedFiles: config.drop.maxFiles,
    maxPathChars: config.drop.maxPathChars,
  }
}

export function resolveAppConfigFile(appRoot: string, resourcesPath: string): string {
  const external = path.join(resourcesPath, 'config', 'app.config.json')
  if (resourcesPath && fs.existsSync(external)) return external
  return path.join(appRoot, 'config', 'app.config.json')
}

export function loadAppConfig(file: string): AppConfig {
  try {
    return validateAppConfig(JSON.parse(fs.readFileSync(file, 'utf8')) as unknown)
  } catch {
    return validateAppConfig(null)
  }
}
