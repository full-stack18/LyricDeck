import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  countValidTranslations,
  loadShowTranslation,
  parseTranslationLines,
  saveShowTranslation,
  SHOW_TRANSLATION_STORAGE_KEY,
} from './translations'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('translations', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defaults showTranslation to false and persists changes', () => {
    expect(loadShowTranslation()).toBe(false)
    saveShowTranslation(true)
    expect(window.localStorage.getItem(SHOW_TRANSLATION_STORAGE_KEY)).toBe('true')
    expect(loadShowTranslation()).toBe(true)
    saveShowTranslation(false)
    expect(loadShowTranslation()).toBe(false)
  })

  it('parses plain translation lines preserving empty slots when counts match', () => {
    const lyrics = [
      { time: 1, text: 'Line 1' },
      { time: 4, text: 'Line 2' },
      { time: 8, text: 'Line 3' },
    ]
    const parsed = parseTranslationLines('Línea 1\n\nLínea 3', lyrics)
    expect(parsed).toEqual(['Línea 1', '', 'Línea 3'])
    expect(countValidTranslations(parsed)).toBe(2)
  })

  it('aligns synced .lrc translations by nearest timestamp', () => {
    const lyrics = [
      { time: 2.0, text: 'Hello' },
      { time: 6.5, text: 'World' },
    ]
    const lrc = '[00:02.20]Hola\n[00:06.60]Mundo'
    expect(parseTranslationLines(lrc, lyrics)).toEqual(['Hola', 'Mundo'])
  })

  it('falls back to non-empty lines when counts differ', () => {
    const lyrics = [
      { time: 1, text: 'A' },
      { time: 2, text: 'B' },
    ]
    expect(parseTranslationLines('Uno\n\n', lyrics)).toEqual(['Uno'])
  })
})
