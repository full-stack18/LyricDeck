export interface LyricLine {
  time: number
  text: string
}

export interface ParsedLrc {
  title?: string
  artist?: string
  lines: LyricLine[]
}

const METADATA_REGEX = /^\[(ti|ar):(.*)\]$/i
const LEADING_TIMESTAMPS_REGEX = /^(?:\[\d{2,}:[0-5]\d\.\d{2,3}\])+/
const TIMESTAMP_REGEX = /\[(\d{2,}):([0-5]\d)\.(\d{2,3})\]/g

function parseTimestamp(minutes: string, seconds: string, fraction: string): number {
  const mins = Number.parseInt(minutes, 10)
  const secs = Number.parseInt(seconds, 10)
  const ms =
    fraction.length === 2
      ? Number.parseInt(fraction, 10) * 10
      : Number.parseInt(fraction, 10)

  return Number((mins * 60 + secs + ms / 1000).toFixed(3))
}

function formatTimestamp(timeInSeconds: number): string {
  const safeTime = Number.isFinite(timeInSeconds) ? Math.max(0, timeInSeconds) : 0
  const totalCentiseconds = Math.round(safeTime * 100)
  const centiseconds = totalCentiseconds % 100
  const totalSeconds = Math.floor(totalCentiseconds / 100)
  const seconds = totalSeconds % 60
  const minutes = Math.floor(totalSeconds / 60)

  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  const xx = String(centiseconds).padStart(2, '0')

  return `[${mm}:${ss}.${xx}]`
}

export function parseLrc(raw: string): ParsedLrc {
  const result: ParsedLrc = { lines: [] }

  if (!raw) {
    return result
  }

  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      continue
    }

    const metadataMatch = METADATA_REGEX.exec(trimmed)
    if (metadataMatch) {
      const tag = metadataMatch[1].toLowerCase()
      const value = metadataMatch[2].trim()
      if (value) {
        if (tag === 'ti') {
          result.title = value
        } else if (tag === 'ar') {
          result.artist = value
        }
      }
      continue
    }

    const leadingMatch = LEADING_TIMESTAMPS_REGEX.exec(trimmed)
    if (!leadingMatch) {
      continue
    }

    const text = trimmed.slice(leadingMatch[0].length).trim()
    if (!text) {
      continue
    }

    TIMESTAMP_REGEX.lastIndex = 0
    let tsMatch: RegExpExecArray | null
    while ((tsMatch = TIMESTAMP_REGEX.exec(leadingMatch[0])) !== null) {
      result.lines.push({
        time: parseTimestamp(tsMatch[1], tsMatch[2], tsMatch[3]),
        text,
      })
    }
  }

  result.lines.sort((a, b) => a.time - b.time)

  return result
}

export function serializeLrc(data: ParsedLrc): string {
  const output: string[] = []

  if (data.title?.trim()) {
    output.push(`[ti:${data.title.trim()}]`)
  }
  if (data.artist?.trim()) {
    output.push(`[ar:${data.artist.trim()}]`)
  }

  const sortedLines = [...data.lines].sort((a, b) => a.time - b.time)
  for (const line of sortedLines) {
    output.push(`${formatTimestamp(line.time)}${line.text}`)
  }

  return output.join('\n')
}

export function findActiveLineIndex(
  lines: readonly LyricLine[],
  currentTime: number,
): number {
  if (lines.length === 0 || currentTime < lines[0].time) {
    return -1
  }

  let low = 0
  let high = lines.length - 1
  let result = -1

  while (low <= high) {
    const mid = (low + high) >> 1
    if (lines[mid].time <= currentTime) {
      result = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }

  return result
}
