import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SEEKBAR_STYLE_ID,
  getSeekBarStyle,
  isSeekBarStyleId,
  loadSeekBarStyleId,
  saveSeekBarStyleId,
  SEEKBAR_STYLE_STORAGE_KEY,
  SEEKBAR_STYLES,
} from './seekBarStyles'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('seekBarStyles', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defines all 5 required seek bar styles with unique ids', () => {
    const ids = SEEKBAR_STYLES.map((style) => style.id)
    expect(ids).toEqual([
      'classic',
      'thin',
      'gradient-glow',
      'segmented',
      'neon',
    ])
    expect(new Set(ids).size).toBe(5)
    expect(SEEKBAR_STYLES.map((style) => style.name)).toEqual([
      'Clásica',
      'Línea fina',
      'Gradiente Glow',
      'Segmentada',
      'Neón',
    ])
  })

  it('validates ids and falls back to classic', () => {
    expect(isSeekBarStyleId('thin')).toBe(true)
    expect(isSeekBarStyleId('gradient-glow')).toBe(true)
    expect(isSeekBarStyleId('segmented')).toBe(true)
    expect(isSeekBarStyleId('neon')).toBe(true)
    expect(isSeekBarStyleId('unknown')).toBe(false)
    expect(getSeekBarStyle('unknown').id).toBe(DEFAULT_SEEKBAR_STYLE_ID)
    expect(getSeekBarStyle(null).id).toBe('classic')
  })

  it('persists and restores the selected seek bar style safely', () => {
    expect(loadSeekBarStyleId()).toBe('classic')
    saveSeekBarStyleId('segmented')
    expect(window.localStorage.getItem(SEEKBAR_STYLE_STORAGE_KEY)).toBe(
      'segmented',
    )
    expect(loadSeekBarStyleId()).toBe('segmented')

    window.localStorage.setItem(SEEKBAR_STYLE_STORAGE_KEY, 'invalid')
    expect(loadSeekBarStyleId()).toBe('classic')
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
    expect(loadSeekBarStyleId()).toBe('classic')
    expect(() => saveSeekBarStyleId('neon')).not.toThrow()
  })
})
