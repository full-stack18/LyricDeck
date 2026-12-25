import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_VISUALIZER_STYLE_ID,
  getVisualizerStyle,
  isVisualizerStyleId,
  loadVisualizerStyleId,
  saveVisualizerStyleId,
  VISUALIZER_STYLE_STORAGE_KEY,
  VISUALIZER_STYLES,
} from './visualizerStyles'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('visualizerStyles', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defines all 5 required visualizer styles with unique ids', () => {
    const ids = VISUALIZER_STYLES.map((style) => style.id)
    expect(ids).toEqual(['fluid', 'bars', 'mirror', 'reflex', 'neon-double'])
    expect(new Set(ids).size).toBe(5)
    expect(VISUALIZER_STYLES.map((style) => style.name)).toEqual([
      'Fluida',
      'Barras LED',
      'Espejo',
      'Reflex',
      'Doble Neón',
    ])
  })

  it('validates ids and falls back to fluid', () => {
    expect(isVisualizerStyleId('bars')).toBe(true)
    expect(isVisualizerStyleId('mirror')).toBe(true)
    expect(isVisualizerStyleId('reflex')).toBe(true)
    expect(isVisualizerStyleId('neon-double')).toBe(true)
    expect(isVisualizerStyleId('unknown')).toBe(false)
    expect(getVisualizerStyle('unknown').id).toBe(DEFAULT_VISUALIZER_STYLE_ID)
    expect(getVisualizerStyle(null).id).toBe('fluid')
  })

  it('persists and restores the selected visualizer style safely and migrates legacy dots', () => {
    expect(loadVisualizerStyleId()).toBe('fluid')
    saveVisualizerStyleId('neon-double')
    expect(window.localStorage.getItem(VISUALIZER_STYLE_STORAGE_KEY)).toBe(
      'neon-double',
    )
    expect(loadVisualizerStyleId()).toBe('neon-double')

    window.localStorage.setItem(VISUALIZER_STYLE_STORAGE_KEY, 'dots')
    expect(loadVisualizerStyleId()).toBe('reflex')

    window.localStorage.setItem(VISUALIZER_STYLE_STORAGE_KEY, 'invalid')
    expect(loadVisualizerStyleId()).toBe('fluid')
  })

  it('handles localStorage errors without throwing', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('denied')
        },
        setItem: () => {
          throw new Error('quota')
        },
      },
    })
    expect(loadVisualizerStyleId()).toBe('fluid')
    expect(() => saveVisualizerStyleId('reflex')).not.toThrow()
  })
})
