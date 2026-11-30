/** Browser-safe Windows path checks. The renderer must not import node:crypto or node:path. */

function isSep(code: number): boolean {
  return code === 47 || code === 92
}

function normalizeTail(value: string, allowAboveRoot: boolean): string {
  let result = ''
  let lastSegmentLength = 0
  let lastSlash = -1
  let dots = 0
  let code = 0
  for (let index = 0; index <= value.length; index++) {
    if (index < value.length) code = value.charCodeAt(index)
    else if (isSep(code)) break
    else code = 47
    if (isSep(code)) {
      if (lastSlash === index - 1 || dots === 1) {
        // Skip an empty or current segment.
      } else if (dots === 2) {
        const parent = result.length >= 2 && lastSegmentLength === 2
          && result.charCodeAt(result.length - 1) === 46 && result.charCodeAt(result.length - 2) === 46
        if (!parent) {
          if (result.length > 2) {
            const slash = result.lastIndexOf('\\')
            result = slash === -1 ? '' : result.slice(0, slash)
            lastSegmentLength = result.length - 1 - result.lastIndexOf('\\')
            lastSlash = index
            dots = 0
            continue
          }
          if (result.length !== 0) {
            result = ''
            lastSegmentLength = 0
            lastSlash = index
            dots = 0
            continue
          }
        }
        if (allowAboveRoot) {
          result = result.length > 0 ? `${result}\\..` : '..'
          lastSegmentLength = 2
        }
      } else {
        const segment = value.slice(lastSlash + 1, index)
        result = result.length > 0 ? `${result}\\${segment}` : segment
        lastSegmentLength = segment.length
      }
      lastSlash = index
      dots = 0
    } else if (code === 46 && dots !== -1) dots++
    else dots = -1
  }
  return result
}

/**
 * The same shape as path.win32.normalize, without importing Node.
 * Reserved device names (CON, PRN, AUX, NUL, COM1–COM9, LPT1–LPT9, with or
 * without a trailing colon) are not rewritten here. Opening `C:\dir\CON` on
 * Windows can still reach the device; this function only normalizes the text.
 */
export function normalizeWindowsPath(input: string): string {
  const length = input.length
  if (length === 0) return '.'
  let rootEnd = 0
  let device: string | undefined
  let absolute = false
  const code = input.charCodeAt(0)
  let uncRoot = ''
  if (length > 1) {
    if (isSep(code)) {
      absolute = true
      if (isSep(input.charCodeAt(1))) {
        let cursor = 2
        const server = cursor
        while (cursor < length && !isSep(input.charCodeAt(cursor))) cursor++
        if (cursor > server && cursor < length) {
          while (cursor < length && isSep(input.charCodeAt(cursor))) cursor++
          const share = cursor
          while (cursor < length && !isSep(input.charCodeAt(cursor))) cursor++
          if (cursor > share) {
            uncRoot = `\\\\${input.slice(server, share).replace(/[\\/]+$/, '')}\\${input.slice(share, cursor).replace(/[\\/]+$/, '')}`
            rootEnd = cursor
          }
        }
      } else rootEnd = 1
    } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      if (input.charCodeAt(1) === 58) {
        device = input.slice(0, 2)
        rootEnd = 2
        if (length > 2 && isSep(input.charCodeAt(2))) {
          absolute = true
          rootEnd = 3
        }
      }
    }
  } else if (isSep(code)) return '\\'
  let tail = normalizeTail(input.slice(rootEnd), !absolute)
  if (tail.length === 0 && !absolute) tail = '.'
  if (tail.length > 0 && isSep(input.charCodeAt(length - 1))) tail += '\\'
  if (!absolute && !device && input.includes(':')) {
    const driveLike = tail.length >= 2 && tail.charCodeAt(1) === 58
      && ((tail.charCodeAt(0) >= 65 && tail.charCodeAt(0) <= 90) || (tail.charCodeAt(0) >= 97 && tail.charCodeAt(0) <= 122))
    let colon = input.indexOf(':')
    let colonSlash = false
    while (colon !== -1) {
      if (colon === length - 1 || isSep(input.charCodeAt(colon + 1))) colonSlash = true
      colon = input.indexOf(':', colon + 1)
    }
    if (driveLike || colonSlash) tail = `.\\${tail}`
  }
  if (uncRoot) return tail.length > 0 ? `${uncRoot}\\${tail}` : `${uncRoot}\\`
  if (!device) return absolute ? (tail.length > 0 ? `\\${tail}` : '\\') : tail
  if (absolute) return tail.length > 0 ? `${device}\\${tail}` : `${device}\\`
  return tail.length > 0 ? device + tail : device
}

/** A local `X:\` path. UNC, `\\?\` and `\\.\` are rejected. */
export function absoluteWindowsPath(value: string): boolean {
  return /^[A-Za-z]:\\/.test(value)
}

export function unsafeWindowsPath(value: string): boolean {
  return /[*?<>|\u0000-\u001f]/.test(value)
}

export interface ProjectWriteRoots {
  userProfile?: string
  appData?: string
  localAppData?: string
  systemRoot?: string
  programFiles?: readonly string[]
  installDir?: string
  helpersDir?: string
  /** Folders rejected together with everything inside them. */
  sensitiveDirs?: readonly string[]
}

function windowsKey(value: string): string {
  return normalizeWindowsPath(value).replace(/[\\/]+$/, '').toLowerCase()
}

function sameOrInside(candidate: string, root: string): boolean {
  return candidate === root || candidate.startsWith(root + '\\')
}

function sameOrAncestor(candidate: string, root: string): boolean {
  return candidate === root || root.startsWith(candidate + '\\')
}

export function sameWindowsPath(left: string, right: string): boolean {
  return windowsKey(left) === windowsKey(right)
}

/** Same folder, or one folder is inside the other. */
export function windowsPathsOverlap(left: string, right: string): boolean {
  const a = windowsKey(left)
  const b = windowsKey(right)
  return a === b || a.startsWith(b + '\\') || b.startsWith(a + '\\')
}

/**
 * The chosen folder must not be a volume root, the user profile or one of its
 * ancestors, AppData, Windows, Program Files, the install directory, or the
 * helper directory. Wildcards are rejected because icacls expands them.
 */
export function projectWriteDirectoryProblem(realPath: string, roots: ProjectWriteRoots = {}): 'wildcard' | 'path' | 'volume-root' | 'profile' | 'app-data' | 'windows' | 'program-files' | 'install' | 'helpers' | 'sensitive' | null {
  if (unsafeWindowsPath(realPath)) return 'wildcard'
  if (!absoluteWindowsPath(realPath)) return 'path'
  const target = windowsKey(realPath)
  if (/^[a-z]:$/.test(target)) return 'volume-root'
  const profile = roots.userProfile && absoluteWindowsPath(roots.userProfile) ? windowsKey(roots.userProfile) : ''
  if (profile && sameOrAncestor(target, profile)) return 'profile'
  const contained = (value: string | undefined) => Boolean(value && absoluteWindowsPath(value) && sameOrInside(target, windowsKey(value)))
  const covers = (value: string | undefined) => Boolean(value && absoluteWindowsPath(value) && sameOrAncestor(target, windowsKey(value)))
  if (contained(roots.helpersDir) || covers(roots.helpersDir)) return 'helpers'
  if (contained(roots.appData) || covers(roots.appData) || contained(roots.localAppData) || covers(roots.localAppData)) return 'app-data'
  if (contained(roots.systemRoot)) return 'windows'
  if ((roots.programFiles ?? []).some(item => contained(item))) return 'program-files'
  if (contained(roots.installDir)) return 'install'
  if ((roots.sensitiveDirs ?? []).some(item => contained(item))) return 'sensitive'
  return null
}
