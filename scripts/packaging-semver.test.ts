import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const consumer = createRequire(require.resolve('app-builder-lib'))
const semver = consumer('semver')

describe('app-builder-lib semver compatibility', () => {
  it('resolves the patched release from the real packaging consumer', () => {
    expect(semver.gte(consumer('semver/package.json').version, '7.8.6')).toBe(true)
  })

  it('recognizes fixed Electron and application versions, not version ranges', () => {
    expect(semver.valid('45.5.0')).toBe('45.5.0')
    expect(semver.valid('^45.5.0')).toBeNull()
    expect(semver.clean('v0.6.0')).toBe('0.6.0')
    expect(semver.prerelease('0.6.0')).toBeNull()
    expect(semver.prerelease('0.6.0-beta.2')).toEqual(['beta', 2])
  })

  it('retains the range and comparison APIs used by packaging and dependency collection', () => {
    expect(semver.validRange('^1.1.0')).not.toBeNull()
    expect(semver.validRange('file:./fixture')).toBeNull()
    expect(semver.satisfies('1.1.0', '^1.1.0')).toBe(true)
    expect(semver.satisfies('2.0.0', '^1.1.0')).toBe(false)
    expect(semver.satisfies(semver.coerce('v4.0.0'), '>=4.0.0')).toBe(true)
    expect(semver.lt('3.9.9', '4.0.0')).toBe(true)
    expect(semver.gte(semver.coerce('26.0.0'), '26.0.0')).toBe(true)
  })
})
