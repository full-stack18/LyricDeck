import { parseLrc, type LyricLine } from './lrcParser'

export const SHOW_TRANSLATION_STORAGE_KEY = 'lyricdeck-show-translation'

export function loadShowTranslation(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SHOW_TRANSLATION_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveShowTranslation(show: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      SHOW_TRANSLATION_STORAGE_KEY,
      show ? 'true' : 'false',
    )
  } catch {
    // Ignore storage access errors
  }
}

const TIMESTAMP_PREFIX_CHECK = /^\[\d{2,}:[0-5]\d\.\d{2,3}\]/

/**
 * Parses pasted or uploaded translation lines into an array aligned with the
 * song's lyric lines. Supports both plain text (one verse per line) and synced
 * `.lrc` translation files.
 */
export function parseTranslationLines(
  raw: string,
  lyricLines: readonly LyricLine[] = [],
): string[] {
  if (!raw || !raw.trim()) return []

  const rawRows = raw.split(/\r?\n/)
  const looksLikeLrc = rawRows.some((line) =>
    TIMESTAMP_PREFIX_CHECK.test(line.trim()),
  )

  if (looksLikeLrc) {
    const parsed = parseLrc(raw)
    if (parsed.lines.length === 0) return []
    if (lyricLines.length === 0) {
      return parsed.lines.map((line) => line.text)
    }

    // Align by nearest timestamp within 1.5s when timestamps exist; fall back to index.
    return lyricLines.map((lyricLine, index) => {
      let bestMatch: { text: string; diff: number } | null = null
      for (const candidate of parsed.lines) {
        const diff = Math.abs(candidate.time - lyricLine.time)
        if (diff <= 1.5 && (!bestMatch || diff < bestMatch.diff)) {
          bestMatch = { text: candidate.text, diff }
        }
      }
      if (bestMatch) return bestMatch.text
      return parsed.lines[index]?.text ?? ''
    })
  }

  const trimmedRows = rawRows.map((line) => line.trim())
  const nonEmptyRows = trimmedRows.filter(Boolean)

  if (lyricLines.length > 0 && trimmedRows.length === lyricLines.length) {
    return trimmedRows
  }

  // Strip leading/trailing empty lines while preserving intentional inner blanks when counts align
  let start = 0
  let end = trimmedRows.length
  while (start < end && trimmedRows[start] === '') start++
  while (end > start && trimmedRows[end - 1] === '') end--
  const sliced = trimmedRows.slice(start, end)

  if (lyricLines.length > 0 && sliced.length === lyricLines.length) {
    return sliced
  }

  return nonEmptyRows
}

export function countValidTranslations(
  translations: readonly string[] | undefined,
): number {
  if (!translations || translations.length === 0) return 0
  let count = 0
  for (const line of translations) {
    if (line && line.trim().length > 0) count++
  }
  return count
}
