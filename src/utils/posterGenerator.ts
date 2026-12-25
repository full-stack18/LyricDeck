import {
  toSlugFilename,
  type EditorLanguage,
  type LanguageToken,
} from '../config/editorLanguages'
import type { EditorTheme } from '../config/editorThemes'
import {
  DEFAULT_DARK_AMBIENT_RGB,
  isExternalHttpUrl,
  parseRgbTriplet,
} from './dominantColor'
import type { LyricLine } from './lrcParser'

export type PosterFormat = 'portrait' | 'landscape'
export type PosterLayout = 'classic' | 'split'

export const POSTER_LAYOUT_STORAGE_KEY = 'lyricdeck-poster-layout'
export const MIN_POSTER_LINE_COUNT = 1
export const MAX_POSTER_LINE_COUNT = 5

export interface PosterDimensions {
  width: number
  height: number
  label: string
  ratioLabel: string
}

export const POSTER_DIMENSIONS: Record<PosterFormat, PosterDimensions> = {
  portrait: {
    width: 1080,
    height: 1350,
    label: '1080×1350',
    ratioLabel: '4:5',
  },
  landscape: {
    width: 1200,
    height: 675,
    label: '1200×675',
    ratioLabel: '16:9',
  },
}

export interface PosterRenderOptions {
  lines: readonly LyricLine[]
  selectedIndex: number
  lineCount?: number
  layout?: PosterLayout
  translations?: readonly string[]
  showTranslation?: boolean
  includeContext?: boolean
  title: string
  artist?: string
  coverUrl: string | null
  ambientRgb: string
  editorTheme: EditorTheme
  editorLanguage: EditorLanguage
  format: PosterFormat
}

export interface PosterExportResult {
  ok: boolean
  filename: string
  usedCoverFallback: boolean
  error?: string
}

export interface PosterSelectionRange {
  startIndex: number
  endIndex: number
  count: number
  maxCount: number
}

export interface PosterCodeBlockInput {
  selectedLines: readonly {
    lineNumber: number
    text: string
    showComma: boolean
    translation: string
  }[]
  prevLine: {
    lineNumber: number
    text: string
    showComma: boolean
  } | null
  nextLine: {
    lineNumber: number
    text: string
    showComma: boolean
  } | null
  commentPrefix: string
  textMaxW: number
  maxBodyH: number
  initialFontSize: number
  minFontSize: number
  maxFontSize?: number
  isPortrait: boolean
  measureText: (
    text: string,
    fontWeight: number,
    fontSize: number,
    italic?: boolean,
  ) => number
}

export interface PosterWrappedSelectedLine {
  lineNumber: number
  rows: string[]
  translationRows: string[]
}

export interface PosterCodeLayoutMetrics {
  codeFontSize: number
  lineH: number
  ctxFontSize: number
  ctxLineH: number
  openingH: number
  closingH: number
  selectedGap: number
  translationGap: number
  bandPadY: number
  contextGap: number
  activeBlockH: number
  prevRows: string[]
  nextRows: string[]
  selectedWrapped: PosterWrappedSelectedLine[]
  totalContentH: number
}

const MONO_FONT_STACK =
  '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
const SANS_FONT_STACK =
  '"Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'

export function clampPosterLineCount(count: number): number {
  if (!Number.isFinite(count)) return MIN_POSTER_LINE_COUNT
  return Math.max(
    MIN_POSTER_LINE_COUNT,
    Math.min(MAX_POSTER_LINE_COUNT, Math.round(count)),
  )
}

export function loadPosterLayout(): PosterLayout {
  if (typeof window === 'undefined') return 'classic'
  try {
    return window.localStorage.getItem(POSTER_LAYOUT_STORAGE_KEY) === 'split'
      ? 'split'
      : 'classic'
  } catch {
    return 'classic'
  }
}

export function savePosterLayout(layout: PosterLayout): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(POSTER_LAYOUT_STORAGE_KEY, layout)
  } catch {
    // Ignore storage access errors
  }
}

export function resolvePosterSelection(
  totalLines: number,
  selectedIndex: number,
  lineCount = 1,
): PosterSelectionRange {
  if (totalLines <= 0) {
    return { startIndex: 0, endIndex: 0, count: 1, maxCount: 1 }
  }
  const safeStart = Number.isFinite(selectedIndex) ? Math.floor(selectedIndex) : 0
  const startIndex = Math.max(0, Math.min(totalLines - 1, safeStart))
  const maxCount = Math.min(MAX_POSTER_LINE_COUNT, totalLines - startIndex)
  const count = Math.min(clampPosterLineCount(lineCount), maxCount)
  return {
    startIndex,
    endIndex: startIndex + count - 1,
    count,
    maxCount,
  }
}

export function loadCoverImageSafe(
  url: string | null,
  timeoutMs = 4000,
): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)

  return new Promise((resolve) => {
    const img = new Image()
    let settled = false

    const finish = (value: HTMLImageElement | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timerId)
      resolve(value)
    }

    const timerId = window.setTimeout(() => finish(null), timeoutMs)

    if (isExternalHttpUrl(url)) {
      img.crossOrigin = 'anonymous'
    }
    img.decoding = 'async'
    img.onload = () => finish(img.naturalWidth > 0 ? img : null)
    img.onerror = () => finish(null)
    img.src = url
  })
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapTextWithMeasure(
  text: string,
  maxWidth: number,
  measure: (candidate: string) => number,
): string[] {
  const clean = text.trim()
  if (!clean) return ['']
  const safeMaxWidth = Math.max(20, maxWidth)

  const words = clean.split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (measure(candidate) <= safeMaxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      if (measure(word) <= safeMaxWidth) {
        current = word
      } else {
        // Hard-break very long single words/URLs
        let chunk = ''
        for (const ch of word) {
          const nextChunk = chunk + ch
          if (chunk && measure(nextChunk) > safeMaxWidth) {
            lines.push(chunk)
            chunk = ch
          } else {
            chunk = nextChunk
          }
        }
        current = chunk
      }
    }
  }
  if (current) lines.push(current)
  return lines
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  return wrapTextWithMeasure(text, maxWidth, (candidate) =>
    ctx.measureText(candidate).width,
  )
}

function formatQuotedLyric(text: string, showComma: boolean): string {
  return `"${text.replaceAll('"', '\\"')}"${showComma ? ',' : ''}`
}

function computePosterMaxFontSize(
  initialFontSize: number,
  minFontSize: number,
  count: number,
  firstLength: number,
  isPortrait: boolean,
  hasContext: boolean,
  hasTranslation: boolean,
): number {
  const formatCap = isPortrait ? 34 : 30
  let targetSize: number

  if (count <= 1) {
    if (firstLength > 90) {
      targetSize = isPortrait
        ? Math.min(28, initialFontSize)
        : Math.min(24, initialFontSize)
    } else if (firstLength > 56) {
      targetSize = isPortrait
        ? Math.min(31, initialFontSize + 2)
        : Math.min(27, initialFontSize + 2)
    } else if (hasContext || hasTranslation) {
      targetSize = initialFontSize + 2
    } else {
      targetSize = initialFontSize + (isPortrait ? 3 : 4)
    }
  } else if (count === 2) {
    targetSize = initialFontSize + 2
  } else if (count === 3) {
    targetSize = initialFontSize
  } else if (count === 4) {
    targetSize = initialFontSize - (isPortrait ? 2 : 1)
  } else {
    targetSize = initialFontSize - (isPortrait ? 3 : 2)
  }

  return Math.max(minFontSize, Math.min(formatCap, Math.round(targetSize)))
}

export function fitPosterCodeLayout(
  input: PosterCodeBlockInput,
): PosterCodeLayoutMetrics {
  const count = input.selectedLines.length
  const firstLength = input.selectedLines[0]?.text.length ?? 0
  const hasContext = Boolean(input.prevLine || input.nextLine)
  const hasTranslation = input.selectedLines.some((line) => Boolean(line.translation))

  const startFontSize =
    input.maxFontSize !== undefined
      ? Math.max(input.minFontSize, Math.round(input.maxFontSize))
      : computePosterMaxFontSize(
          input.initialFontSize,
          input.minFontSize,
          count,
          firstLength,
          input.isPortrait,
          hasContext,
          hasTranslation,
        )

  const computeForSize = (codeFontSize: number): PosterCodeLayoutMetrics => {
    const isDense = count >= 4
    const isSingle = count <= 1
    const isDouble = count === 2
    const isTriple = count === 3

    const lineH = Math.round(
      codeFontSize *
        (isSingle
          ? 1.62
          : isDouble
            ? 1.54
            : isTriple
              ? 1.46
              : 1.36),
    )
    const ctxFontSize = Math.max(
      9,
      Math.round(
        codeFontSize *
          (isSingle ? 0.76 : isDouble ? 0.78 : isTriple ? 0.8 : 0.82),
      ),
    )
    const ctxLineH = Math.round(
      ctxFontSize * (isDense ? 1.32 : isTriple ? 1.4 : isDouble ? 1.44 : 1.46),
    )
    const closingH = Math.max(
      12,
      Math.round(codeFontSize * 1.16),
    )
    const contextGap = Math.max(
      6,
      Math.round(
        codeFontSize *
          (isSingle ? 0.56 : isDouble ? 0.5 : isTriple ? 0.44 : 0.34),
      ),
    )
    const openingGap = input.prevLine
      ? Math.max(4, Math.round(codeFontSize * (isDense ? 0.22 : 0.36)))
      : contextGap
    const openingH = closingH + openingGap
    const selectedGap = isSingle
      ? 0
      : isDouble
        ? Math.round(codeFontSize * 0.46)
        : isTriple
          ? Math.round(codeFontSize * 0.4)
          : Math.round(codeFontSize * 0.32)
    const translationGap = Math.max(
      2,
      Math.round(codeFontSize * (isSingle ? 0.16 : 0.14)),
    )
    const bandPadY = Math.max(
      8,
      Math.round(
        codeFontSize *
          (isSingle ? 0.56 : isDouble ? 0.52 : isTriple ? 0.46 : 0.38),
      ),
    )
    const contextRowCap = count >= 3 ? 1 : input.isPortrait ? 2 : 1

    const selectedWrapped: PosterWrappedSelectedLine[] = input.selectedLines.map(
      (line) => {
        const quoted = formatQuotedLyric(line.text, line.showComma)
        const rows = wrapTextWithMeasure(quoted, input.textMaxW, (candidate) =>
          input.measureText(candidate, 600, codeFontSize, false),
        )
        const translationRows = line.translation
          ? wrapTextWithMeasure(
              `${input.commentPrefix} ${line.translation}`,
              input.textMaxW,
              (candidate) =>
                input.measureText(candidate, 400, ctxFontSize, true),
            )
          : []
        return {
          lineNumber: line.lineNumber,
          rows,
          translationRows,
        }
      },
    )

    const prevRows = input.prevLine
      ? wrapTextWithMeasure(
          formatQuotedLyric(input.prevLine.text, input.prevLine.showComma),
          input.textMaxW,
          (candidate) => input.measureText(candidate, 400, ctxFontSize, false),
        ).slice(0, contextRowCap)
      : []

    const nextRows = input.nextLine
      ? wrapTextWithMeasure(
          formatQuotedLyric(input.nextLine.text, input.nextLine.showComma),
          input.textMaxW,
          (candidate) => input.measureText(candidate, 400, ctxFontSize, false),
        ).slice(0, contextRowCap)
      : []

    let activeInnerH = 0
    selectedWrapped.forEach((item, idx) => {
      activeInnerH += item.rows.length * lineH
      if (item.translationRows.length > 0) {
        activeInnerH += translationGap + item.translationRows.length * ctxLineH
      }
      if (idx < selectedWrapped.length - 1) {
        activeInnerH += selectedGap
      }
    })

    const activeBlockH = activeInnerH + bandPadY * 2
    const prevH = prevRows.length > 0 ? prevRows.length * ctxLineH + contextGap : 0
    const nextH = nextRows.length > 0 ? nextRows.length * ctxLineH + contextGap : 0
    const totalContentH = openingH + prevH + activeBlockH + nextH + contextGap + closingH

    return {
      codeFontSize,
      lineH,
      ctxFontSize,
      ctxLineH,
      openingH,
      closingH,
      selectedGap,
      translationGap,
      bandPadY,
      contextGap,
      activeBlockH,
      prevRows,
      nextRows,
      selectedWrapped,
      totalContentH,
    }
  }

  let best = computeForSize(startFontSize)
  if (best.totalContentH <= input.maxBodyH) {
    return best
  }

  for (let size = startFontSize - 1; size >= input.minFontSize; size -= 1) {
    const candidate = computeForSize(size)
    best = candidate
    if (candidate.totalContentH <= input.maxBodyH) {
      return candidate
    }
  }

  // Last-resort safety pass for extremely long multi-line excerpts
  const hardFloor = 9
  for (let size = input.minFontSize - 1; size >= hardFloor; size -= 1) {
    const candidate = computeForSize(size)
    best = candidate
    if (candidate.totalContentH <= input.maxBodyH) {
      return candidate
    }
  }

  return best
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  const ellipsis = '…'
  let end = text.length
  while (end > 0 && ctx.measureText(text.slice(0, end) + ellipsis).width > maxWidth) {
    end -= 1
  }
  return text.slice(0, end).trimEnd() + ellipsis
}

function getTokenColor(
  kind: LanguageToken['kind'],
  vars: EditorTheme['cssVars'],
): string {
  switch (kind) {
    case 'keyword':
      return vars['--editor-keyword']
    case 'identifier':
      return vars['--editor-identifier']
    case 'operator':
      return vars['--editor-operator']
    case 'bracket':
      return vars['--editor-bracket']
    default:
      return vars['--editor-text']
  }
}

function drawTokenLine(
  ctx: CanvasRenderingContext2D,
  tokens: readonly LanguageToken[],
  x: number,
  y: number,
  vars: EditorTheme['cssVars'],
  fontSize: number,
  alpha = 1,
) {
  ctx.save()
  ctx.globalAlpha = alpha
  let cursorX = x
  for (const token of tokens) {
    ctx.font = `${token.kind === 'keyword' ? 600 : 500} ${fontSize}px ${MONO_FONT_STACK}`
    ctx.fillStyle = getTokenColor(token.kind, vars)
    ctx.fillText(token.text, cursorX, y)
    cursorX += ctx.measureText(token.text).width
  }
  ctx.restore()
}

function drawCoverSurface(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
  isDarkTheme: boolean,
) {
  if (!img) {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h)
    grad.addColorStop(
      0,
      isDarkTheme
        ? `rgba(${r}, ${g}, ${b}, 0.58)`
        : `rgba(${r}, ${g}, ${b}, 0.42)`,
    )
    grad.addColorStop(
      1,
      isDarkTheme ? 'rgba(15, 23, 42, 0.96)' : 'rgba(226, 232, 240, 0.96)',
    )
    ctx.fillStyle = grad
    ctx.fillRect(x, y, w, h)

    const size = Math.min(w, h)
    const cx = x + w / 2
    const cy = y + h / 2
    ctx.strokeStyle = isDarkTheme
      ? 'rgba(255, 255, 255, 0.24)'
      : 'rgba(15, 23, 42, 0.2)'
    ctx.lineWidth = Math.max(1.5, size * 0.025)
    ctx.beginPath()
    ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(cx, cy, size * 0.17, 0, Math.PI * 2)
    ctx.stroke()

    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
    ctx.beginPath()
    ctx.arc(cx, cy, size * 0.065, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  const targetRatio = w / h
  const imgRatio = img.naturalWidth / img.naturalHeight
  let drawW = w
  let drawH = h
  let offsetX = x
  let offsetY = y

  if (imgRatio > targetRatio) {
    drawW = h * imgRatio
    offsetX = x - (drawW - w) / 2
  } else if (imgRatio < targetRatio) {
    drawH = w / imgRatio
    offsetY = y - (drawH - h) / 2
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH)
}

function drawCoverThumbnail(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  r: number,
  g: number,
  b: number,
  borderColor: string,
  isDarkTheme: boolean,
) {
  ctx.save()
  drawRoundedRect(ctx, x, y, size, size, size * 0.2)
  ctx.clip()
  drawCoverSurface(ctx, img, x, y, size, size, r, g, b, isDarkTheme)
  ctx.restore()

  ctx.save()
  drawRoundedRect(ctx, x, y, size, size, size * 0.2)
  ctx.strokeStyle = borderColor
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  isDarkTheme: boolean,
) {
  const bgBase = ctx.createLinearGradient(0, 0, width, height)
  if (isDarkTheme) {
    bgBase.addColorStop(
      0,
      `rgb(${Math.round(r * 0.24 + 8)}, ${Math.round(g * 0.24 + 10)}, ${Math.round(b * 0.24 + 14)})`,
    )
    bgBase.addColorStop(0.5, '#0c0d12')
    bgBase.addColorStop(
      1,
      `rgb(${Math.round(r * 0.18 + 10)}, ${Math.round(g * 0.16 + 10)}, ${Math.round(b * 0.26 + 16)})`,
    )
  } else {
    bgBase.addColorStop(
      0,
      `rgb(${Math.round(238 + r * 0.06)}, ${Math.round(241 + g * 0.06)}, ${Math.round(246 + b * 0.04)})`,
    )
    bgBase.addColorStop(0.55, '#eef2f6')
    bgBase.addColorStop(
      1,
      `rgb(${Math.round(224 + r * 0.1)}, ${Math.round(228 + g * 0.1)}, ${Math.round(236 + b * 0.1)})`,
    )
  }
  ctx.fillStyle = bgBase
  ctx.fillRect(0, 0, width, height)

  const glowA = ctx.createRadialGradient(
    width * 0.18,
    height * 0.16,
    0,
    width * 0.18,
    height * 0.16,
    width * 0.62,
  )
  glowA.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${isDarkTheme ? 0.34 : 0.26})`)
  glowA.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
  ctx.fillStyle = glowA
  ctx.fillRect(0, 0, width, height)

  const glowB = ctx.createRadialGradient(
    width * 0.86,
    height * 0.86,
    0,
    width * 0.86,
    height * 0.86,
    width * 0.56,
  )
  glowB.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${isDarkTheme ? 0.26 : 0.18})`)
  glowB.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
  ctx.fillStyle = glowB
  ctx.fillRect(0, 0, width, height)
}

interface PreparedPosterLyrics {
  selection: PosterSelectionRange
  selectedLines: PosterCodeBlockInput['selectedLines']
  prevLine: PosterCodeBlockInput['prevLine']
  nextLine: PosterCodeBlockInput['nextLine']
  closingLineNumber: number
  lineNumDigits: number
}

function preparePosterLyrics(options: PosterRenderOptions): PreparedPosterLyrics {
  const totalLines = options.lines.length
  const selection = resolvePosterSelection(
    totalLines,
    options.selectedIndex,
    options.lineCount ?? 1,
  )

  const selectedLines =
    totalLines > 0
      ? options.lines
          .slice(selection.startIndex, selection.endIndex + 1)
          .map((line, offset) => {
            const index = selection.startIndex + offset
            return {
              lineNumber: index + 2,
              text: line.text,
              showComma:
                index < totalLines - 1 || options.editorLanguage.trailingComma,
              translation: options.showTranslation
                ? options.translations?.[index]?.trim() || ''
                : '',
            }
          })
      : [
          {
            lineNumber: 2,
            text: options.title || 'Lyric',
            showComma: options.editorLanguage.trailingComma,
            translation: '',
          },
        ]

  const prevLine =
    options.includeContext && totalLines > 0 && selection.startIndex > 0
      ? {
          lineNumber: selection.startIndex + 1,
          text: options.lines[selection.startIndex - 1]!.text,
          showComma: true,
        }
      : null

  const nextLine =
    options.includeContext &&
    totalLines > 0 &&
    selection.endIndex < totalLines - 1
      ? {
          lineNumber: selection.endIndex + 3,
          text: options.lines[selection.endIndex + 1]!.text,
          showComma:
            selection.endIndex + 1 < totalLines - 1 ||
            options.editorLanguage.trailingComma,
        }
      : null

  const closingLineNumber = (totalLines || 1) + 2
  const lineNumDigits = Math.max(2, String(closingLineNumber).length)

  return {
    selection,
    selectedLines,
    prevLine,
    nextLine,
    closingLineNumber,
    lineNumDigits,
  }
}

function drawEditorHeader(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  headerH: number,
  isPortrait: boolean,
  title: string,
  editorLanguage: EditorLanguage,
  vars: EditorTheme['cssVars'],
) {
  ctx.fillStyle = vars['--editor-header-bg']
  ctx.fillRect(cardX, cardY, cardW, headerH)

  ctx.fillStyle = vars['--editor-border']
  ctx.fillRect(cardX, cardY + headerH - 1, cardW, 1)

  const dotY = cardY + headerH / 2
  const dotR = isPortrait ? 7 : 6
  const dotGap = isPortrait ? 22 : 19
  const dotStartX = cardX + (isPortrait ? 28 : 24)
  const dotColors = ['#ff5f57', '#febc2e', '#28c840']
  dotColors.forEach((color, idx) => {
    ctx.beginPath()
    ctx.arc(dotStartX + idx * dotGap, dotY, dotR, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  })

  const filename = toSlugFilename(title, editorLanguage.extension)
  ctx.font = `500 ${isPortrait ? 18 : 15}px ${MONO_FONT_STACK}`
  ctx.fillStyle = vars['--editor-text-muted']
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    truncateText(ctx, filename, Math.max(80, cardW - 196)),
    cardX + cardW / 2,
    dotY + 1,
  )
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}

function drawCodeBody(
  ctx: CanvasRenderingContext2D,
  params: {
    cardX: number
    cardW: number
    bodyTop: number
    bodyHeight: number
    bodyPadX: number
    bodyPadY: number
    lineNumDigits: number
    indentX: number
    metrics: PosterCodeLayoutMetrics
    closingLineNumber: number
    editorLanguage: EditorLanguage
    vars: EditorTheme['cssVars']
  },
) {
  const {
    cardX,
    cardW,
    bodyTop,
    bodyHeight,
    bodyPadX,
    bodyPadY,
    lineNumDigits,
    indentX,
    metrics,
    closingLineNumber,
    editorLanguage,
    vars,
  } = params

  const numColW = Math.max(30, lineNumDigits * Math.round(metrics.codeFontSize * 0.56))
  const lineNumX = cardX + bodyPadX + numColW
  const gutterLineX = lineNumX + 14
  const codeX = gutterLineX + 16
  const contentStartY = bodyTop + bodyPadY

  // Vertical gutter separator
  const gutterInset = Math.min(18, Math.round(bodyPadY * 0.6))
  ctx.fillStyle = vars['--editor-border-subtle']
  ctx.fillRect(gutterLineX, bodyTop + gutterInset, 1, Math.max(0, bodyHeight - gutterInset * 2))

  const lineNumFontSize = Math.max(9, Math.round(metrics.codeFontSize * 0.72))
  const rawTokenFontSize = Math.max(9, Math.round(metrics.codeFontSize * 0.88))
  const measureTokenLineWidth = (
    tokens: readonly LanguageToken[],
    size: number,
  ) => {
    let totalW = 0
    for (const token of tokens) {
      ctx.font = `${token.kind === 'keyword' ? 600 : 500} ${size}px ${MONO_FONT_STACK}`
      totalW += ctx.measureText(token.text).width
    }
    return totalW
  }
  const maxTokenW = Math.max(80, cardX + cardW - bodyPadX - codeX)
  const widestTokenW = Math.max(
    measureTokenLineWidth(editorLanguage.openingTokens, rawTokenFontSize),
    measureTokenLineWidth(editorLanguage.closingTokens, rawTokenFontSize),
  )
  const tokenFontSize =
    widestTokenW > maxTokenW
      ? Math.max(9, Math.floor((rawTokenFontSize * maxTokenW) / widestTokenW))
      : rawTokenFontSize

  ctx.textBaseline = 'top'

  const drawLineNumber = (num: number, yPos: number, active: boolean) => {
    ctx.save()
    ctx.font = `${active ? 600 : 400} ${lineNumFontSize}px ${MONO_FONT_STACK}`
    ctx.fillStyle = active
      ? vars['--editor-line-num-active']
      : vars['--editor-line-num']
    ctx.textAlign = 'right'
    ctx.fillText(String(num).padStart(lineNumDigits, '0'), lineNumX, yPos)
    ctx.restore()
  }

  let y = contentStartY

  // Line 1: opening syntax
  const edgeRowH = metrics.closingH
  const openingTextY = y + Math.round((edgeRowH - tokenFontSize) / 2)
  drawLineNumber(
    1,
    y + Math.round((edgeRowH - lineNumFontSize) / 2),
    false,
  )
  drawTokenLine(
    ctx,
    editorLanguage.openingTokens,
    codeX,
    openingTextY,
    vars,
    tokenFontSize,
    0.9,
  )
  y += metrics.openingH

  // Previous context line
  if (metrics.prevRows.length > 0) {
    const prevNum = Math.max(1, (metrics.selectedWrapped[0]?.lineNumber ?? 2) - 1)
    drawLineNumber(
      prevNum,
      y + Math.round((metrics.ctxLineH - lineNumFontSize) * 0.45),
      false,
    )
    ctx.save()
    ctx.font = `400 ${metrics.ctxFontSize}px ${MONO_FONT_STACK}`
    ctx.fillStyle = vars['--editor-string']
    ctx.globalAlpha = 0.42
    metrics.prevRows.forEach((row, idx) => {
      ctx.fillText(
        row,
        codeX + indentX,
        y + idx * metrics.ctxLineH + Math.round((metrics.ctxLineH - metrics.ctxFontSize) * 0.42),
      )
    })
    ctx.restore()
    y += metrics.prevRows.length * metrics.ctxLineH + metrics.contextGap
  }

  // Highlighted active band covering all selected lines
  const bandTop = y
  ctx.fillStyle = vars['--editor-active-row-bg']
  ctx.fillRect(cardX, bandTop, cardW, metrics.activeBlockH)

  ctx.fillStyle = vars['--editor-active-bar']
  ctx.fillRect(cardX, bandTop, 4, metrics.activeBlockH)

  let innerY = bandTop + metrics.bandPadY
  metrics.selectedWrapped.forEach((item, lineIdx) => {
    drawLineNumber(
      item.lineNumber,
      innerY + Math.round((metrics.lineH - lineNumFontSize) * 0.45),
      true,
    )

    ctx.save()
    ctx.font = `600 ${metrics.codeFontSize}px ${MONO_FONT_STACK}`
    ctx.fillStyle = vars['--editor-string-active']
    item.rows.forEach((row, rowIdx) => {
      ctx.fillText(
        row,
        codeX + indentX,
        innerY +
          rowIdx * metrics.lineH +
          Math.round((metrics.lineH - metrics.codeFontSize) * 0.42),
      )
    })
    ctx.restore()

    innerY += item.rows.length * metrics.lineH

    if (item.translationRows.length > 0) {
      innerY += metrics.translationGap
      ctx.save()
      ctx.font = `italic 400 ${metrics.ctxFontSize}px ${MONO_FONT_STACK}`
      ctx.fillStyle = vars['--editor-text-muted']
      item.translationRows.forEach((row, rowIdx) => {
        ctx.fillText(
          row,
          codeX + indentX,
          innerY +
            rowIdx * metrics.ctxLineH +
            Math.round((metrics.ctxLineH - metrics.ctxFontSize) * 0.42),
        )
      })
      ctx.restore()
      innerY += item.translationRows.length * metrics.ctxLineH
    }

    if (lineIdx < metrics.selectedWrapped.length - 1) {
      innerY += metrics.selectedGap
    }
  })

  y = bandTop + metrics.activeBlockH

  // Next context line
  if (metrics.nextRows.length > 0) {
    y += metrics.contextGap
    const lastSelected = metrics.selectedWrapped[metrics.selectedWrapped.length - 1]
    const nextNum = (lastSelected?.lineNumber ?? 2) + 1
    drawLineNumber(
      nextNum,
      y + Math.round((metrics.ctxLineH - lineNumFontSize) * 0.45),
      false,
    )
    ctx.save()
    ctx.font = `400 ${metrics.ctxFontSize}px ${MONO_FONT_STACK}`
    ctx.fillStyle = vars['--editor-string']
    ctx.globalAlpha = 0.42
    metrics.nextRows.forEach((row, idx) => {
      ctx.fillText(
        row,
        codeX + indentX,
        y + idx * metrics.ctxLineH + Math.round((metrics.ctxLineH - metrics.ctxFontSize) * 0.42),
      )
    })
    ctx.restore()
    y += metrics.nextRows.length * metrics.ctxLineH
  }

  // Closing syntax
  y += metrics.contextGap
  drawLineNumber(
    closingLineNumber,
    y + Math.round((edgeRowH - lineNumFontSize) / 2),
    false,
  )
  drawTokenLine(
    ctx,
    editorLanguage.closingTokens,
    codeX,
    y + Math.round((edgeRowH - tokenFontSize) / 2),
    vars,
    tokenFontSize,
    0.9,
  )

  ctx.textBaseline = 'alphabetic'
}

function drawCardFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  isDarkTheme: boolean,
) {
  ctx.save()
  drawRoundedRect(ctx, x, y, w, h, radius)
  ctx.strokeStyle = isDarkTheme
    ? 'rgba(255, 255, 255, 0.14)'
    : 'rgba(15, 23, 42, 0.1)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}

function measureCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontWeight: number,
  fontSize: number,
  italic = false,
): number {
  ctx.font = `${italic ? 'italic ' : ''}${fontWeight} ${fontSize}px ${MONO_FONT_STACK}`
  return ctx.measureText(text).width
}

function renderClassicPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: PosterRenderOptions,
  prepared: PreparedPosterLyrics,
  coverImage: HTMLImageElement | null,
  rgb: { r: number; g: number; b: number },
) {
  const isPortrait = options.format === 'portrait'
  const vars = options.editorTheme.cssVars
  const isDarkTheme = options.editorTheme.tone === 'dark'

  const outerPadX = isPortrait ? 84 : 88
  const outerPadY = isPortrait ? 92 : 48
  const cardX = outerPadX
  const cardW = width - outerPadX * 2
  const headerH = isPortrait ? 62 : 48
  const footerH = isPortrait ? 128 : 92
  const bodyPadX = isPortrait ? 42 : 34
  const bodyPadY = isPortrait ? 34 : 24
  const maxCardH = height - outerPadY * 2
  const maxBodyH = maxCardH - headerH - footerH - bodyPadY * 2

  const indentX = isPortrait ? 16 : 14
  const initialFontSize = isPortrait ? 31 : 25
  const minFontSize = isPortrait ? 15 : 13
  const hasContext = Boolean(prepared.prevLine || prepared.nextLine)
  const hasTranslation = prepared.selectedLines.some((line) =>
    Boolean(line.translation),
  )
  const maxFontSize = computePosterMaxFontSize(
    initialFontSize,
    minFontSize,
    prepared.selectedLines.length,
    prepared.selectedLines[0]?.text.length ?? 0,
    isPortrait,
    hasContext,
    hasTranslation,
  )
  const numColReserve =
    Math.max(30, prepared.lineNumDigits * Math.round(maxFontSize * 0.56)) + 30
  const textMaxW = cardW - bodyPadX * 2 - numColReserve - indentX - 8

  const metrics = fitPosterCodeLayout({
    selectedLines: prepared.selectedLines,
    prevLine: prepared.prevLine,
    nextLine: prepared.nextLine,
    commentPrefix: options.editorLanguage.commentPrefix,
    textMaxW,
    maxBodyH,
    initialFontSize,
    minFontSize,
    maxFontSize,
    isPortrait,
    measureText: (text, weight, size, italic) =>
      measureCanvasText(ctx, text, weight, size, italic),
  })

  const cardH = Math.min(
    maxCardH,
    headerH + bodyPadY * 2 + metrics.totalContentH + footerH,
  )
  const cardY = Math.round((height - cardH) / 2)
  const cardRadius = isPortrait ? 28 : 22

  // Card drop shadow
  ctx.save()
  ctx.shadowColor = isDarkTheme
    ? 'rgba(0, 0, 0, 0.58)'
    : 'rgba(15, 23, 42, 0.18)'
  ctx.shadowBlur = isPortrait ? 88 : 64
  ctx.shadowOffsetY = isPortrait ? 34 : 24
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius)
  ctx.fillStyle = vars['--editor-bg']
  ctx.fill()
  ctx.restore()

  ctx.save()
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius)
  ctx.clip()

  drawEditorHeader(
    ctx,
    cardX,
    cardY,
    cardW,
    headerH,
    isPortrait,
    options.title,
    options.editorLanguage,
    vars,
  )

  const bodyTop = cardY + headerH
  const bodyHeight = cardH - headerH - footerH
  drawCodeBody(ctx, {
    cardX,
    cardW,
    bodyTop,
    bodyHeight,
    bodyPadX,
    bodyPadY,
    lineNumDigits: prepared.lineNumDigits,
    indentX,
    metrics,
    closingLineNumber: prepared.closingLineNumber,
    editorLanguage: options.editorLanguage,
    vars,
  })

  // Footer metadata bar (no LyricDeck watermark)
  const footerY = cardY + cardH - footerH
  ctx.fillStyle = vars['--editor-panel-bg']
  ctx.fillRect(cardX, footerY, cardW, footerH)

  ctx.fillStyle = vars['--editor-border-subtle']
  ctx.fillRect(cardX, footerY, cardW, 1)

  const coverSize = isPortrait ? 72 : 56
  const coverX = cardX + bodyPadX
  const coverY = footerY + Math.round((footerH - coverSize) / 2)

  drawCoverThumbnail(
    ctx,
    coverImage,
    coverX,
    coverY,
    coverSize,
    rgb.r,
    rgb.g,
    rgb.b,
    vars['--editor-border'],
    isDarkTheme,
  )

  const metaX = coverX + coverSize + (isPortrait ? 22 : 18)
  const metaMaxW = Math.max(120, cardW - (metaX - cardX) - bodyPadX)
  const titleFontSize = isPortrait ? 26 : 22
  const artistFontSize = isPortrait ? 20 : 16

  ctx.textBaseline = 'middle'
  const centerY = footerY + footerH / 2
  const hasArtist = Boolean(options.artist?.trim())

  ctx.font = `700 ${titleFontSize}px ${SANS_FONT_STACK}`
  ctx.fillStyle = vars['--editor-text']
  ctx.fillText(
    truncateText(ctx, options.title || 'Pista sin título', metaMaxW),
    metaX,
    hasArtist ? centerY - (isPortrait ? 14 : 11) : centerY,
  )

  if (hasArtist) {
    ctx.font = `400 ${artistFontSize}px ${SANS_FONT_STACK}`
    ctx.fillStyle = vars['--editor-text-muted']
    ctx.fillText(
      truncateText(ctx, options.artist!.trim(), metaMaxW),
      metaX,
      centerY + (isPortrait ? 16 : 13),
    )
  }

  ctx.textBaseline = 'alphabetic'
  ctx.restore()

  drawCardFrame(ctx, cardX, cardY, cardW, cardH, cardRadius, isDarkTheme)
}

function renderSplitPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: PosterRenderOptions,
  prepared: PreparedPosterLyrics,
  coverImage: HTMLImageElement | null,
  rgb: { r: number; g: number; b: number },
) {
  const isPortrait = options.format === 'portrait'
  const vars = options.editorTheme.cssVars
  const isDarkTheme = options.editorTheme.tone === 'dark'

  const outerPadX = isPortrait ? 52 : 60
  const outerPadY = isPortrait ? 84 : 56
  const gap = isPortrait ? 24 : 26
  const totalContentW = width - outerPadX * 2
  const sidebarW = isPortrait
    ? Math.round(totalContentW * 0.365)
    : Math.round(totalContentW * 0.33)
  const codeCardW = totalContentW - sidebarW - gap
  const totalPairW = sidebarW + gap + codeCardW
  const sidebarX = Math.round((width - totalPairW) / 2)
  const codeCardX = sidebarX + sidebarW + gap
  const cardRadius = isPortrait ? 24 : 22

  const headerH = isPortrait ? 52 : 48
  const bodyPadX = isPortrait ? 28 : 32
  const bodyPadY = isPortrait ? 34 : 24
  const maxStageH = height - outerPadY * 2
  const maxBodyH = maxStageH - headerH - bodyPadY * 2

  const indentX = isPortrait ? 12 : 14
  const initialFontSize = isPortrait ? 25 : 23
  const minFontSize = isPortrait ? 13 : 12
  const hasContext = Boolean(prepared.prevLine || prepared.nextLine)
  const hasTranslation = prepared.selectedLines.some((line) =>
    Boolean(line.translation),
  )
  const maxFontSize = computePosterMaxFontSize(
    initialFontSize,
    minFontSize,
    prepared.selectedLines.length,
    prepared.selectedLines[0]?.text.length ?? 0,
    isPortrait,
    hasContext,
    hasTranslation,
  )
  const numColReserve =
    Math.max(30, prepared.lineNumDigits * Math.round(maxFontSize * 0.56)) + 30
  const textMaxW = codeCardW - bodyPadX * 2 - numColReserve - indentX - 6

  const metrics = fitPosterCodeLayout({
    selectedLines: prepared.selectedLines,
    prevLine: prepared.prevLine,
    nextLine: prepared.nextLine,
    commentPrefix: options.editorLanguage.commentPrefix,
    textMaxW,
    maxBodyH,
    initialFontSize,
    minFontSize,
    maxFontSize,
    isPortrait,
    measureText: (text, weight, size, italic) =>
      measureCanvasText(ctx, text, weight, size, italic),
  })

  // Measure sidebar metadata tightly below the flush square cover
  const metaPadX = isPortrait ? 24 : 26
  const metaPadTop = isPortrait ? 22 : 20
  const metaPadBottom = isPortrait ? 22 : 20
  const artistGap = 8
  const metaMaxW = sidebarW - metaPadX * 2
  const titleFontSize = isPortrait ? 26 : 25
  const titleLineH = Math.round(titleFontSize * 1.24)
  const artistFontSize = isPortrait ? 19 : 18
  const artistLineH = Math.round(artistFontSize * 1.28)
  const hasArtist = Boolean(options.artist?.trim())

  ctx.font = `700 ${titleFontSize}px ${SANS_FONT_STACK}`
  const titleRows = wrapText(ctx, options.title || 'Pista sin título', metaMaxW).slice(
    0,
    isPortrait ? 3 : 2,
  )
  const artistRows = hasArtist
    ? (() => {
        ctx.font = `400 ${artistFontSize}px ${SANS_FONT_STACK}`
        return wrapText(ctx, options.artist!.trim(), metaMaxW).slice(0, 2)
      })()
    : []

  const sidebarMetaH =
    metaPadTop +
    titleRows.length * titleLineH +
    (artistRows.length > 0 ? artistGap + artistRows.length * artistLineH : 0) +
    metaPadBottom

  const naturalSidebarH = sidebarW + sidebarMetaH
  const sidebarH = Math.min(maxStageH, naturalSidebarH)
  const codeCardH = Math.min(
    maxStageH,
    headerH + bodyPadY * 2 + metrics.totalContentH,
  )
  const sidebarY = Math.round((height - sidebarH) / 2)
  const codeCardY = Math.round((height - codeCardH) / 2)

  // Left sidebar panel (flush square cover on top + prominent title & artist)
  ctx.save()
  ctx.shadowColor = isDarkTheme
    ? 'rgba(0, 0, 0, 0.56)'
    : 'rgba(15, 23, 42, 0.16)'
  ctx.shadowBlur = isPortrait ? 72 : 56
  ctx.shadowOffsetY = isPortrait ? 28 : 22
  drawRoundedRect(ctx, sidebarX, sidebarY, sidebarW, sidebarH, cardRadius)
  ctx.fillStyle = vars['--editor-panel-bg']
  ctx.fill()
  ctx.restore()

  ctx.save()
  drawRoundedRect(ctx, sidebarX, sidebarY, sidebarW, sidebarH, cardRadius)
  ctx.clip()

  // Subtle ambient wash below cover matching the dominant album color
  const sidebarGlow = ctx.createRadialGradient(
    sidebarX + sidebarW * 0.5,
    sidebarY + sidebarW,
    0,
    sidebarX + sidebarW * 0.5,
    sidebarY + sidebarH * 0.85,
    sidebarW * 1.15,
  )
  sidebarGlow.addColorStop(
    0,
    `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${isDarkTheme ? 0.2 : 0.1})`,
  )
  sidebarGlow.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`)
  ctx.fillStyle = sidebarGlow
  ctx.fillRect(sidebarX, sidebarY, sidebarW, sidebarH)

  // Cover flush with top, left, and right edges of sidebar
  const coverH = Math.min(sidebarW, sidebarH - sidebarMetaH)
  drawCoverSurface(
    ctx,
    coverImage,
    sidebarX,
    sidebarY,
    sidebarW,
    Math.max(120, coverH),
    rgb.r,
    rgb.g,
    rgb.b,
    isDarkTheme,
  )

  // Hairline divider separating cover from metadata
  ctx.fillStyle = vars['--editor-border-subtle']
  ctx.fillRect(sidebarX, sidebarY + Math.max(120, coverH), sidebarW, 1)

  // Title & Artist below cover
  const metaStartY = sidebarY + Math.max(120, coverH) + metaPadTop
  const metaX = sidebarX + metaPadX

  ctx.textBaseline = 'top'
  ctx.font = `700 ${titleFontSize}px ${SANS_FONT_STACK}`
  ctx.fillStyle = vars['--editor-text']
  titleRows.forEach((row, idx) => {
    const isLastRow = idx === titleRows.length - 1
    ctx.fillText(
      isLastRow ? truncateText(ctx, row, metaMaxW) : row,
      metaX,
      metaStartY + idx * titleLineH,
    )
  })

  if (artistRows.length > 0) {
    const artistStartY = metaStartY + titleRows.length * titleLineH + artistGap
    ctx.font = `400 ${artistFontSize}px ${SANS_FONT_STACK}`
    ctx.fillStyle = vars['--editor-text-muted']
    artistRows.forEach((row, idx) => {
      const isLastRow = idx === artistRows.length - 1
      ctx.fillText(
        isLastRow ? truncateText(ctx, row, metaMaxW) : row,
        metaX,
        artistStartY + idx * artistLineH,
      )
    })
  }

  ctx.textBaseline = 'alphabetic'
  ctx.restore()

  drawCardFrame(ctx, sidebarX, sidebarY, sidebarW, sidebarH, cardRadius, isDarkTheme)

  // Right code editor window panel (exact fit to measured content)
  ctx.save()
  ctx.shadowColor = isDarkTheme
    ? 'rgba(0, 0, 0, 0.58)'
    : 'rgba(15, 23, 42, 0.18)'
  ctx.shadowBlur = isPortrait ? 80 : 60
  ctx.shadowOffsetY = isPortrait ? 30 : 22
  drawRoundedRect(ctx, codeCardX, codeCardY, codeCardW, codeCardH, cardRadius)
  ctx.fillStyle = vars['--editor-bg']
  ctx.fill()
  ctx.restore()

  ctx.save()
  drawRoundedRect(ctx, codeCardX, codeCardY, codeCardW, codeCardH, cardRadius)
  ctx.clip()

  drawEditorHeader(
    ctx,
    codeCardX,
    codeCardY,
    codeCardW,
    headerH,
    isPortrait,
    options.title,
    options.editorLanguage,
    vars,
  )

  drawCodeBody(ctx, {
    cardX: codeCardX,
    cardW: codeCardW,
    bodyTop: codeCardY + headerH,
    bodyHeight: codeCardH - headerH,
    bodyPadX,
    bodyPadY,
    lineNumDigits: prepared.lineNumDigits,
    indentX,
    metrics,
    closingLineNumber: prepared.closingLineNumber,
    editorLanguage: options.editorLanguage,
    vars,
  })

  ctx.restore()

  drawCardFrame(ctx, codeCardX, codeCardY, codeCardW, codeCardH, cardRadius, isDarkTheme)
}

export function renderPosterToCanvas(
  canvas: HTMLCanvasElement,
  options: PosterRenderOptions,
  coverImage: HTMLImageElement | null,
) {
  const { width, height } = POSTER_DIMENSIONS[options.format]
  const isDarkTheme = options.editorTheme.tone === 'dark'
  const rgb = parseRgbTriplet(options.ambientRgb, DEFAULT_DARK_AMBIENT_RGB)
  const layout: PosterLayout = options.layout ?? 'classic'

  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  drawBackdrop(ctx, width, height, rgb.r, rgb.g, rgb.b, isDarkTheme)

  const prepared = preparePosterLyrics(options)

  if (layout === 'split') {
    renderSplitPoster(ctx, width, height, options, prepared, coverImage, rgb)
  } else {
    renderClassicPoster(ctx, width, height, options, prepared, coverImage, rgb)
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)
      } else {
        reject(new Error('No se pudo generar la imagen PNG.'))
      }
    }, 'image/png')
  })
}

export async function exportPosterPng(
  options: PosterRenderOptions,
): Promise<PosterExportResult> {
  const slug = toSlugFilename(options.title, '').replace(/\.$/, '') || 'lyric'
  const filename = `${slug}-poster-${options.format === 'portrait' ? '4x5' : '16x9'}.png`

  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready.catch(() => {})
    }

    const coverImage = await loadCoverImageSafe(options.coverUrl)
    const usedCoverFallback = Boolean(options.coverUrl && !coverImage)

    const canvas = document.createElement('canvas')
    renderPosterToCanvas(canvas, options, coverImage)

    let blob: Blob
    try {
      blob = await canvasToPngBlob(canvas)
    } catch {
      // Fallback: re-render without external image in case canvas became tainted
      renderPosterToCanvas(canvas, options, null)
      blob = await canvasToPngBlob(canvas)
    }

    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()

    window.setTimeout(() => {
      URL.revokeObjectURL(url)
    }, 1000)

    return { ok: true, filename, usedCoverFallback }
  } catch (err) {
    return {
      ok: false,
      filename,
      usedCoverFallback: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo exportar el poster PNG.',
    }
  }
}
