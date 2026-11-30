import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const script = fileURLToPath(new URL('./check-renderer-bundle.mjs', import.meta.url))

function run(directory: string) {
  return spawnSync(process.execPath, [script, directory], { encoding: 'utf8' })
}

describe('renderer bundle check', () => {
  it('rejects require, dynamic import, and a bare builtin import', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'plancia-renderer-check-'))
    try {
      writeFileSync(path.join(directory, 'bad.js'), 'require("crypto"); import("node:fs"); import "path"; import"os";')
      const failed = run(directory)
      expect(failed.status).not.toBe(0)
      expect(failed.stderr).toMatch(/crypto/)
      expect(failed.stderr).toMatch(/node:fs/)
      expect(failed.stderr).toMatch(/path/)
      expect(failed.stderr).toMatch(/\bos\b/)
      writeFileSync(path.join(directory, 'bad.js'), 'const label = "not a builtin import";')
      expect(run(directory).status).toBe(0)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
