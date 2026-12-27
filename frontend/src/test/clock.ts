import { afterEach, beforeEach, vi } from 'vitest'

export const FIXED_NOW = new Date('2026-01-15T06:00:00Z')

export function setupFixedClock() {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(FIXED_NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })
}
