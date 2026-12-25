import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_EDITOR_LANGUAGE_ID,
  EDITOR_LANGUAGE_STORAGE_KEY,
  EDITOR_LANGUAGES,
  getEditorLanguage,
  isEditorLanguageId,
  loadEditorLanguageId,
  saveEditorLanguageId,
  toSlugFilename,
} from './editorLanguages'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('editorLanguages', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('includes TypeScript, Python, Rust, C++ and JSON with exact extensions and comment syntax', () => {
    expect(EDITOR_LANGUAGES.map((l) => [l.id, l.extension, l.commentPrefix])).toEqual([
      ['typescript', '.ts', '//'],
      ['python', '.py', '#'],
      ['rust', '.rs', '//'],
      ['cpp', '.cpp', '//'],
      ['json', '.json', '//'],
    ])
    expect(getEditorLanguage('json').trailingComma).toBe(false)
    expect(getEditorLanguage('typescript').trailingComma).toBe(true)
  })

  it('generates clean slugged filenames for every language extension', () => {
    expect(toSlugFilename('Frecuencia Nocturna', '.py')).toBe(
      'frecuencia-nocturna.py',
    )
    expect(toSlugFilename('Cómo Eran las Cosas!', '.rs')).toBe(
      'como-eran-las-cosas.rs',
    )
    expect(toSlugFilename(undefined, '.cpp')).toBe('cancion.cpp')
    expect(toSlugFilename('   ', 'json')).toBe('cancion.json')
  })

  it('persists and restores language id with fallback', () => {
    expect(loadEditorLanguageId()).toBe(DEFAULT_EDITOR_LANGUAGE_ID)
    expect(isEditorLanguageId('rust')).toBe(true)
    expect(isEditorLanguageId('java')).toBe(false)

    saveEditorLanguageId('python')
    expect(window.localStorage.getItem(EDITOR_LANGUAGE_STORAGE_KEY)).toBe(
      'python',
    )
    expect(loadEditorLanguageId()).toBe('python')

    window.localStorage.setItem(EDITOR_LANGUAGE_STORAGE_KEY, 'unknown')
    expect(loadEditorLanguageId()).toBe('typescript')
  })
})
