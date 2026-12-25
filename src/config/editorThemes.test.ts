import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_DARK_EDITOR_THEME_ID,
  DEFAULT_LIGHT_EDITOR_THEME_ID,
  EDITOR_THEME_STORAGE_KEY,
  EDITOR_THEMES,
  getDefaultEditorThemeId,
  getEditorTheme,
  isEditorThemeId,
  loadEditorThemeId,
  saveEditorThemeId,
} from './editorThemes'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
  }
}

describe('editorThemes', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('includes all required presets with unique ids and complete CSS variables', () => {
    const ids = EDITOR_THEMES.map((theme) => theme.id)
    expect(EDITOR_THEMES.length).toBeGreaterThanOrEqual(8)
    expect(new Set(ids).size).toBe(ids.length)

    for (const requiredId of [
      'dark-modern',
      'matrix',
      'one-dark-pro',
      'tokyo-night',
      'dracula',
      'catppuccin-mocha',
      'monokai-pro',
      'gambit-kinetic',
      'github-light',
      'solarized-light',
      'gambit-light',
    ]) {
      expect(ids).toContain(requiredId)
    }

    const referenceKeys = Object.keys(EDITOR_THEMES[0]!.cssVars).sort()
    for (const theme of EDITOR_THEMES) {
      expect(Object.keys(theme.cssVars).sort()).toEqual(referenceKeys)
      expect(theme.cssVars['--editor-cursor']).toBeTruthy()
      expect(theme.cssVars['--editor-bg']).toBeTruthy()
    }
  })

  it('configures Matrix with phosphor green accents and subtle rain effect', () => {
    const matrix = getEditorTheme('matrix')
    expect(matrix.id).toBe('matrix')
    expect(matrix.hasRainEffect).toBe(true)
    expect(matrix.cssVars['--editor-bg']).toBe('#050a05')
    expect(matrix.cssVars['--editor-cursor']).toBe('#00ff41')
    expect(matrix.cssVars['--editor-output-prompt']).toBe('#00ff41')
    expect(matrix.cssVars['--editor-tab-accent']).toBe('#00ff41')
  })

  it('configures Gambit Kinetic (dark) and Gambit Light palettes accurately', () => {
    const kinetic = getEditorTheme('gambit-kinetic')
    expect(kinetic.tone).toBe('dark')
    expect(kinetic.cssVars['--editor-bg']).toBe('#0b0710')
    expect(kinetic.cssVars['--editor-header-bg']).toBe('#130c1c')
    expect(kinetic.cssVars['--editor-keyword']).toBe('#ff2e93')
    expect(kinetic.cssVars['--editor-identifier']).toBe('#b84dff')
    expect(kinetic.cssVars['--editor-line-num-active']).toBe('#ff8bd1')
    expect(kinetic.cssVars['--editor-cursor']).toBe('#ff2e93')
    expect(kinetic.cssVars['--editor-output-prompt']).toBe('#ff2e93')

    const light = getEditorTheme('gambit-light')
    expect(light.tone).toBe('light')
    expect(light.cssVars['--editor-bg']).toBe('#faf7fc')
    expect(light.cssVars['--editor-header-bg']).toBe('#f1ebf5')
    expect(light.cssVars['--editor-text']).toBe('#1f1429')
    expect(light.cssVars['--editor-keyword']).toBe('#c81e70')
    expect(light.cssVars['--editor-identifier']).toBe('#7e22ce')
    expect(light.cssVars['--editor-cursor']).toBe('#c81e70')
    expect(light.cssVars['--editor-output-prompt']).toBe('#c81e70')
  })

  it('falls back to the mode default for unknown or empty theme ids', () => {
    expect(getDefaultEditorThemeId('dark')).toBe(DEFAULT_DARK_EDITOR_THEME_ID)
    expect(getDefaultEditorThemeId('light')).toBe(DEFAULT_LIGHT_EDITOR_THEME_ID)
    expect(isEditorThemeId('tokyo-night')).toBe(true)
    expect(isEditorThemeId('non-existent')).toBe(false)
    expect(getEditorTheme('non-existent', 'dark').id).toBe('dark-modern')
    expect(getEditorTheme(null, 'light').id).toBe('github-light')
  })

  it('persists and restores the selected theme id safely', () => {
    expect(loadEditorThemeId()).toBeNull()

    saveEditorThemeId('matrix')
    expect(window.localStorage.getItem(EDITOR_THEME_STORAGE_KEY)).toBe('matrix')
    expect(loadEditorThemeId()).toBe('matrix')

    saveEditorThemeId('solarized-light')
    expect(loadEditorThemeId()).toBe('solarized-light')

    window.localStorage.setItem(EDITOR_THEME_STORAGE_KEY, 'unknown-theme')
    expect(loadEditorThemeId()).toBeNull()
  })

  it('handles localStorage failures without throwing', () => {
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

    expect(loadEditorThemeId()).toBeNull()
    expect(() => saveEditorThemeId('dracula')).not.toThrow()
  })
})
