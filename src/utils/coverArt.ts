import { cleanTrackQuery } from './lrclib'

export interface ItunesSearchResult {
  artworkUrl100?: string
  trackName?: string
  artistName?: string
  collectionName?: string
  trackTimeMillis?: number
}

interface ItunesSearchResponse {
  results?: ItunesSearchResult[]
}

export interface CoverArtMatchOptions {
  durationSeconds?: number
  rawFileName?: string
}

export interface FetchCoverArtOptions extends CoverArtMatchOptions {
  signal?: AbortSignal
}

const PENALIZED_VARIANT_TERMS = [
  'en vivo',
  'live',
  'remix',
  'karaoke',
  'tribute',
  'cover',
  'instrumental',
] as const

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function containsWholeTerm(normalizedText: string, term: string): boolean {
  if (!normalizedText) return false
  const regex = new RegExp(`(?:^|\\s)${escapeRegExp(term)}(?:$|\\s)`)
  return regex.test(normalizedText)
}

function toHighResArtworkUrl(artworkUrl: string): string {
  return artworkUrl
    .replace(/^http:\/\//i, 'https://')
    .replace(/100x100/i, '600x600')
}

function scoreCandidate(
  candidate: ItunesSearchResult,
  normalizedQuery: string,
  queryTokens: ReadonlySet<string>,
  sourceTextForVariants: string,
  durationSeconds?: number,
): number {
  const normTitle = normalizeText(candidate.trackName ?? '')
  const normArtist = normalizeText(candidate.artistName ?? '')
  const normCollection = normalizeText(candidate.collectionName ?? '')

  let score = 0

  if (normTitle) {
    const artistTitle = `${normArtist} ${normTitle}`.trim()
    const titleArtist = `${normTitle} ${normArtist}`.trim()

    if (normalizedQuery === artistTitle || normalizedQuery === titleArtist) {
      score += 100
    } else if (normalizedQuery === normTitle) {
      score += 85
    } else {
      const titleTokens = normTitle.split(' ').filter(Boolean)
      const matchedTitleTokens = titleTokens.filter((token) =>
        queryTokens.has(token),
      ).length
      const titleRatio = titleTokens.length > 0 ? matchedTitleTokens / titleTokens.length : 0
      score += titleRatio * 45

      if (normalizedQuery.includes(normTitle)) {
        score += 22
      } else if (normTitle.includes(normalizedQuery)) {
        score += 12
      }

      const extraTitleTokens = titleTokens.length - matchedTitleTokens
      if (extraTitleTokens > 0) {
        score -= Math.min(20, extraTitleTokens * 4)
      }
    }
  }

  if (normArtist) {
    const artistTokens = normArtist.split(' ').filter(Boolean)
    const matchedArtistTokens = artistTokens.filter((token) =>
      queryTokens.has(token),
    ).length
    const artistRatio =
      artistTokens.length > 0 ? matchedArtistTokens / artistTokens.length : 0
    score += artistRatio * 35

    if (normalizedQuery.includes(normArtist)) {
      score += 15
    }
  }

  if (
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > 0 &&
    typeof candidate.trackTimeMillis === 'number' &&
    Number.isFinite(candidate.trackTimeMillis) &&
    candidate.trackTimeMillis > 0
  ) {
    const diffSeconds = Math.abs(candidate.trackTimeMillis / 1000 - durationSeconds)
    if (diffSeconds <= 2) {
      score += 35
    } else if (diffSeconds <= 5) {
      score += 25
    } else if (diffSeconds <= 10) {
      score += 12
    } else if (diffSeconds <= 20) {
      score += 3
    } else if (diffSeconds > 30) {
      score -= Math.min(30, (diffSeconds - 30) * 0.5)
    }
  }

  for (const term of PENALIZED_VARIANT_TERMS) {
    if (containsWholeTerm(sourceTextForVariants, term)) {
      continue
    }

    if (containsWholeTerm(normTitle, term)) {
      score -= 38
    } else if (containsWholeTerm(normCollection, term)) {
      score -= 18
    }
  }

  return score
}

/**
 * Selects the best artwork candidate from iTunes Search API results by scoring
 * normalized title/artist match, duration proximity, and variant penalties.
 */
export function selectBestCoverArt(
  results: readonly ItunesSearchResult[],
  query: string,
  options: CoverArtMatchOptions = {},
): ItunesSearchResult | null {
  const validResults = results.filter(
    (item) => typeof item.artworkUrl100 === 'string' && item.artworkUrl100.trim().length > 0,
  )
  if (validResults.length === 0) return null

  const normalizedQuery = normalizeText(cleanTrackQuery(query))
  if (!normalizedQuery) return validResults[0]

  const queryTokens = new Set(normalizedQuery.split(' ').filter(Boolean))
  const sourceTextForVariants = normalizeText(
    `${options.rawFileName ?? ''} ${query}`,
  )

  let bestCandidate = validResults[0]
  let bestScore = -Infinity

  for (const candidate of validResults) {
    const candidateScore = scoreCandidate(
      candidate,
      normalizedQuery,
      queryTokens,
      sourceTextForVariants,
      options.durationSeconds,
    )

    if (candidateScore > bestScore) {
      bestScore = candidateScore
      bestCandidate = candidate
    }
  }

  return bestCandidate
}

/**
 * Fetches high-resolution album art (600x600) from the public iTunes Search API,
 * evaluating up to 10 candidates to pick the closest match.
 * Returns null silently on missing results, network errors or cancellation.
 */
export async function fetchCoverArt(
  query: string,
  options: FetchCoverArtOptions = {},
): Promise<string | null> {
  const cleaned = cleanTrackQuery(query)
  if (!cleaned) return null

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleaned)}&entity=song&limit=10`
    const response = await fetch(url, {
      signal: options.signal,
      headers: { Accept: 'application/json' },
    })

    if (!response.ok) return null

    const data = (await response.json()) as ItunesSearchResponse
    const results = Array.isArray(data.results) ? data.results : []
    const best = selectBestCoverArt(results, cleaned, {
      durationSeconds: options.durationSeconds,
      rawFileName: options.rawFileName ?? query,
    })

    if (!best?.artworkUrl100) return null
    return toHighResArtworkUrl(best.artworkUrl100)
  } catch {
    return null
  }
}
