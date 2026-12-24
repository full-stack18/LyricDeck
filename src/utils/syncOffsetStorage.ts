export const SYNC_OFFSET_STORAGE_KEY = 'lyricdeck-sync-offsets'
export const MIN_SYNC_OFFSET_SECONDS = -180
export const MAX_SYNC_OFFSET_SECONDS = 180

function normalizeKeyPart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function clampSyncOffset(value: number): number {
  if (!Number.isFinite(value)) return 0
  const rounded = Math.round(value * 10) / 10
  const clamped = Math.max(
    MIN_SYNC_OFFSET_SECONDS,
    Math.min(MAX_SYNC_OFFSET_SECONDS, rounded),
  )
  return Object.is(clamped, -0) ? 0 : clamped
}

export function getSyncOffsetSongKey(params: {
  audioFileName: string | null
  title?: string
  artist?: string
}): string | null {
  if (params.audioFileName) {
    const normalizedFile = normalizeKeyPart(params.audioFileName)
    if (normalizedFile) {
      return `file:${normalizedFile}`
    }
  }

  const normalizedTitle =
    params.title && params.title.trim() !== 'Pista sin título'
      ? normalizeKeyPart(params.title)
      : ''
  const normalizedArtist = params.artist ? normalizeKeyPart(params.artist) : ''

  if (!normalizedTitle) return null
  return normalizedArtist
    ? `track:${normalizedArtist}|${normalizedTitle}`
    : `track:${normalizedTitle}`
}

function readOffsetMap(): Record<string, number> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(SYNC_OFFSET_STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    const result: Record<string, number> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        result[key] = clampSyncOffset(value)
      }
    }
    return result
  } catch {
    return {}
  }
}

export function loadSyncOffset(songKey: string): number {
  if (!songKey) return 0
  const map = readOffsetMap()
  const saved = map[songKey]
  return typeof saved === 'number' ? clampSyncOffset(saved) : 0
}

export function saveSyncOffset(songKey: string, offset: number): void {
  if (!songKey || typeof window === 'undefined') return
  try {
    const map = readOffsetMap()
    const normalized = clampSyncOffset(offset)
    if (Math.abs(normalized) < 0.05) {
      delete map[songKey]
    } else {
      map[songKey] = normalized
    }
    window.localStorage.setItem(SYNC_OFFSET_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage access errors
  }
}
