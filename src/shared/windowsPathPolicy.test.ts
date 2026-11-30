import path from 'node:path'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { normalizeWindowsPath, windowsPathsOverlap } from './windowsPathPolicy'

const samples = [
  '', 'C:', 'C:\\', 'C:\\Users\\me', 'C:\\Users\\me\\', 'C:/Users/me', 'D:\\work\\*',
  '\\\\server\\share\\a', '\\\\server\\share', 'C:\\Users\\me\\..\\Public', 'C:\\Users\\.\\me',
  'D:\\work\\app\\..\\app', '  C:\\x', 'C:\\Program Files (x86)', '\\\\?\\C:\\Users',
  'C:\\Users\\me\\AppData\\Local\\Plancia Comandi\\grants\\abcd1234.txt',
]

describe('Windows path policy', () => {
  it('matches path.win32.normalize', () => {
    for (const sample of samples) expect(normalizeWindowsPath(sample)).toBe(path.win32.normalize(sample))
  })

  it('treats a folder and its descendant as the same project-write area', () => {
    expect(windowsPathsOverlap('D:\\proj', 'D:\\proj\\src')).toBe(true)
    expect(windowsPathsOverlap('D:\\proj\\src', 'd:\\proj')).toBe(true)
    expect(windowsPathsOverlap('D:\\proj', 'D:\\other')).toBe(false)
  })
})

function importsRuntime(clause: string): boolean {
  const trimmed = clause.trim()
  if (trimmed.startsWith('import type')) return false
  const brace = trimmed.match(/\{([^}]*)\}/)
  if (!brace) return true
  return brace[1].split(',').map(part => part.trim()).filter(Boolean).some(name => !name.startsWith('type '))
}

describe('renderer module graph', () => {
  it('does not import Node from the desktop entry', () => {
    const seen = new Set<string>()
    const pending = ['src/main.tsx']
    const nodeImport = /from\s+['"]node:/
    while (pending.length > 0) {
      const relative = pending.pop()!
      if (seen.has(relative)) continue
      seen.add(relative)
      const text = readFileSync(relative, 'utf8')
      expect(text, relative).not.toMatch(nodeImport)
      for (const match of text.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
        const clause = text.slice(text.lastIndexOf('import', match.index!), match.index)
        if (!importsRuntime(clause)) continue
        const target = match[1]
        const base = relative.slice(0, relative.lastIndexOf('/'))
        const next = path.posix.normalize(`${base}/${target}`)
        const file = next.endsWith('.css') ? '' : ['', '.ts', '.tsx'].map(suffix => `${next}${suffix}`).find(candidate => {
          try { readFileSync(candidate); return true } catch { return false }
        })
        if (file) pending.push(file)
      }
    }
    expect(seen.has('src/components/NewSessionDialog.tsx')).toBe(true)
    expect(seen.has('src/shared/windowsProjectWrite.ts')).toBe(false)
  })
})
