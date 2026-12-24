export const DEFAULT_LAST_LINE_DURATION = 3.5

/**
 * Fraction of the line's time window spent typing so the completed lyric
 * rests briefly with the blinking cursor before advancing to the next line.
 */
export const TYPING_SPAN_RATIO = 0.68

/**
 * Upper bound (in seconds) for typing a single line so sparse verses followed
 * by long instrumental pauses stay agile and natural instead of dragging out.
 */
export const MAX_TYPING_DURATION = 4.2

export interface TypewriterState {
  visibleText: string
  progress: number
  isComplete: boolean
}

export function getTypewriterState(
  text: string,
  lineStart: number,
  nextLineStart: number | undefined,
  currentTime: number,
  reducedMotion = false,
): TypewriterState {
  if (!text) {
    return { visibleText: '', progress: 1, isComplete: true }
  }

  if (reducedMotion) {
    return { visibleText: text, progress: 1, isComplete: true }
  }

  const lineEnd =
    typeof nextLineStart === 'number' && Number.isFinite(nextLineStart)
      ? nextLineStart
      : lineStart + DEFAULT_LAST_LINE_DURATION
  const rawDuration = lineEnd - lineStart

  if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
    return { visibleText: text, progress: 1, isComplete: true }
  }

  const typingDuration = Math.min(rawDuration * TYPING_SPAN_RATIO, MAX_TYPING_DURATION)
  const elapsed = currentTime - lineStart

  if (elapsed <= 0) {
    return { visibleText: '', progress: 0, isComplete: false }
  }

  if (elapsed >= typingDuration - 1e-9) {
    return { visibleText: text, progress: 1, isComplete: true }
  }

  const progress = Math.max(0, Math.min(1, elapsed / typingDuration))
  const chars = Array.from(text)
  const visibleCount = Math.min(
    chars.length,
    Math.max(1, Math.ceil(chars.length * progress - 1e-9)),
  )

  return {
    visibleText: chars.slice(0, visibleCount).join(''),
    progress,
    isComplete: visibleCount >= chars.length,
  }
}
