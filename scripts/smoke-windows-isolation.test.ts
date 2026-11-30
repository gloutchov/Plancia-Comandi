import { describe, expect, it } from 'vitest'
import { readWindowsIsolationFacts } from '../electron/windowsIsolationProbe'

describe('Windows isolation smoke', () => {
  it.skipIf(process.platform !== 'win32')('reads the Windows build without administrator rights', async () => {
    const systemRoot = process.env.SystemRoot ?? 'C:\\Windows'
    const facts = await readWindowsIsolationFacts(systemRoot)
    expect(facts.currentBuild).toMatch(/^\d+$/)
    expect(Number.isInteger(facts.updateBuildRevision)).toBe(true)
  })
})
