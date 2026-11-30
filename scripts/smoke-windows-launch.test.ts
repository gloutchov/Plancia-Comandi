import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { helperExecutable } from '../src/shared/windowsProjectWrite'

const executable = helperExecutable(process.cwd())

describe('Windows project-write helper', () => {
  it.skipIf(process.platform !== 'win32' || !fs.existsSync(executable))('creates a restricted token and a kill-on-close job', () => {
    const output = execFileSync(executable, ['--probe'], { encoding: 'utf8', timeout: 5000, windowsHide: true })
    expect(output).toContain('probe-ok')
  })
})
