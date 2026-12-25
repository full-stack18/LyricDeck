import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createDemoTab,
  getTabModifiedReasons,
  isPersistableCoverUrl,
  isTabModified,
  loadSessionTabs,
  removeSessionTab,
  saveSessionTabs,
  SESSION_TABS_STORAGE_KEY,
  type SessionTab,
} from './sessionTabs'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

function makeTab(id: string, title: string, overrides: Partial<SessionTab> = {}): SessionTab {
  return {
    id,
    songKey: `file:${title.toLowerCase()}`,
    audioFileName: title,
    audioUrl: `blob:http://localhost/${id}`,
    coverUrl: `https://example.com/${id}.jpg`,
    hasManualCover: false,
    hasEmbeddedCover: false,
    lyrics: { title, artist: 'Artist', lines: [{ time: 1, text: 'Verse' }] },
    lyricsSource: 'manual',
    translations: ['Verso'],
    syncOffset: 0.4,
    savedTime: 12,
    duration: 180,
    ...overrides,
  }
}

describe('sessionTabs', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('only persists http(s) or small data URLs, stripping blob URLs', () => {
    expect(isPersistableCoverUrl('https://is1-ssl.mzstatic.com/art.jpg')).toBe(true)
    expect(isPersistableCoverUrl('blob:http://localhost/abc')).toBe(false)
    expect(isPersistableCoverUrl('data:image/jpeg;base64,abcd')).toBe(true)
    expect(isPersistableCoverUrl(null)).toBe(false)
  })

  it('persists lyrics, translations, syncOffset, and valid covers across reloads', () => {
    const tabA = makeTab('a', 'One', { coverUrl: 'blob:http://localhost/cover-a' })
    const tabB = makeTab('b', 'Two', { syncOffset: -1.2, translations: ['Dos'] })

    saveSessionTabs([tabA, tabB], 'b')
    expect(window.localStorage.getItem(SESSION_TABS_STORAGE_KEY)).toBeTruthy()

    const restored = loadSessionTabs()
    expect(restored).not.toBeNull()
    expect(restored!.activeTabId).toBe('b')
    expect(restored!.tabs).toHaveLength(2)
    expect(restored!.tabs[0]!.audioUrl).toBeNull()
    expect(restored!.tabs[0]!.coverUrl).toBeNull()
    expect(restored!.tabs[1]!.coverUrl).toBe('https://example.com/b.jpg')
    expect(restored!.tabs[1]!.syncOffset).toBe(-1.2)
    expect(restored!.tabs[1]!.translations).toEqual(['Dos'])
  })

  it('removes active or inactive tabs cleanly and falls back when closing the last tab', () => {
    const tabA = makeTab('a', 'One')
    const tabB = makeTab('b', 'Two')
    const fallback = createDemoTab({ title: 'Demo', lines: [{ time: 0, text: 'Hi' }] })

    const closeInactive = removeSessionTab([tabA, tabB], 'a', 'b', fallback)
    expect(closeInactive.tabs.map((t) => t.id)).toEqual(['a'])
    expect(closeInactive.activeTabId).toBe('a')
    expect(closeInactive.closedTab?.id).toBe('b')

    const closeActive = removeSessionTab([tabA, tabB], 'b', 'b', fallback)
    expect(closeActive.tabs.map((t) => t.id)).toEqual(['a'])
    expect(closeActive.activeTabId).toBe('a')

    const closeLast = removeSessionTab([tabA], 'a', 'a', fallback)
    expect(closeLast.tabs).toEqual([fallback])
    expect(closeLast.activeTabId).toBe(fallback.id)
  })

  it('reports modified state when syncOffset is non-zero or translations are saved', () => {
    const clean = makeTab('clean', 'Clean', { syncOffset: 0, translations: [] })
    expect(isTabModified(clean)).toBe(false)
    expect(getTabModifiedReasons(clean)).toEqual([])

    const withOffset = makeTab('offset', 'Offset', {
      syncOffset: -1.5,
      translations: ['', '   '],
    })
    expect(isTabModified(withOffset)).toBe(true)
    expect(getTabModifiedReasons(withOffset)).toEqual(['offset -1.5s'])

    const withBoth = makeTab('both', 'Both', {
      syncOffset: 0.5,
      translations: ['Hola', 'Mundo'],
    })
    expect(isTabModified(withBoth)).toBe(true)
    expect(getTabModifiedReasons(withBoth)).toEqual([
      'offset +0.5s',
      '2 líneas traducidas',
    ])
  })
})
