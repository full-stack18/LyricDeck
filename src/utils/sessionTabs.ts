import type { ParsedLrc } from './lrcParser'
import { countValidTranslations } from './translations'

export type LyricsSource = 'demo' | 'auto' | 'manual'

export interface SessionTab {
  id: string
  songKey: string | null
  audioFileName: string | null
  /** Session-only object URL (null after page refresh for local files). */
  audioUrl: string | null
  /** Cover URL (http(s), blob: during session, or null). */
  coverUrl: string | null
  hasManualCover: boolean
  hasEmbeddedCover: boolean
  album?: string
  lyrics: ParsedLrc
  lyricsSource: LyricsSource
  translations: string[]
  syncOffset: number
  savedTime: number
  duration: number
}

interface PersistedSessionTab {
  id: string
  songKey: string | null
  audioFileName: string | null
  coverUrl: string | null
  hasManualCover: boolean
  album?: string
  lyrics: ParsedLrc
  lyricsSource: LyricsSource
  translations: string[]
  syncOffset: number
  duration: number
}

interface PersistedSessionPayload {
  activeTabId: string
  tabs: PersistedSessionTab[]
}

export const SESSION_TABS_STORAGE_KEY = 'lyricdeck-session-tabs'
const MAX_PERSISTED_DATA_URL_LENGTH = 250_000

let tabCounter = 0

export function createTabId(prefix = 'tab'): string {
  tabCounter += 1
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Date.now().toString(36)}-${tabCounter}`
}

export function getLyricsDuration(lyrics: ParsedLrc): number {
  const lastLine = lyrics.lines[lyrics.lines.length - 1]
  return lastLine ? lastLine.time + 5 : 30
}

export function createDemoTab(
  demoLyrics: ParsedLrc,
  syncOffset = 0,
  songKey: string | null = null,
): SessionTab {
  return {
    id: 'demo-tab',
    songKey,
    audioFileName: null,
    audioUrl: null,
    coverUrl: null,
    hasManualCover: false,
    hasEmbeddedCover: false,
    lyrics: demoLyrics,
    lyricsSource: 'demo',
    translations: [],
    syncOffset,
    savedTime: 0,
    duration: getLyricsDuration(demoLyrics),
  }
}

export function isPersistableCoverUrl(url: string | null): boolean {
  if (!url) return false
  if (/^https?:\/\//i.test(url)) return true
  if (url.startsWith('data:image/') && url.length <= MAX_PERSISTED_DATA_URL_LENGTH) {
    return true
  }
  return false
}

export function loadSessionTabs(): {
  tabs: SessionTab[]
  activeTabId: string
} | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SESSION_TABS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedSessionPayload>
    if (!parsed || !Array.isArray(parsed.tabs) || parsed.tabs.length === 0) {
      return null
    }

    const hydrated: SessionTab[] = []
    for (const item of parsed.tabs) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        !item.lyrics ||
        !Array.isArray(item.lyrics.lines)
      ) {
        continue
      }
      const lyricsSource: LyricsSource =
        item.lyricsSource === 'auto' || item.lyricsSource === 'manual'
          ? item.lyricsSource
          : 'demo'

      hydrated.push({
        id: item.id,
        songKey: typeof item.songKey === 'string' ? item.songKey : null,
        audioFileName:
          typeof item.audioFileName === 'string' ? item.audioFileName : null,
        audioUrl: null,
        coverUrl: isPersistableCoverUrl(item.coverUrl) ? item.coverUrl : null,
        hasManualCover: Boolean(item.hasManualCover && isPersistableCoverUrl(item.coverUrl)),
        hasEmbeddedCover: false,
        album: typeof item.album === 'string' ? item.album : undefined,
        lyrics: item.lyrics,
        lyricsSource,
        translations: Array.isArray(item.translations)
          ? item.translations.map((line) => (typeof line === 'string' ? line : ''))
          : [],
        syncOffset:
          typeof item.syncOffset === 'number' && Number.isFinite(item.syncOffset)
            ? item.syncOffset
            : 0,
        savedTime: 0,
        duration:
          typeof item.duration === 'number' &&
          Number.isFinite(item.duration) &&
          item.duration > 0
            ? item.duration
            : getLyricsDuration(item.lyrics),
      })
    }

    if (hydrated.length === 0) return null

    const activeExists = hydrated.some((tab) => tab.id === parsed.activeTabId)
    return {
      tabs: hydrated,
      activeTabId: activeExists ? parsed.activeTabId! : hydrated[0]!.id,
    }
  } catch {
    return null
  }
}

export function saveSessionTabs(
  tabs: readonly SessionTab[],
  activeTabId: string,
): void {
  if (typeof window === 'undefined') return
  try {
    const payload: PersistedSessionPayload = {
      activeTabId,
      tabs: tabs.map((tab) => ({
        id: tab.id,
        songKey: tab.songKey,
        audioFileName: tab.audioFileName,
        coverUrl: isPersistableCoverUrl(tab.coverUrl) ? tab.coverUrl : null,
        hasManualCover: Boolean(tab.hasManualCover && isPersistableCoverUrl(tab.coverUrl)),
        ...(tab.album ? { album: tab.album } : {}),
        lyrics: tab.lyrics,
        lyricsSource: tab.lyricsSource,
        translations: tab.translations,
        syncOffset: tab.syncOffset,
        duration: tab.duration,
      })),
    }
    window.localStorage.setItem(
      SESSION_TABS_STORAGE_KEY,
      JSON.stringify(payload),
    )
  } catch {
    // Ignore storage quota or access errors
  }
}

/**
 * Removes a tab by id and chooses the next active tab (adjacent tab, or fallback).
 */
export function removeSessionTab(
  tabs: readonly SessionTab[],
  activeTabId: string,
  closingTabId: string,
  fallbackTab: SessionTab,
): { tabs: SessionTab[]; activeTabId: string; closedTab: SessionTab | null } {
  const index = tabs.findIndex((tab) => tab.id === closingTabId)
  if (index === -1) {
    return {
      tabs: [...tabs],
      activeTabId,
      closedTab: null,
    }
  }

  const closedTab = tabs[index]!
  const remaining = tabs.filter((tab) => tab.id !== closingTabId)

  if (remaining.length === 0) {
    return {
      tabs: [fallbackTab],
      activeTabId: fallbackTab.id,
      closedTab,
    }
  }

  if (activeTabId !== closingTabId) {
    return {
      tabs: remaining,
      activeTabId,
      closedTab,
    }
  }

  const nextIndex = Math.min(index, remaining.length - 1)
  return {
    tabs: remaining,
    activeTabId: remaining[nextIndex]!.id,
    closedTab,
  }
}

export function getTabDisplayTitle(tab: SessionTab): string {
  return tab.lyrics.title?.trim() || tab.audioFileName?.trim() || 'Pista sin título'
}

export function getTabModifiedReasons(tab: SessionTab): string[] {
  const reasons: string[] = []
  if (Math.abs(tab.syncOffset) >= 0.05) {
    const formatted =
      tab.syncOffset > 0
        ? `+${tab.syncOffset.toFixed(1)}s`
        : `${tab.syncOffset.toFixed(1)}s`
    reasons.push(`offset ${formatted}`)
  }
  const translationCount = countValidTranslations(tab.translations)
  if (translationCount > 0) {
    reasons.push(
      translationCount === 1
        ? '1 línea traducida'
        : `${translationCount} líneas traducidas`,
    )
  }
  return reasons
}

export function isTabModified(tab: SessionTab): boolean {
  return getTabModifiedReasons(tab).length > 0
}
