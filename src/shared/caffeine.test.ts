import { describe, expect, it, vi } from 'vitest'
import { Caffeine } from '../../electron/caffeine'

describe('Caffeine idle sleep blocker', () => {
  function setup() {
    const blocker = { start: vi.fn().mockReturnValueOnce(0).mockReturnValueOnce(1), stop: vi.fn(() => true) }
    return { caffeine: new Caffeine(blocker), blocker }
  }

  it('uses one system sleep blocker while enabled and at least one session is running', () => {
    const { caffeine, blocker } = setup()
    caffeine.update(false, true)
    caffeine.update(true, false)
    expect(blocker.start).not.toHaveBeenCalled()

    caffeine.update(true, true)
    caffeine.update(true, true)
    expect(blocker.start).toHaveBeenCalledExactlyOnceWith('prevent-app-suspension')

    caffeine.update(true, false)
    caffeine.update(true, false)
    expect(blocker.stop).toHaveBeenCalledExactlyOnceWith(0)

    caffeine.update(true, true)
    caffeine.update(false, true)
    expect(blocker.stop.mock.calls).toEqual([[0], [1]])
  })

  it('releases the blocker on shutdown and ignores late session activity', () => {
    const { caffeine, blocker } = setup()
    caffeine.update(true, true)
    caffeine.dispose()
    caffeine.update(true, true)
    caffeine.dispose()
    expect(blocker.start).toHaveBeenCalledOnce()
    expect(blocker.stop).toHaveBeenCalledExactlyOnceWith(0)
  })
})
