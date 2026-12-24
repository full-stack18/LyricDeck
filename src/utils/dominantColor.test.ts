import { describe, expect, it } from 'vitest'
import { DEFAULT_DARK_AMBIENT_RGB, refineAccentColor } from './dominantColor'

describe('refineAccentColor', () => {
  it('falls back for nearly pure black desaturated colors', () => {
    expect(refineAccentColor({ r: 8, g: 8, b: 9 }, DEFAULT_DARK_AMBIENT_RGB)).toEqual(
      DEFAULT_DARK_AMBIENT_RGB,
    )
  })

  it('lifts dark gold/amber covers so they glow brightly instead of dull brown', () => {
    const refined = refineAccentColor({ r: 92, g: 68, b: 22 }, DEFAULT_DARK_AMBIENT_RGB)
    const maxChannel = Math.max(refined.r, refined.g, refined.b)
    const minChannel = Math.min(refined.r, refined.g, refined.b)

    expect(maxChannel).toBeGreaterThan(180)
    expect(maxChannel - minChannel).toBeGreaterThan(90)
    expect(refined.r).toBeGreaterThan(refined.g)
    expect(refined.g).toBeGreaterThan(refined.b)
  })

  it('keeps vivid colors lively without clipping to white', () => {
    const refined = refineAccentColor({ r: 30, g: 140, b: 220 }, DEFAULT_DARK_AMBIENT_RGB)
    expect(refined.b).toBeGreaterThan(refined.g)
    expect(refined.g).toBeGreaterThan(refined.r)
    expect(refined.b).toBeLessThan(255)
  })
})
