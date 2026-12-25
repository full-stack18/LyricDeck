import { describe, expect, it, vi } from 'vitest'
import {
  executeTerminalCommand,
  resolveLanguageQuery,
  resolveThemeQuery,
  type TerminalCommandHandlers,
} from './terminalCommands'

function makeHandlers(
  overrides: Partial<TerminalCommandHandlers> = {},
): TerminalCommandHandlers {
  return {
    isPlaying: false,
    syncOffset: 0,
    showTranslation: false,
    activeThemeId: 'dark-modern',
    activeLanguageId: 'typescript',
    onPlay: vi.fn(() => true),
    onPause: vi.fn(() => true),
    onTogglePlay: vi.fn(() => true),
    onSetTheme: vi.fn(),
    onSetLanguage: vi.fn(),
    onSetOffset: vi.fn(),
    onSetShowTranslation: vi.fn(),
    ...overrides,
  }
}

describe('terminalCommands', () => {
  it('resolves theme and language aliases flexibly', () => {
    expect(resolveThemeQuery('matrix')).toBe('matrix')
    expect(resolveThemeQuery('DRACULA')).toBe('dracula')
    expect(resolveThemeQuery('tokyo night')).toBe('tokyo-night')
    expect(resolveThemeQuery('tokyonight')).toBe('tokyo-night')
    expect(resolveThemeQuery('github')).toBe('github-light')
    expect(resolveThemeQuery('gambit')).toBe('gambit-kinetic')
    expect(resolveThemeQuery('gambit light')).toBe('gambit-light')
    expect(resolveThemeQuery('non-existent')).toBeNull()

    expect(resolveLanguageQuery('ts')).toBe('typescript')
    expect(resolveLanguageQuery('PY')).toBe('python')
    expect(resolveLanguageQuery('rs')).toBe('rust')
    expect(resolveLanguageQuery('c++')).toBe('cpp')
    expect(resolveLanguageQuery('.json')).toBe('json')
    expect(resolveLanguageQuery('java')).toBeNull()
  })

  it('executes playback commands (play, pause, toggle)', () => {
    const handlers = makeHandlers()

    const playRes = executeTerminalCommand('play', handlers)
    expect(handlers.onPlay).toHaveBeenCalledTimes(1)
    expect(playRes.outputs[0]?.kind).toBe('success')

    const pauseRes = executeTerminalCommand('pause', handlers)
    expect(handlers.onPause).toHaveBeenCalledTimes(1)
    expect(pauseRes.outputs[0]?.kind).toBe('info')

    const toggleRes = executeTerminalCommand('toggle', handlers)
    expect(handlers.onTogglePlay).toHaveBeenCalledTimes(1)
    expect(toggleRes.outputs[0]?.kind).toBe('info')

    const blocked = makeHandlers({ onPlay: vi.fn(() => false) })
    const blockedRes = executeTerminalCommand('play', blocked)
    expect(blockedRes.outputs[0]?.kind).toBe('warning')
  })

  it('switches themes and languages and reports errors for unknown values', () => {
    const handlers = makeHandlers()

    const themeRes = executeTerminalCommand('theme matrix', handlers)
    expect(handlers.onSetTheme).toHaveBeenCalledWith('matrix')
    expect(themeRes.outputs[0]?.kind).toBe('success')

    const badTheme = executeTerminalCommand('theme invalidtheme', handlers)
    expect(badTheme.outputs[0]?.kind).toBe('error')

    const langRes = executeTerminalCommand('lang rs', handlers)
    expect(handlers.onSetLanguage).toHaveBeenCalledWith('rust')
    expect(langRes.outputs[0]?.kind).toBe('success')

    const badLang = executeTerminalCommand('lang ruby', handlers)
    expect(badLang.outputs[0]?.kind).toBe('error')
  })

  it('parses, saves, clamps, and validates sync offset values', () => {
    const handlers = makeHandlers({ syncOffset: 1.2 })

    expect(executeTerminalCommand('offset', handlers).outputs[0]?.text).toContain(
      '+1.2s',
    )

    expect(executeTerminalCommand('offset -2', handlers).outputs[0]?.kind).toBe(
      'success',
    )
    expect(handlers.onSetOffset).toHaveBeenLastCalledWith(-2)

    expect(
      executeTerminalCommand('offset +0.5', handlers).outputs[0]?.kind,
    ).toBe('success')
    expect(handlers.onSetOffset).toHaveBeenLastCalledWith(0.5)

    expect(executeTerminalCommand('offset 0', handlers).outputs[0]?.kind).toBe(
      'success',
    )
    expect(handlers.onSetOffset).toHaveBeenLastCalledWith(0)

    const clamped = executeTerminalCommand('offset 999', handlers)
    expect(clamped.outputs[0]?.kind).toBe('warning')
    expect(handlers.onSetOffset).toHaveBeenLastCalledWith(180)

    const invalid = executeTerminalCommand('offset abc', handlers)
    expect(invalid.outputs[0]?.kind).toBe('error')
  })

  it('toggles translation visibility with trad on/off', () => {
    const handlers = makeHandlers({ showTranslation: false })

    expect(executeTerminalCommand('trad', handlers).outputs[0]?.text).toContain(
      'off',
    )

    expect(executeTerminalCommand('trad on', handlers).outputs[0]?.kind).toBe(
      'success',
    )
    expect(handlers.onSetShowTranslation).toHaveBeenLastCalledWith(true)

    expect(executeTerminalCommand('trad off', handlers).outputs[0]?.kind).toBe(
      'success',
    )
    expect(handlers.onSetShowTranslation).toHaveBeenLastCalledWith(false)

    expect(executeTerminalCommand('trad maybe', handlers).outputs[0]?.kind).toBe(
      'error',
    )
  })

  it('supports help, clear, empty input, and unknown commands', () => {
    const handlers = makeHandlers()

    expect(executeTerminalCommand('   ', handlers).outputs).toEqual([])
    expect(executeTerminalCommand('clear', handlers).clear).toBe(true)

    const helpRes = executeTerminalCommand('help', handlers)
    expect(helpRes.outputs[0]?.text).toContain('theme <nombre>')
    expect(helpRes.outputs[0]?.text).toContain('trad on|off')

    const unknownRes = executeTerminalCommand('foobar', handlers)
    expect(unknownRes.outputs[0]?.kind).toBe('error')
    expect(unknownRes.outputs[0]?.text).toContain('foobar')
  })
})
