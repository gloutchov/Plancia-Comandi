import { describe, expect, it } from 'vitest'
import { readWindowsIsolationFacts } from '../electron/windowsIsolationProbe'

describe('Windows isolation smoke', () => {
  it.skipIf(process.platform !== 'win32')('reads host facts without administrator rights', async () => {
    const localAppData = process.env.LOCALAPPDATA ?? ''
    const systemRoot = process.env.SystemRoot ?? 'C:\\Windows'
    const facts = await readWindowsIsolationFacts(localAppData, systemRoot)
    expect(facts.currentBuild == null || /^\d+$/.test(facts.currentBuild)).toBe(true)
    expect(facts.updateBuildRevision == null || Number.isInteger(facts.updateBuildRevision)).toBe(true)
    expect(typeof facts.processModelDll).toBe('boolean')
    expect(typeof facts.wslRegistered).toBe('boolean')
    expect(typeof facts.dockerPerUser).toBe('boolean')
  })
})
