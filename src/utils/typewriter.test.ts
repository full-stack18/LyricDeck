import { describe, expect, it } from 'vitest'
import {
  getTypewriterState,
  MAX_TYPING_DURATION,
  TYPING_SPAN_RATIO,
} from './typewriter'

describe('getTypewriterState', () => {
  it('returns the full text immediately when reducedMotion is enabled', () => {
    expect(getTypewriterState('Hola mundo', 2, 6, 2.1, true)).toEqual({
      visibleText: 'Hola mundo',
      progress: 1,
      isComplete: true,
    })
  })

  it('returns empty string at or before the line start', () => {
    expect(getTypewriterState('Hola', 5, 9, 5)).toEqual({
      visibleText: '',
      progress: 0,
      isComplete: false,
    })
    expect(getTypewriterState('Hola', 5, 9, 4.2)).toEqual({
      visibleText: '',
      progress: 0,
      isComplete: false,
    })
  })

  it('reveals text progressively between lineStart and nextLineStart', () => {
    const start = 10
    const end = 14
    const typingSpan = (end - start) * TYPING_SPAN_RATIO

    const mid = getTypewriterState('abcdefgh', start, end, start + typingSpan * 0.5)
    expect(mid.visibleText).toBe('abcd')
    expect(mid.isComplete).toBe(false)
    expect(mid.progress).toBeCloseTo(0.5, 5)

    const done = getTypewriterState('abcdefgh', start, end, start + typingSpan)
    expect(done).toEqual({
      visibleText: 'abcdefgh',
      progress: 1,
      isComplete: true,
    })
  })

  it('uses a 3.5s fallback window for the last line', () => {
    const start = 20
    const mid = getTypewriterState('0123456789', start, undefined, start + 3.5 * TYPING_SPAN_RATIO * 0.5)
    expect(mid.visibleText).toBe('01234')
    expect(mid.isComplete).toBe(false)

    const done = getTypewriterState('0123456789', start, undefined, start + 3.5)
    expect(done.visibleText).toBe('0123456789')
    expect(done.isComplete).toBe(true)
  })

  it('handles zero or negative durations and Unicode characters safely', () => {
    expect(getTypewriterState('Música ✨', 5, 5, 5)).toEqual({
      visibleText: 'Música ✨',
      progress: 1,
      isComplete: true,
    })

    const state = getTypewriterState('ñá🎵', 0, 4 / TYPING_SPAN_RATIO, 2)
    expect(state.visibleText).toBe('ñá')
    expect(state.isComplete).toBe(false)
  })

  it('caps typing duration on long instrumental gaps so verses stay agile', () => {
    const done = getTypewriterState('Un verso corto', 0, 15, MAX_TYPING_DURATION)
    expect(done).toEqual({
      visibleText: 'Un verso corto',
      progress: 1,
      isComplete: true,
    })
  })
})
