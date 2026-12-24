import { describe, expect, it } from 'vitest'
import { formatSyncTime, formatTime, getProgressPercent } from '../utils/time'

describe('formatTime', () => {
  it('formats seconds as mm:ss with leading zeros', () => {
    expect(formatTime(0)).toBe('00:00')
    expect(formatTime(5)).toBe('00:05')
    expect(formatTime(68.9)).toBe('01:08')
    expect(formatTime(605)).toBe('10:05')
  })

  it('guards against negative and non-finite values', () => {
    expect(formatTime(-12)).toBe('00:00')
    expect(formatTime(Number.NaN)).toBe('00:00')
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe('00:00')
  })
})

describe('formatSyncTime', () => {
  it('formats seconds as mm:ss.xx with leading zeros and rounding carryover', () => {
    expect(formatSyncTime(0)).toBe('00:00.00')
    expect(formatSyncTime(5.4)).toBe('00:05.40')
    expect(formatSyncTime(59.999)).toBe('01:00.00')
    expect(formatSyncTime(125.07)).toBe('02:05.07')
  })

  it('guards against negative and non-finite values', () => {
    expect(formatSyncTime(-3.5)).toBe('00:00.00')
    expect(formatSyncTime(Number.NaN)).toBe('00:00.00')
    expect(formatSyncTime(Number.POSITIVE_INFINITY)).toBe('00:00.00')
  })
})

describe('getProgressPercent', () => {
  it('computes clamped percentage within 0 to 100', () => {
    expect(getProgressPercent(30, 60)).toBe(50)
    expect(getProgressPercent(-5, 60)).toBe(0)
    expect(getProgressPercent(90, 60)).toBe(100)
  })

  it('returns 0 when max is zero, negative, or non-finite', () => {
    expect(getProgressPercent(10, 0)).toBe(0)
    expect(getProgressPercent(10, -20)).toBe(0)
    expect(getProgressPercent(Number.NaN, 60)).toBe(0)
    expect(getProgressPercent(10, Number.POSITIVE_INFINITY)).toBe(0)
  })
})