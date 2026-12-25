import {
  DEFAULT_CURSOR_STYLE_ID,
  isCursorStyleId,
  type CursorStyleId,
} from '../config/cursorStyles'
import {
  DEFAULT_EDITOR_LANGUAGE_ID,
  isEditorLanguageId,
  type EditorLanguageId,
} from '../config/editorLanguages'
import {
  DEFAULT_DARK_EDITOR_THEME_ID,
  DEFAULT_LIGHT_EDITOR_THEME_ID,
  isEditorThemeId,
  type EditorThemeId,
} from '../config/editorThemes'
import {
  DEFAULT_RECORDING_EFFECT_ID,
  isRecordingEffectId,
  type RecordingEffectId,
} from '../config/recordingEffects'
import { parseLrc, serializeLrc, type LyricLine, type ParsedLrc } from './lrcParser'
import {
  createTabId,
  getLyricsDuration,
  isPersistableCoverUrl,
  type LyricsSource,
  type SessionTab,
} from './sessionTabs'
import { clampSyncOffset } from './syncOffsetStorage'

export const SESSION_BACKUP_FORMAT = 'lyricdeck-session'
export const SESSION_BACKUP_VERSION = 1
export const SESSION_BACKUP_EXTENSION = '.lyricdeck.json'

export interface SessionBackupPreferences {
  theme: 'light' | 'dark'
  editorThemeId: EditorThemeId
  editorLanguageId: EditorLanguageId
  cursorStyleId: CursorStyleId
  recordingEffectId: RecordingEffectId
  showTranslation: boolean
}

export interface SessionBackupTab {
  id: string
  songKey: string | null
  audioFileName: string | null
  coverUrl: string | null
  hasManualCover: boolean
  album?: string
  lrc: string
  lyrics: ParsedLrc
  lyricsSource: LyricsSource
  translations: string[]
  syncOffset: number
  duration: number
}

export interface SessionBackupPayload {
  format: typeof SESSION_BACKUP_FORMAT
  version: typeof SESSION_BACKUP_VERSION
  exportedAt: string
  activeTabId: string
  preferences: SessionBackupPreferences
  tabs: SessionBackupTab[]
}

export interface RestoredSessionData {
  tabs: SessionTab[]
  activeTabId: string
  preferences: SessionBackupPreferences
  exportedAt: string
}

export type SessionImportResult =
  | { ok: true; data: RestoredSessionData }
  | { ok: false; error: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizeLyricLines(rawLines: unknown): LyricLine[] | null {
  if (!Array.isArray(rawLines)) return null
  const lines: LyricLine[] = []
  for (const entry of rawLines) {
    if (!isRecord(entry)) continue
    if (
      typeof entry.time !== 'number' ||
      !Number.isFinite(entry.time) ||
      entry.time < 0 ||
      typeof entry.text !== 'string'
    ) {
      continue
    }
    const text = entry.text.trim()
    if (!text) continue
    lines.push({
      time: Number(entry.time.toFixed(3)),
      text,
    })
  }
  lines.sort((a, b) => a.time - b.time)
  return lines
}

function sanitizeLyrics(rawTab: Record<string, unknown>): ParsedLrc | null {
  if (isRecord(rawTab.lyrics)) {
    const lines = sanitizeLyricLines(rawTab.lyrics.lines)
    if (lines !== null) {
      const title =
        typeof rawTab.lyrics.title === 'string' && rawTab.lyrics.title.trim()
          ? rawTab.lyrics.title.trim()
          : undefined
      const artist =
        typeof rawTab.lyrics.artist === 'string' && rawTab.lyrics.artist.trim()
          ? rawTab.lyrics.artist.trim()
          : undefined
      return {
        ...(title ? { title } : {}),
        ...(artist ? { artist } : {}),
        lines,
      }
    }
  }

  if (typeof rawTab.lrc === 'string' && rawTab.lrc.trim()) {
    const parsed = parseLrc(rawTab.lrc)
    if (parsed.lines.length > 0 || parsed.title || parsed.artist) {
      return parsed
    }
  }

  return null
}

function sanitizePreferences(raw: unknown): SessionBackupPreferences {
  const source = isRecord(raw) ? raw : {}
  const theme: 'light' | 'dark' = source.theme === 'light' ? 'light' : 'dark'
  const fallbackEditorTheme =
    theme === 'dark'
      ? DEFAULT_DARK_EDITOR_THEME_ID
      : DEFAULT_LIGHT_EDITOR_THEME_ID

  return {
    theme,
    editorThemeId: isEditorThemeId(source.editorThemeId)
      ? source.editorThemeId
      : fallbackEditorTheme,
    editorLanguageId: isEditorLanguageId(source.editorLanguageId)
      ? source.editorLanguageId
      : DEFAULT_EDITOR_LANGUAGE_ID,
    cursorStyleId: isCursorStyleId(source.cursorStyleId)
      ? source.cursorStyleId
      : DEFAULT_CURSOR_STYLE_ID,
    recordingEffectId: isRecordingEffectId(source.recordingEffectId)
      ? source.recordingEffectId
      : DEFAULT_RECORDING_EFFECT_ID,
    showTranslation: source.showTranslation === true,
  }
}

export function buildSessionBackupFilename(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `lyricdeck-sesion-${year}-${month}-${day}${SESSION_BACKUP_EXTENSION}`
}

export function createSessionBackup(params: {
  tabs: readonly SessionTab[]
  activeTabId: string
  preferences: SessionBackupPreferences
  exportedAt?: string
}): SessionBackupPayload {
  const tabs: SessionBackupTab[] = params.tabs.map((tab) => {
    const safeCover = isPersistableCoverUrl(tab.coverUrl) ? tab.coverUrl : null
    return {
      id: tab.id,
      songKey: tab.songKey,
      audioFileName: tab.audioFileName,
      coverUrl: safeCover,
      hasManualCover: Boolean(tab.hasManualCover && safeCover),
      ...(tab.album ? { album: tab.album } : {}),
      lrc: serializeLrc(tab.lyrics),
      lyrics: {
        ...(tab.lyrics.title ? { title: tab.lyrics.title } : {}),
        ...(tab.lyrics.artist ? { artist: tab.lyrics.artist } : {}),
        lines: tab.lyrics.lines.map((line) => ({
          time: line.time,
          text: line.text,
        })),
      },
      lyricsSource: tab.lyricsSource,
      translations: tab.translations.map((line) =>
        typeof line === 'string' ? line : '',
      ),
      syncOffset: clampSyncOffset(tab.syncOffset),
      duration:
        typeof tab.duration === 'number' &&
        Number.isFinite(tab.duration) &&
        tab.duration > 0
          ? tab.duration
          : getLyricsDuration(tab.lyrics),
    }
  })

  const activeExists = tabs.some((tab) => tab.id === params.activeTabId)
  return {
    format: SESSION_BACKUP_FORMAT,
    version: SESSION_BACKUP_VERSION,
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    activeTabId: activeExists ? params.activeTabId : (tabs[0]?.id ?? ''),
    preferences: { ...params.preferences },
    tabs,
  }
}

export function serializeSessionBackup(payload: SessionBackupPayload): string {
  return JSON.stringify(payload, null, 2)
}

export function validateAndParseSessionBackup(
  input: string | unknown,
): SessionImportResult {
  let root: unknown = input

  if (typeof input === 'string') {
    if (!input.trim()) {
      return {
        ok: false,
        error: 'El archivo de sesión está vacío.',
      }
    }
    try {
      root = JSON.parse(input) as unknown
    } catch {
      return {
        ok: false,
        error: 'El archivo no contiene JSON válido.',
      }
    }
  }

  if (!isRecord(root)) {
    return {
      ok: false,
      error: 'Estructura de sesión inválida.',
    }
  }

  if (root.format !== SESSION_BACKUP_FORMAT) {
    return {
      ok: false,
      error: 'El archivo no es una sesión válida de LyricDeck.',
    }
  }

  if (root.version !== SESSION_BACKUP_VERSION) {
    return {
      ok: false,
      error: `Versión de sesión no compatible (${String(root.version)}).`,
    }
  }

  if (!Array.isArray(root.tabs) || root.tabs.length === 0) {
    return {
      ok: false,
      error: 'La sesión no contiene pestañas para restaurar.',
    }
  }

  const seenIds = new Set<string>()
  const idMap = new Map<string, string>()
  const restoredTabs: SessionTab[] = []

  for (const rawItem of root.tabs) {
    if (!isRecord(rawItem)) continue
    const lyrics = sanitizeLyrics(rawItem)
    if (!lyrics) continue

    const originalId =
      typeof rawItem.id === 'string' && rawItem.id.trim()
        ? rawItem.id.trim()
        : createTabId('imported')

    let nextId = originalId
    if (seenIds.has(nextId)) {
      nextId = createTabId('imported')
    }
    seenIds.add(nextId)
    if (!idMap.has(originalId)) {
      idMap.set(originalId, nextId)
    }

    const rawCover =
      typeof rawItem.coverUrl === 'string' ? rawItem.coverUrl : null
    const coverUrl = isPersistableCoverUrl(rawCover) ? rawCover : null

    const lyricsSource: LyricsSource =
      rawItem.lyricsSource === 'auto' || rawItem.lyricsSource === 'manual'
        ? rawItem.lyricsSource
        : 'demo'

    const translations = Array.isArray(rawItem.translations)
      ? rawItem.translations.map((line) => (typeof line === 'string' ? line : ''))
      : []

    const syncOffset =
      typeof rawItem.syncOffset === 'number' &&
      Number.isFinite(rawItem.syncOffset)
        ? clampSyncOffset(rawItem.syncOffset)
        : 0

    const duration =
      typeof rawItem.duration === 'number' &&
      Number.isFinite(rawItem.duration) &&
      rawItem.duration > 0
        ? rawItem.duration
        : getLyricsDuration(lyrics)

    restoredTabs.push({
      id: nextId,
      songKey:
        typeof rawItem.songKey === 'string' && rawItem.songKey.trim()
          ? rawItem.songKey.trim()
          : null,
      audioFileName:
        typeof rawItem.audioFileName === 'string' &&
        rawItem.audioFileName.trim()
          ? rawItem.audioFileName.trim()
          : null,
      audioUrl: null,
      coverUrl,
      hasManualCover: Boolean(rawItem.hasManualCover && coverUrl),
      hasEmbeddedCover: false,
      ...(typeof rawItem.album === 'string' && rawItem.album.trim()
        ? { album: rawItem.album.trim() }
        : {}),
      lyrics,
      lyricsSource,
      translations,
      syncOffset,
      savedTime: 0,
      duration,
    })
  }

  if (restoredTabs.length === 0) {
    return {
      ok: false,
      error: 'No se encontraron pestañas válidas dentro de la sesión.',
    }
  }

  const rawActiveId =
    typeof root.activeTabId === 'string' ? root.activeTabId.trim() : ''
  const mappedActiveId = idMap.get(rawActiveId)
  const activeTabId =
    mappedActiveId && restoredTabs.some((tab) => tab.id === mappedActiveId)
      ? mappedActiveId
      : restoredTabs[0]!.id

  return {
    ok: true,
    data: {
      tabs: restoredTabs,
      activeTabId,
      preferences: sanitizePreferences(root.preferences),
      exportedAt:
        typeof root.exportedAt === 'string'
          ? root.exportedAt
          : new Date().toISOString(),
    },
  }
}
