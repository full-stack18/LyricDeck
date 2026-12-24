export interface LrclibTrack {
  id: number
  trackName: string
  artistName: string
  albumName?: string
  duration?: number
  instrumental?: boolean
  plainLyrics?: string | null
  syncedLyrics?: string | null
}

const AUDIO_EXTENSION_REGEX = /\.(?:mp3|wav|ogg|m4a|flac|aac|opus|wma|webm)$/i

const LEADING_TRACK_NUMBER_REGEX = /^\s*\d{1,3}\s*(?:[.\-)]\s*|\s+-\s+)/

const NOISE_TAG_KEYWORD_REGEX =
  /\b(?:official(?:\s+(?:music\s+)?video|\s+audio|\s+lyric(?:\s+video)?|\s+visualizer)?|music\s+video|lyric(?:\s+video)?|lyrics?|letra(?:\s+oficial)?|video\s+oficial|audio\s+oficial|clip\s+oficial|videoclip|audio|video|visualizer|visualiser|remaster(?:ed)?(?:\s+\d{4})?|radio\s+edit|original\s+mix|extended\s+mix|bonus\s+track|explicit|clean(?:\s+version)?|album\s+version|single\s+version|live(?:\s+at\b[^)\]]*)?|en\s+vivo|hd|hq|4k|uhd|1080p|720p|vevo|mp3|flac|wav|m4a|320\s*kbps|kbps)\b/i

const BRACKETED_SEGMENT_REGEX = /\(([^()]*)\)|\[([^[\]]*)\]/g

const TRAILING_PIPE_NOISE_REGEX =
  /\s*\|\s*(?:official|video|audio|lyrics?|letra|hd|hq|4k|vevo|music\s+video|visualizer).*$/i

/**
 * Strips audio extensions, underscores, slug hyphens and common media tags
 * from a filename to produce a clean LRCLIB / iTunes search query.
 */
export function cleanTrackQuery(filename: string): string {
  if (!filename) return ''

  const baseName = filename.split(/[\\/]/).pop() ?? filename
  const withoutExt = baseName.replace(AUDIO_EXTENSION_REGEX, '')
  const fallback = withoutExt.trim()

  // Normalize underscores before matching bracketed tags so `(Official_Video)` is cleaned.
  let cleaned = withoutExt.replace(/_+/g, ' ')

  // Remove parenthesized or bracketed media noise tags (loop once for adjacent/simple pairs).
  cleaned = cleaned.replace(BRACKETED_SEGMENT_REGEX, (match, paren?: string, bracket?: string) => {
    const inner = (paren ?? bracket ?? '').trim()
    if (!inner) return ' '
    if (NOISE_TAG_KEYWORD_REGEX.test(inner)) return ' '
    // Also drop pure bitrate/year-like noise inside brackets such as [2024] or (320)
    if (/^\d{3,4}k?$/i.test(inner)) return ' '
    return match
  })

  // Remove trailing pipe suffixes like "| Official Video".
  cleaned = cleaned.replace(TRAILING_PIPE_NOISE_REGEX, ' ')

  // Remove leading track numbering such as "01 - " or "02. ".
  cleaned = cleaned.replace(LEADING_TRACK_NUMBER_REGEX, '')

  // Convert slug-style hyphens (e.g. "en-mi-corazon-viviras") to spaces.
  cleaned = cleaned.replace(/(?<=\p{L}|\p{N})-(?=\p{L}|\p{N})/gu, ' ')

  // Remove stray separators and collapse whitespace.
  cleaned = cleaned
    .replace(/\s*[-–—]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:|/\\-]+|[\s.,;:|/\\-]+$/g, '')
    .trim()

  return cleaned || fallback
}

function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function containsNormalizedPhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false
  return ` ${haystack} `.includes(` ${needle} `)
}

/**
 * Collapses a duplicated multi-word artist prefix before a dash separator
 * (e.g. "Motley Crue Motley Crue - Home Sweet Home" -> "Motley Crue - Home Sweet Home")
 * while keeping legitimate single-word repeated band names like "Talk Talk - ...".
 */
export function normalizeSearchQuery(query: string): string {
  const collapsed = query.replace(/\s+/g, ' ').trim()
  if (!collapsed) return ''

  const dashMatch = collapsed.match(/^(.+?)(\s*[-–—]\s*.+)$/)
  if (!dashMatch) return collapsed

  const prefixWords = dashMatch[1].trim().split(' ').filter(Boolean)
  if (prefixWords.length >= 4 && prefixWords.length % 2 === 0) {
    const half = prefixWords.length / 2
    const firstHalf = prefixWords.slice(0, half).map(normalizeToken).join(' ')
    const secondHalf = prefixWords.slice(half).map(normalizeToken).join(' ')
    if (firstHalf && firstHalf === secondHalf) {
      return `${prefixWords.slice(half).join(' ')}${dashMatch[2]}`
    }
  }

  return collapsed
}

export function buildDefaultSearchQuery(
  title?: string,
  artist?: string,
  fallbackFilename?: string | null,
): string {
  const safeTitle =
    title && title.trim() && title.trim() !== 'Pista sin título'
      ? title.trim()
      : ''
  const safeArtist = artist?.trim() ?? ''

  if (safeArtist && safeTitle) {
    const normTitle = normalizeForMatch(safeTitle)
    const normArtist = normalizeForMatch(safeArtist)
    if (containsNormalizedPhrase(normTitle, normArtist)) {
      return normalizeSearchQuery(safeTitle)
    }
    return normalizeSearchQuery(`${safeArtist} ${safeTitle}`)
  }
  if (safeTitle) {
    return normalizeSearchQuery(cleanTrackQuery(safeTitle))
  }
  if (fallbackFilename) {
    return normalizeSearchQuery(cleanTrackQuery(fallbackFilename))
  }
  return ''
}

function isValidLrclibTrack(item: unknown): item is LrclibTrack {
  if (!item || typeof item !== 'object') return false
  const candidate = item as Record<string, unknown>
  return (
    typeof candidate.id === 'number' &&
    typeof candidate.trackName === 'string' &&
    typeof candidate.artistName === 'string'
  )
}

export async function searchLrclib(
  query: string,
  options: { signal?: AbortSignal; limit?: number } = {},
): Promise<LrclibTrack[]> {
  const trimmed = normalizeSearchQuery(query)
  if (!trimmed) return []

  const limit = options.limit ?? 5
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(trimmed)}`

  const response = await fetch(url, {
    signal: options.signal,
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    throw new Error(`LRCLIB respondió con estado ${response.status}`)
  }

  const payload: unknown = await response.json()
  if (!Array.isArray(payload)) {
    return []
  }

  const tracks = payload.filter(isValidLrclibTrack)
  const synced: LrclibTrack[] = []
  const unsynced: LrclibTrack[] = []

  for (const track of tracks) {
    if (typeof track.syncedLyrics === 'string' && track.syncedLyrics.trim().length > 0) {
      synced.push(track)
    } else {
      unsynced.push(track)
    }
  }

  return [...synced, ...unsynced].slice(0, limit)
}

export function findBestSyncedMatch(
  tracks: readonly LrclibTrack[],
  rawQuery: string,
): LrclibTrack | null {
  const normalizedQuery = normalizeForMatch(rawQuery)
  if (!normalizedQuery) return null

  const queryTokens = new Set(normalizedQuery.split(' ').filter(Boolean))

  let bestTrack: LrclibTrack | null = null
  let bestScore = 0

  for (const track of tracks) {
    if (!track.syncedLyrics || !track.syncedLyrics.trim()) continue

    const normTitle = normalizeForMatch(track.trackName)
    const normArtist = normalizeForMatch(track.artistName)
    if (!normTitle) continue

    const artistTitle = `${normArtist} ${normTitle}`.trim()
    const titleArtist = `${normTitle} ${normArtist}`.trim()

    let score = 0
    if (normalizedQuery === artistTitle || normalizedQuery === titleArtist) {
      score = 100
    } else if (normalizedQuery === normTitle) {
      score = 88
    } else {
      const titleTokens = normTitle.split(' ').filter(Boolean)
      const allTitleTokensInQuery =
        titleTokens.length > 0 && titleTokens.every((token) => queryTokens.has(token))

      if (allTitleTokensInQuery) {
        const artistTokens = normArtist.split(' ').filter(Boolean)
        const matchingArtistTokens = artistTokens.filter((token) =>
          queryTokens.has(token),
        ).length

        if (artistTokens.length > 0 && matchingArtistTokens === artistTokens.length) {
          score = 80
        } else if (titleTokens.length === queryTokens.size) {
          score = 72
        }
      }
    }

    if (score > bestScore) {
      bestScore = score
      bestTrack = track
    }
  }

  return bestScore >= 72 ? bestTrack : null
}
