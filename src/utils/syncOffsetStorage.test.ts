import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clampSyncOffset,
  getSyncOffsetSongKey,
  loadSyncOffset,
  MAX_SYNC_OFFSET_SECONDS,
  MIN_SYNC_OFFSET_SECONDS,
  saveSyncOffset,
  SYNC_OFFSET_STORAGE_KEY,
} from './syncOffsetStorage'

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

describe('syncOffsetStorage', () => {
  beforeEach(() => {
    const storage = createMemoryStorage()
    vi.stubGlobal('window', { localStorage: storage })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('clamps and rounds offsets within long-intro bounds', () => {
    expect(clampSyncOffset(-22.34)).toBe(-22.3)
    expect(clampSyncOffset(-0.01)).toBe(0)
    expect(clampSyncOffset(Number.NaN)).toBe(0)
    expect(clampSyncOffset(-999)).toBe(MIN_SYNC_OFFSET_SECONDS)
    expect(clampSyncOffset(999)).toBe(MAX_SYNC_OFFSET_SECONDS)
  })

  it('builds stable normalized keys preferring audio filename', () => {
    expect(
      getSyncOffsetSongKey({
        audioFileName: 'Mötley Crüe - Home Sweet Home',
        title: 'Home Sweet Home',
        artist: 'Motley Crue',
      }),
    ).toBe('file:motley crue home sweet home')

    expect(
      getSyncOffsetSongKey({
        audioFileName: null,
        title: 'Home Sweet Home',
        artist: 'Mötley Crüe',
      }),
    ).toBe('track:motley crue|home sweet home')

    expect(
      getSyncOffsetSongKey({
        audioFileName: null,
        title: 'Pista sin título',
      }),
    ).toBeNull()
  })

  it('persists, restores, and removes zeroed offsets per song', () => {
    const songA = 'file:motley crue home sweet home'
    const songB = 'file:pink floyd time'

    saveSyncOffset(songA, -24.5)
    saveSyncOffset(songB, 3.2)

    expect(loadSyncOffset(songA)).toBe(-24.5)
    expect(loadSyncOffset(songB)).toBe(3.2)
    expect(loadSyncOffset('file:unknown')).toBe(0)

    saveSyncOffset(songA, 0)
    expect(loadSyncOffset(songA)).toBe(0)
    expect(loadSyncOffset(songB)).toBe(3.2)

    const raw = window.localStorage.getItem(SYNC_OFFSET_STORAGE_KEY)
    expect(raw).not.toBeNull()
    expect(JSON.parse(raw!)).toEqual({ [songB]: 3.2 })
  })
})
