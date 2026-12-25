import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CURSOR_STYLE_STORAGE_KEY,
  CURSOR_STYLES,
  DEFAULT_CURSOR_STYLE_ID,
  getCursorStyle,
  isCursorStyleId,
  loadCursorStyleId,
  saveCursorStyleId,
} from './cursorStyles'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('cursorStyles', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defines block, line, underline, and neon cursor styles', () => {
    expect(CURSOR_STYLES.map((style) => style.id)).toEqual([
      'block',
      'line',
      'underline',
      'neon',
    ])
    for (const style of CURSOR_STYLES) {
      expect(style.className).toContain('terminal-cursor')
    }
  })

  it('validates, persists, and falls back safely', () => {
    expect(loadCursorStyleId()).toBe(DEFAULT_CURSOR_STYLE_ID)
    expect(isCursorStyleId('neon')).toBe(true)
    expect(isCursorStyleId('dot')).toBe(false)
    expect(getCursorStyle('invalid').id).toBe('block')

    saveCursorStyleId('underline')
    expect(window.localStorage.getItem(CURSOR_STYLE_STORAGE_KEY)).toBe(
      'underline',
    )
    expect(loadCursorStyleId()).toBe('underline')
  })
})
