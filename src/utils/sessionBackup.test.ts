import { describe, expect, it } from 'vitest'
import {
  buildSessionBackupFilename,
  createSessionBackup,
  serializeSessionBackup,
  SESSION_BACKUP_EXTENSION,
  SESSION_BACKUP_FORMAT,
  SESSION_BACKUP_VERSION,
  validateAndParseSessionBackup,
} from './sessionBackup'
import type { SessionTab } from './sessionTabs'

function makeTab(overrides: Partial<SessionTab> = {}): SessionTab {
  return {
    id: 'tab-1',
    songKey: 'file:nocturna',
    audioFileName: 'nocturna',
    audioUrl: 'blob:http://localhost/audio-1',
    coverUrl: 'https://example.com/cover.jpg',
    hasManualCover: true,
    hasEmbeddedCover: false,
    album: 'Noche',
    lyrics: {
      title: 'Frecuencia Nocturna',
      artist: 'Nexo Lunar',
      lines: [
        { time: 1.5, text: 'Primera línea' },
        { time: 5.25, text: 'Segunda línea' },
      ],
    },
    lyricsSource: 'manual',
    translations: ['First line', 'Second line'],
    syncOffset: -0.5,
    savedTime: 4,
    duration: 192,
    ...overrides,
  }
}

describe('sessionBackup', () => {
  it('builds a dated .lyricdeck.json backup filename', () => {
    const filename = buildSessionBackupFilename(new Date(2026, 11, 24))
    expect(filename).toBe(`lyricdeck-sesion-2026-12-24${SESSION_BACKUP_EXTENSION}`)
  })

  it('round-trips tabs, lrc text, translations, syncOffset, and visual preferences', () => {
    const tabA = makeTab({
      id: 'a',
      coverUrl: 'blob:http://localhost/ephemeral',
      hasManualCover: true,
    })
    const tabB = makeTab({
      id: 'b',
      lyrics: { title: 'Matrix Theme', lines: [{ time: 0, text: 'Follow the white rabbit' }] },
      syncOffset: 1.8,
      translations: ['Sigue al conejo blanco'],
    })

    const payload = createSessionBackup({
      tabs: [tabA, tabB],
      activeTabId: 'b',
      exportedAt: '2026-12-24T20:00:00.000Z',
      preferences: {
        theme: 'dark',
        editorThemeId: 'matrix',
        editorLanguageId: 'rust',
        cursorStyleId: 'neon',
        recordingEffectId: 'particles',
        showTranslation: true,
      },
    })

    expect(payload.format).toBe(SESSION_BACKUP_FORMAT)
    expect(payload.version).toBe(SESSION_BACKUP_VERSION)
    expect(payload.tabs[0]?.coverUrl).toBeNull()
    expect(payload.tabs[0]?.lrc).toContain('[00:01.50]Primera línea')

    const json = serializeSessionBackup(payload)
    const imported = validateAndParseSessionBackup(json)

    expect(imported.ok).toBe(true)
    if (!imported.ok) return

    expect(imported.data.activeTabId).toBe('b')
    expect(imported.data.tabs).toHaveLength(2)
    expect(imported.data.tabs[0]?.audioUrl).toBeNull()
    expect(imported.data.tabs[0]?.coverUrl).toBeNull()
    expect(imported.data.tabs[1]?.syncOffset).toBe(1.8)
    expect(imported.data.tabs[1]?.translations).toEqual(['Sigue al conejo blanco'])
    expect(imported.data.preferences).toEqual({
      theme: 'dark',
      editorThemeId: 'matrix',
      editorLanguageId: 'rust',
      cursorStyleId: 'neon',
      recordingEffectId: 'particles',
      showTranslation: true,
    })
  })

  it('falls back to parsing lrc text, deduplicates tab ids, and sanitizes invalid preferences', () => {
    const raw = JSON.stringify({
      format: SESSION_BACKUP_FORMAT,
      version: SESSION_BACKUP_VERSION,
      activeTabId: 'missing-id',
      preferences: {
        theme: 'light',
        editorThemeId: 'unknown-theme',
        editorLanguageId: 'cobol',
        cursorStyleId: 'laser',
        recordingEffectId: 'hologram',
        showTranslation: 'yes',
      },
      tabs: [
        {
          id: 'dup',
          lrc: '[ti:Solo LRC]\n[ar:Artista]\n[00:02.00]Verso desde LRC',
          syncOffset: 999,
        },
        {
          id: 'dup',
          lyrics: { title: 'Segunda', lines: [{ time: 1, text: 'Ok' }] },
        },
      ],
    })

    const result = validateAndParseSessionBackup(raw)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.data.tabs).toHaveLength(2)
    expect(new Set(result.data.tabs.map((t) => t.id)).size).toBe(2)
    expect(result.data.activeTabId).toBe(result.data.tabs[0]!.id)
    expect(result.data.tabs[0]?.lyrics.title).toBe('Solo LRC')
    expect(result.data.tabs[0]?.lyrics.lines[0]?.text).toBe('Verso desde LRC')
    expect(result.data.tabs[0]?.syncOffset).toBe(180)
    expect(result.data.preferences).toEqual({
      theme: 'light',
      editorThemeId: 'github-light',
      editorLanguageId: 'typescript',
      cursorStyleId: 'block',
      recordingEffectId: 'glow',
      showTranslation: false,
    })
  })

  it('rejects empty, malformed, wrong format, wrong version, or empty-tabs backups', () => {
    expect(validateAndParseSessionBackup('').ok).toBe(false)
    expect(validateAndParseSessionBackup('{not-json').ok).toBe(false)
    expect(validateAndParseSessionBackup('[]').ok).toBe(false)
    expect(
      validateAndParseSessionBackup({
        format: 'other-app',
        version: 1,
        tabs: [{}],
      }).ok,
    ).toBe(false)
    expect(
      validateAndParseSessionBackup({
        format: SESSION_BACKUP_FORMAT,
        version: 99,
        tabs: [{}],
      }).ok,
    ).toBe(false)
    expect(
      validateAndParseSessionBackup({
        format: SESSION_BACKUP_FORMAT,
        version: SESSION_BACKUP_VERSION,
        tabs: [],
      }).ok,
    ).toBe(false)
    expect(
      validateAndParseSessionBackup({
        format: SESSION_BACKUP_FORMAT,
        version: SESSION_BACKUP_VERSION,
        tabs: [{ id: 'bad' }],
      }).ok,
    ).toBe(false)
  })
})
