import { createNoise2D, createNoise3D } from 'simplex-noise'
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
export type PosterBackgroundId =
  | 'ambient'
  | 'aurora'
  | 'grid'
  | 'bokeh'
  | 'noir'

export interface PosterBackgroundPreset {
  id: PosterBackgroundId
  name: string
  description: string
}

export const POSTER_LAYOUT_STORAGE_KEY = 'lyricdeck-poster-layout'
export const POSTER_BG_STORAGE_KEY = 'lyricdeck-poster-bg'
export const DEFAULT_POSTER_BACKGROUND_ID: PosterBackgroundId = 'ambient'
export const MIN_POSTER_LINE_COUNT = 1
export const MAX_POSTER_LINE_COUNT = 5

export const POSTER_BACKGROUNDS: readonly PosterBackgroundPreset[] = [
  {
    id: 'ambient',
    name: 'Ambient',
    description: 'Mesh gradient orgánico con grano sutil',
  },
  {
    id: 'aurora',
    name: 'Aurora',
    description: 'Cortinas fluidas de luz luminosa',
  },
  {
    id: 'grid',
    name: 'Grid',
    description: 'Retícula arquitectónica con brillo central',
  },
  {
    id: 'bokeh',
    name: 'Bokeh',
    description: 'Orbes con profundidad y anillos de luz',
  },
  {
    id: 'noir',
    name: 'Noir',
    description: 'Grano fino de cine y luz cenital',
  },
] as const

const POSTER_BACKGROUND_MAP = new Map<PosterBackgroundId, PosterBackgroundPreset>(
  POSTER_BACKGROUNDS.map((preset) => [preset.id, preset]),
)

export function isPosterBackgroundId(value: unknown): value is PosterBackgroundId {
  return (
    typeof value === 'string' &&
    POSTER_BACKGROUND_MAP.has(value as PosterBackgroundId)
  )
}

export function getPosterBackground(
  id: string | null | undefined,
): PosterBackgroundPreset {
  if (isPosterBackgroundId(id)) {
    const match = POSTER_BACKGROUND_MAP.get(id)
    if (match) return match
  }
  return POSTER_BACKGROUND_MAP.get(DEFAULT_POSTER_BACKGROUND_ID)!
}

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
  background?: PosterBackgroundId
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
  /** Optional animation timestamp in seconds (0 = static poster frame). */
  timeSec?: number
  /** Optional loop length in seconds for seamless cyclic animations. */
  loopDurationSec?: number
}

export interface PosterExportResult {
  ok: boolean
  filename: string
  usedCoverFallback: boolean
  cancelled?: boolean
  error?: string
}

export interface PosterVideoExportOptions extends PosterRenderOptions {
  durationSec?: number
  fps?: number
  signal?: AbortSignal
  onProgress?: (progress: number, elapsedSec: number, durationSec: number) => void
}

export const POSTER_CLIP_DURATION_SEC = 6
export const POSTER_CLIP_FPS = 30
const WEBM_MIME_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
] as const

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
export const YOUTUBE_FONT_STACK = '"Roboto", "Inter", Arial, sans-serif'
const TITLE_LETTER_SPACING = '-0.015em'

function setCanvasLetterSpacing(
  ctx: CanvasRenderingContext2D,
  value: string,
) {
  if ('letterSpacing' in ctx) {
    ;(
      ctx as CanvasRenderingContext2D & { letterSpacing: string }
    ).letterSpacing = value
  }
}

export async function ensurePosterFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    if (typeof document.fonts.load === 'function') {
      await Promise.allSettled([
        document.fonts.load('700 26px "Roboto"'),
        document.fonts.load('400 20px "Roboto"'),
        document.fonts.load('600 24px "JetBrains Mono"'),
        document.fonts.load('400 18px "JetBrains Mono"'),
      ])
    }
    if (document.fonts.ready) {
      await document.fonts.ready
    }
  } catch {
    // Ignore font loading errors and proceed with fallback stack
  }
}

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

export function loadPosterBackground(): PosterBackgroundId {
  if (typeof window === 'undefined') return DEFAULT_POSTER_BACKGROUND_ID
  try {
    const saved = window.localStorage.getItem(POSTER_BG_STORAGE_KEY)
    return isPosterBackgroundId(saved) ? saved : DEFAULT_POSTER_BACKGROUND_ID
  } catch {
    return DEFAULT_POSTER_BACKGROUND_ID
  }
}

export function savePosterBackground(bg: PosterBackgroundId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(POSTER_BG_STORAGE_KEY, bg)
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

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const posterNoise2D = createNoise2D(createSeededRng(0x1f3a9d))
const posterNoise3D = createNoise3D(createSeededRng(0x7c41b2))

interface FilmGrainCache {
  darkCanvas: HTMLCanvasElement
  lightCanvas: HTMLCanvasElement
}

let filmGrainCache: FilmGrainCache | null = null
let meshScratchCanvas: HTMLCanvasElement | null = null

function getLoopAngle(timeSec: number, loopDurationSec?: number): number {
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0
  if (loopDurationSec && Number.isFinite(loopDurationSec) && loopDurationSec > 0) {
    return (safeTime / loopDurationSec) * Math.PI * 2
  }
  return (safeTime / POSTER_CLIP_DURATION_SEC) * Math.PI * 2
}

function createGrainTile(isDarkTheme: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null
  }
  const size = 128
  const tile = document.createElement('canvas')
  tile.width = size
  tile.height = size
  const tCtx = tile.getContext('2d')
  if (!tCtx || typeof tCtx.createImageData !== 'function') return null

  const imageData = tCtx.createImageData(size, size)
  const data = imageData.data
  const rng = createSeededRng(isDarkTheme ? 0x202501 : 0x202502)

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4
      const n = posterNoise2D(x * 0.65, y * 0.65)
      const jitter = (rng() - 0.5) * 0.9
      const intensity = Math.max(-1, Math.min(1, n * 0.55 + jitter))
      if (isDarkTheme) {
        const lum = intensity > 0 ? 255 : 0
        data[idx] = lum
        data[idx + 1] = lum
        data[idx + 2] = lum
        data[idx + 3] = Math.round(Math.abs(intensity) * 28)
      } else {
        const lum = intensity > 0 ? 15 : 255
        data[idx] = lum
        data[idx + 1] = intensity > 0 ? 23 : 255
        data[idx + 2] = intensity > 0 ? 42 : 255
        data[idx + 3] = Math.round(Math.abs(intensity) * 18)
      }
    }
  }
  tCtx.putImageData(imageData, 0, 0)
  return tile
}

function getFilmGrainTile(isDarkTheme: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null
  }
  if (!filmGrainCache) {
    const darkCanvas = createGrainTile(true)
    const lightCanvas = createGrainTile(false)
    if (!darkCanvas || !lightCanvas) return null
    filmGrainCache = { darkCanvas, lightCanvas }
  }
  return isDarkTheme ? filmGrainCache.darkCanvas : filmGrainCache.lightCanvas
}

function applyFilmGrainOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isDarkTheme: boolean,
  alpha: number,
  timeSec: number,
) {
  if (typeof ctx.createPattern !== 'function') return
  const tile = getFilmGrainTile(isDarkTheme)
  if (!tile) return
  try {
    const pattern = ctx.createPattern(tile, 'repeat')
    if (!pattern) return
    const frameStep = timeSec > 0 ? Math.floor(timeSec * 12) : 0
    const offsetX = (frameStep * 37) % 128
    const offsetY = (frameStep * 53) % 128
    ctx.save()
    ctx.globalAlpha = alpha
    if (typeof ctx.translate === 'function') {
      ctx.translate(-offsetX, -offsetY)
    }
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, width + 128, height + 128)
    ctx.restore()
  } catch {
    // Ignore pattern creation failures
  }
}

function getHarmonicPalette(r: number, g: number, b: number) {
  const secR = clampByte(b * 0.62 + 42)
  const secG = clampByte(r * 0.54 + 84)
  const secB = clampByte(g * 0.72 + 108)

  const triR = clampByte(g * 0.48 + 118)
  const triG = clampByte(b * 0.36 + 38)
  const triB = clampByte(r * 0.62 + 114)

  const warmR = clampByte(r * 0.78 + 58)
  const warmG = clampByte(g * 0.7 + 40)
  const warmB = clampByte(b * 0.6 + 64)

  return {
    primary: [r, g, b] as const,
    secondary: [secR, secG, secB] as const,
    tertiary: [triR, triG, triB] as const,
    warm: [warmR, warmG, warmB] as const,
  }
}

function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t))
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ]
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function drawAmbientBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  isDarkTheme: boolean,
  timeSec = 0,
  loopDurationSec = POSTER_CLIP_DURATION_SEC,
) {
  const palette = getHarmonicPalette(r, g, b)
  const angle = getLoopAngle(timeSec, loopDurationSec)
  const nxTime = Math.cos(angle) * 0.42
  const nyTime = Math.sin(angle) * 0.42

  const bgBase = ctx.createLinearGradient(0, 0, width, height)
  if (isDarkTheme) {
    bgBase.addColorStop(
      0,
      `rgb(${clampByte(r * 0.2 + 7)}, ${clampByte(g * 0.2 + 8)}, ${clampByte(b * 0.24 + 13)})`,
    )
    bgBase.addColorStop(0.52, '#0a0b11')
    bgBase.addColorStop(
      1,
      `rgb(${clampByte(palette.secondary[0] * 0.16 + 8)}, ${clampByte(palette.secondary[1] * 0.16 + 9)}, ${clampByte(palette.secondary[2] * 0.2 + 14)})`,
    )
  } else {
    bgBase.addColorStop(
      0,
      `rgb(${clampByte(238 + r * 0.06)}, ${clampByte(241 + g * 0.06)}, ${clampByte(248 + b * 0.03)})`,
    )
    bgBase.addColorStop(0.55, '#eef1f6')
    bgBase.addColorStop(
      1,
      `rgb(${clampByte(226 + palette.secondary[0] * 0.08)}, ${clampByte(229 + palette.secondary[1] * 0.08)}, ${clampByte(238 + palette.secondary[2] * 0.08)})`,
    )
  }
  ctx.fillStyle = bgBase
  ctx.fillRect(0, 0, width, height)

  // Real simplex-noise multi-layer mesh gradient rendered at low-res & smoothly upscaled
  if (
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof ctx.drawImage === 'function'
  ) {
    const isPortrait = height >= width
    const mw = isPortrait ? 64 : 84
    const mh = isPortrait ? 80 : 48
    if (!meshScratchCanvas) {
      meshScratchCanvas = document.createElement('canvas')
    }
    if (meshScratchCanvas.width !== mw || meshScratchCanvas.height !== mh) {
      meshScratchCanvas.width = mw
      meshScratchCanvas.height = mh
    }
    const mCtx = meshScratchCanvas.getContext('2d')
    if (mCtx && typeof mCtx.createImageData === 'function') {
      const img = mCtx.createImageData(mw, mh)
      const data = img.data
      const baseColor: readonly [number, number, number] = isDarkTheme
        ? [10, 11, 17]
        : [236, 240, 246]
      const deepAccent: readonly [number, number, number] = isDarkTheme
        ? [r * 0.56, g * 0.56, b * 0.66]
        : [215 + r * 0.14, 218 + g * 0.14, 228 + b * 0.14]
      const cA: readonly [number, number, number] = isDarkTheme
        ? palette.primary
        : mixRgb([250, 252, 255], palette.primary, 0.36)
      const cB: readonly [number, number, number] = isDarkTheme
        ? palette.secondary
        : mixRgb([246, 248, 253], palette.secondary, 0.28)
      const cC: readonly [number, number, number] = isDarkTheme
        ? palette.tertiary
        : mixRgb([248, 246, 252], palette.tertiary, 0.22)

      for (let py = 0; py < mh; py += 1) {
        const v = py / (mh - 1)
        for (let px = 0; px < mw; px += 1) {
          const u = px / (mw - 1)
          const warpX = posterNoise3D(u * 1.4 + nxTime, v * 1.4 + nyTime, 0.35) * 0.28
          const warpY = posterNoise3D(u * 1.4 - nyTime, v * 1.4 + nxTime, 1.95) * 0.28
          const n1 = posterNoise3D((u + warpX) * 1.8, (v + warpY) * 1.8, nxTime * 0.8 + 3.1)
          const n2 = posterNoise3D((u - warpY) * 2.1 + 4.2, (v + warpX) * 2.1 + 1.7, nyTime * 0.8 + 5.7)
          const n3 = posterNoise3D(u * 1.3 + nxTime * 0.7, v * 1.3 - nyTime * 0.7, 8.2)

          const w1 = smoothstep(-0.35, 0.65, n1) * (1 - u * 0.22)
          const w2 = smoothstep(-0.3, 0.7, n2) * (0.45 + v * 0.55)
          const w3 = smoothstep(-0.25, 0.8, n3) * (0.25 + u * 0.7)

          let col = mixRgb(baseColor, deepAccent, 0.28 + 0.22 * (1 - v))
          col = mixRgb(col, cA, w1 * (isDarkTheme ? 0.42 : 0.48))
          col = mixRgb(col, cB, w2 * (isDarkTheme ? 0.34 : 0.42))
          col = mixRgb(col, cC, w3 * (isDarkTheme ? 0.26 : 0.34))

          // Subtle editorial corner darkening/grounding
          const dx = u - 0.5
          const dy = v - 0.46
          const radial = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 1.45)
          const shade = isDarkTheme ? 1 - radial * 0.42 : 1 - radial * 0.06

          const idx = (py * mw + px) * 4
          data[idx] = clampByte(col[0] * shade)
          data[idx + 1] = clampByte(col[1] * shade)
          data[idx + 2] = clampByte(col[2] * shade)
          data[idx + 3] = 255
        }
      }
      mCtx.putImageData(img, 0, 0)
      ctx.save()
      if ('imageSmoothingEnabled' in ctx) {
        ctx.imageSmoothingEnabled = true
      }
      if ('imageSmoothingQuality' in ctx) {
        ctx.imageSmoothingQuality = 'high'
      }
      ctx.drawImage(meshScratchCanvas, 0, 0, width, height)
      ctx.restore()
    }
  }

  // Luminous soft accent blooms anchored by simplex noise
  const ax = 0.2 + posterNoise2D(nxTime * 1.4, 1.2) * 0.08
  const ay = 0.18 + posterNoise2D(nyTime * 1.4, 2.7) * 0.07
  const glowA = ctx.createRadialGradient(
    width * ax,
    height * ay,
    0,
    width * ax,
    height * ay,
    Math.max(width, height) * 0.58,
  )
  glowA.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${isDarkTheme ? 0.24 : 0.16})`)
  glowA.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
  ctx.fillStyle = glowA
  ctx.fillRect(0, 0, width, height)

  const bx = 0.82 + posterNoise2D(nyTime * 1.2 + 4.1, 0.8) * 0.08
  const by = 0.84 + posterNoise2D(nxTime * 1.2 + 3.4, 5.1) * 0.07
  const glowB = ctx.createRadialGradient(
    width * bx,
    height * by,
    0,
    width * bx,
    height * by,
    Math.max(width, height) * 0.54,
  )
  glowB.addColorStop(
    0,
    `rgba(${palette.secondary[0]}, ${palette.secondary[1]}, ${palette.secondary[2]}, ${isDarkTheme ? 0.2 : 0.14})`,
  )
  glowB.addColorStop(
    1,
    `rgba(${palette.secondary[0]}, ${palette.secondary[1]}, ${palette.secondary[2]}, 0)`,
  )
  ctx.fillStyle = glowB
  ctx.fillRect(0, 0, width, height)

  applyFilmGrainOverlay(ctx, width, height, isDarkTheme, isDarkTheme ? 0.42 : 0.28, timeSec)
}

function drawAuroraBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  isDarkTheme: boolean,
  timeSec = 0,
  loopDurationSec = POSTER_CLIP_DURATION_SEC,
) {
  const palette = getHarmonicPalette(r, g, b)
  const angle = getLoopAngle(timeSec, loopDurationSec)
  const phaseX = Math.cos(angle) * 0.55
  const phaseY = Math.sin(angle) * 0.55

  const base = ctx.createLinearGradient(0, 0, width * 0.35, height)
  if (isDarkTheme) {
    base.addColorStop(0, '#04060d')
    base.addColorStop(0.45, '#070b16')
    base.addColorStop(1, '#060510')
  } else {
    base.addColorStop(0, '#f4f6fc')
    base.addColorStop(0.5, '#eaedf6')
    base.addColorStop(1, '#f1ecf8')
  }
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  // Deep atmospheric glow washes behind ribbons
  const washes = [
    { x: 0.18, y: 0.22, rad: 0.56, col: palette.primary, a: isDarkTheme ? 0.32 : 0.2 },
    { x: 0.84, y: 0.28, rad: 0.52, col: palette.secondary, a: isDarkTheme ? 0.28 : 0.18 },
    { x: 0.52, y: 0.82, rad: 0.6, col: palette.tertiary, a: isDarkTheme ? 0.24 : 0.16 },
  ]
  for (const w of washes) {
    const grad = ctx.createRadialGradient(
      width * w.x,
      height * w.y,
      0,
      width * w.x,
      height * w.y,
      Math.max(width, height) * w.rad,
    )
    grad.addColorStop(0, `rgba(${w.col[0]}, ${w.col[1]}, ${w.col[2]}, ${w.a})`)
    grad.addColorStop(1, `rgba(${w.col[0]}, ${w.col[1]}, ${w.col[2]}, 0)`)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
  }

  // Organic simplex-noise flowing aurora curtains
  const curtains: Array<{
    baseY: number
    amp: number
    thickness: number
    freq: number
    seed: number
    color: readonly [number, number, number]
    alpha: number
    tilt: number
  }> = [
    {
      baseY: 0.22,
      amp: 0.11,
      thickness: 0.34,
      freq: 2.1,
      seed: 1.3,
      color: palette.secondary,
      alpha: isDarkTheme ? 0.38 : 0.24,
      tilt: -0.1,
    },
    {
      baseY: 0.38,
      amp: 0.13,
      thickness: 0.38,
      freq: 1.8,
      seed: 4.7,
      color: palette.primary,
      alpha: isDarkTheme ? 0.44 : 0.26,
      tilt: 0.08,
    },
    {
      baseY: 0.58,
      amp: 0.12,
      thickness: 0.32,
      freq: 2.35,
      seed: 8.2,
      color: palette.tertiary,
      alpha: isDarkTheme ? 0.36 : 0.22,
      tilt: -0.06,
    },
    {
      baseY: 0.72,
      amp: 0.09,
      thickness: 0.26,
      freq: 2.6,
      seed: 11.9,
      color: palette.secondary,
      alpha: isDarkTheme ? 0.28 : 0.18,
      tilt: 0.12,
    },
    {
      baseY: 0.16,
      amp: 0.08,
      thickness: 0.22,
      freq: 2.8,
      seed: 15.4,
      color: [
        clampByte(palette.primary[0] * 0.6 + 102),
        clampByte(palette.primary[1] * 0.6 + 102),
        clampByte(palette.primary[2] * 0.6 + 102),
      ],
      alpha: isDarkTheme ? 0.24 : 0.14,
      tilt: 0.05,
    },
  ]

  const steps = 36
  ctx.save()
  if ('globalCompositeOperation' in ctx) {
    ctx.globalCompositeOperation = isDarkTheme ? 'screen' : 'source-over'
  }

  for (const curtain of curtains) {
    const topPts: Array<{ x: number; y: number }> = []
    const botPts: Array<{ x: number; y: number }> = []

    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps
      const x = u * width
      const nMain = posterNoise3D(u * curtain.freq + phaseX, curtain.seed, phaseY)
      const nDetail =
        posterNoise3D(u * curtain.freq * 2.1 - phaseY, curtain.seed + 3.4, phaseX) * 0.38
      const ribbonY =
        height * (curtain.baseY + (u - 0.5) * curtain.tilt + (nMain + nDetail) * curtain.amp)
      const widthWave =
        0.74 +
        0.46 * (posterNoise2D(u * 2.6 + phaseX * 0.6, curtain.seed + 9.2) * 0.5 + 0.5)
      const halfThick = height * curtain.thickness * 0.5 * widthWave
      topPts.push({ x, y: ribbonY - halfThick })
      botPts.push({ x, y: ribbonY + halfThick * 0.72 })
    }

    ctx.beginPath()
    ctx.moveTo(topPts[0]!.x, topPts[0]!.y)
    for (let i = 1; i < topPts.length; i += 1) {
      ctx.lineTo(topPts[i]!.x, topPts[i]!.y)
    }
    for (let i = botPts.length - 1; i >= 0; i -= 1) {
      ctx.lineTo(botPts[i]!.x, botPts[i]!.y)
    }
    ctx.closePath()

    const grad = ctx.createLinearGradient(0, height * (curtain.baseY - curtain.thickness * 0.55), 0, height * (curtain.baseY + curtain.thickness * 0.6))
    const [cr, cg, cb] = curtain.color
    grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0)`)
    grad.addColorStop(0.28, `rgba(${cr}, ${cg}, ${cb}, ${curtain.alpha})`)
    grad.addColorStop(0.55, `rgba(${clampByte(cr * 0.78 + 56)}, ${clampByte(cg * 0.78 + 56)}, ${clampByte(cb * 0.78 + 56)}, ${curtain.alpha * 0.78})`)
    grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`)
    ctx.fillStyle = grad
    ctx.fill()

    // Crisp luminous ridge along the upper crest of each curtain
    ctx.beginPath()
    ctx.moveTo(topPts[0]!.x, topPts[0]!.y + height * 0.045)
    for (let i = 1; i < topPts.length; i += 1) {
      ctx.lineTo(topPts[i]!.x, topPts[i]!.y + height * 0.045)
    }
    ctx.strokeStyle = `rgba(${clampByte(cr * 0.55 + 115)}, ${clampByte(cg * 0.55 + 115)}, ${clampByte(cb * 0.55 + 115)}, ${curtain.alpha * 0.42})`
    ctx.lineWidth = Math.max(1.5, height * 0.004)
    ctx.stroke()
  }

  ctx.restore()

  // Delicate high-altitude atmospheric stars on dark aurora
  if (isDarkTheme) {
    const rng = createSeededRng(0x8831aa)
    ctx.save()
    for (let i = 0; i < 42; i += 1) {
      const sx = rng() * width
      const sy = rng() * height * 0.7
      const sr = 0.6 + rng() * 1.4
      const twinkle = 0.45 + 0.55 * (posterNoise2D(i * 1.7 + phaseX * 1.6, phaseY * 1.6) * 0.5 + 0.5)
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.08 + rng() * 0.24) * twinkle})`
      ctx.beginPath()
      ctx.arc(sx, sy, sr, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  applyFilmGrainOverlay(ctx, width, height, isDarkTheme, isDarkTheme ? 0.34 : 0.22, timeSec)
}

function drawGridBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  timeSec = 0,
  loopDurationSec = POSTER_CLIP_DURATION_SEC,
) {
  const angle = getLoopAngle(timeSec, loopDurationSec)
  const loopProgress =
    loopDurationSec > 0
      ? ((timeSec % loopDurationSec) + loopDurationSec) % loopDurationSec / loopDurationSec
      : 0
  const breath = 0.5 + 0.5 * posterNoise2D(Math.cos(angle) * 0.6, Math.sin(angle) * 0.6)

  // Deep architectural obsidian base
  const base = ctx.createLinearGradient(0, 0, 0, height)
  base.addColorStop(0, '#070a11')
  base.addColorStop(0.5, '#0b1019')
  base.addColorStop(1, '#06080d')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  const horizonY = height * 0.48
  const vanishX = width * 0.5

  // Central editorial radial spotlight breathing softly
  const spot = ctx.createRadialGradient(
    vanishX,
    horizonY,
    0,
    vanishX,
    horizonY,
    Math.max(width, height) * 0.58,
  )
  spot.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.26 + breath * 0.08})`)
  spot.addColorStop(0.38, `rgba(${r}, ${g}, ${b}, 0.1)`)
  spot.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
  ctx.fillStyle = spot
  ctx.fillRect(0, 0, width, height)

  // Delicate upper orthographic blueprint grid
  const cell = width >= 1150 ? 44 : 48
  ctx.save()
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.075)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = cell; x < width; x += cell) {
    ctx.moveTo(x + 0.5, 0)
    ctx.lineTo(x + 0.5, horizonY)
  }
  for (let y = cell; y < horizonY; y += cell) {
    ctx.moveTo(0, y + 0.5)
    ctx.lineTo(width, y + 0.5)
  }
  ctx.stroke()

  // Subtle glowing intersection nodes in upper architectural grid
  for (let x = cell * 2; x < width; x += cell * 2) {
    for (let y = cell * 2; y < horizonY; y += cell * 2) {
      const pulse =
        posterNoise3D(x * 0.008, y * 0.008, Math.cos(angle) * 0.65) * 0.5 + 0.5
      if (pulse > 0.35) {
        const distFade = 1 - Math.min(1, Math.hypot(x - vanishX, y - horizonY) / (Math.max(width, height) * 0.62))
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.max(0, (0.14 + pulse * 0.3) * distFade)})`
        ctx.fillRect(x - 1, y - 1, 2.5, 2.5)
      }
    }
  }
  ctx.restore()

  // Perspective ground plane grid converging to center horizon
  ctx.save()
  const floorH = height - horizonY
  const radialCols = 16
  ctx.lineWidth = 1
  for (let i = -radialCols; i <= radialCols; i += 1) {
    const t = i / radialCols
    const bottomX = vanishX + t * width * 1.48
    const centerStrength = 1 - Math.min(1, Math.abs(t) * 0.72)
    ctx.strokeStyle =
      i % 2 === 0
        ? `rgba(${r}, ${g}, ${b}, ${0.08 + centerStrength * 0.2})`
        : `rgba(148, 163, 184, ${0.04 + centerStrength * 0.09})`
    ctx.beginPath()
    ctx.moveTo(vanishX + t * width * 0.06, horizonY)
    ctx.lineTo(bottomX, height)
    ctx.stroke()
  }

  const rowCount = 14
  for (let j = 0; j < rowCount; j += 1) {
    const raw = (j + loopProgress) / rowCount
    const depth = Math.pow(raw, 2.15)
    const y = horizonY + depth * floorH
    const alpha = 0.06 + depth * 0.24
    ctx.strokeStyle =
      j % 2 === 0
        ? `rgba(${r}, ${g}, ${b}, ${alpha})`
        : `rgba(148, 163, 184, ${alpha * 0.58})`
    ctx.beginPath()
    ctx.moveTo(0, y + 0.5)
    ctx.lineTo(width, y + 0.5)
    ctx.stroke()
  }

  // Glowing horizon laser rule
  const horizonGrad = ctx.createLinearGradient(0, horizonY, width, horizonY)
  horizonGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`)
  horizonGrad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${0.42 + breath * 0.18})`)
  horizonGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
  ctx.fillStyle = horizonGrad
  ctx.fillRect(0, horizonY - 1, width, 2)
  ctx.restore()

  // Deep radial vignette focusing eye onto the card
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.49,
    Math.min(width, height) * 0.22,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78,
  )
  vignette.addColorStop(0, 'rgba(5, 7, 12, 0)')
  vignette.addColorStop(0.68, 'rgba(4, 6, 10, 0.34)')
  vignette.addColorStop(1, 'rgba(3, 4, 8, 0.82)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, width, height)

  applyFilmGrainOverlay(ctx, width, height, true, 0.24, timeSec)
}

function drawBokehBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  isDarkTheme: boolean,
  timeSec = 0,
  loopDurationSec = POSTER_CLIP_DURATION_SEC,
) {
  const palette = getHarmonicPalette(r, g, b)
  const angle = getLoopAngle(timeSec, loopDurationSec)
  const phaseX = Math.cos(angle) * 0.55
  const phaseY = Math.sin(angle) * 0.55

  const base = ctx.createLinearGradient(0, 0, width, height)
  if (isDarkTheme) {
    base.addColorStop(
      0,
      `rgb(${clampByte(r * 0.18 + 6)}, ${clampByte(g * 0.16 + 7)}, ${clampByte(b * 0.22 + 12)})`,
    )
    base.addColorStop(0.5, '#080910')
    base.addColorStop(
      1,
      `rgb(${clampByte(palette.secondary[0] * 0.14 + 6)}, ${clampByte(palette.secondary[1] * 0.14 + 7)}, ${clampByte(palette.secondary[2] * 0.18 + 12)})`,
    )
  } else {
    base.addColorStop(0, '#f4f6fb')
    base.addColorStop(
      1,
      `rgb(${clampByte(226 + r * 0.08)}, ${clampByte(229 + g * 0.08)}, ${clampByte(238 + b * 0.08)})`,
    )
  }
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  // Deterministic depth-layered optical bokeh orbs: depth 0 (far diffused) → 1 (mid) → 2 (near crisp rings)
  const orbs: Array<{
    x: number
    y: number
    radius: number
    alpha: number
    color: readonly [number, number, number]
    depth: 0 | 1 | 2
    rim?: boolean
  }> = [
    // Far diffused background plane
    { x: 0.14, y: 0.2, radius: 0.34, alpha: 0.24, color: palette.primary, depth: 0 },
    { x: 0.86, y: 0.22, radius: 0.3, alpha: 0.22, color: palette.secondary, depth: 0 },
    { x: 0.78, y: 0.82, radius: 0.32, alpha: 0.24, color: palette.tertiary, depth: 0 },
    { x: 0.18, y: 0.84, radius: 0.28, alpha: 0.22, color: palette.warm, depth: 0 },
    // Mid luminous discs
    { x: 0.1, y: 0.14, radius: 0.16, alpha: 0.32, color: palette.primary, depth: 1, rim: true },
    { x: 0.9, y: 0.16, radius: 0.135, alpha: 0.28, color: palette.secondary, depth: 1, rim: true },
    { x: 0.22, y: 0.84, radius: 0.18, alpha: 0.28, color: palette.warm, depth: 1 },
    { x: 0.84, y: 0.78, radius: 0.17, alpha: 0.3, color: palette.primary, depth: 1, rim: true },
    { x: 0.05, y: 0.56, radius: 0.11, alpha: 0.24, color: palette.secondary, depth: 1, rim: true },
    { x: 0.94, y: 0.48, radius: 0.105, alpha: 0.26, color: palette.warm, depth: 1, rim: true },
    { x: 0.48, y: 0.06, radius: 0.1, alpha: 0.22, color: palette.primary, depth: 1 },
    { x: 0.62, y: 0.94, radius: 0.115, alpha: 0.24, color: palette.secondary, depth: 1 },
    // Near crisp rings with specular highlight
    { x: 0.34, y: 0.26, radius: 0.065, alpha: 0.3, color: [255, 255, 255], depth: 2, rim: true },
    { x: 0.72, y: 0.32, radius: 0.055, alpha: 0.26, color: palette.warm, depth: 2, rim: true },
    { x: 0.16, y: 0.42, radius: 0.048, alpha: 0.28, color: [255, 255, 255], depth: 2, rim: true },
    { x: 0.79, y: 0.62, radius: 0.062, alpha: 0.26, color: palette.secondary, depth: 2, rim: true },
    { x: 0.44, y: 0.88, radius: 0.052, alpha: 0.24, color: [255, 255, 255], depth: 2, rim: true },
    { x: 0.64, y: 0.13, radius: 0.042, alpha: 0.24, color: palette.primary, depth: 2, rim: true },
    { x: 0.28, y: 0.68, radius: 0.036, alpha: 0.24, color: palette.tertiary, depth: 2, rim: true },
    { x: 0.88, y: 0.36, radius: 0.034, alpha: 0.22, color: [255, 255, 255], depth: 2, rim: true },
  ]

  const scale = Math.min(width, height)
  ctx.save()
  if ('globalCompositeOperation' in ctx && isDarkTheme) {
    ctx.globalCompositeOperation = 'screen'
  }

  orbs.forEach((orb, idx) => {
    const driftScale = orb.depth === 0 ? 0.022 : orb.depth === 1 ? 0.036 : 0.048
    const dx = posterNoise3D(idx * 1.9 + phaseX, 0.7, phaseY) * driftScale
    const dy = posterNoise3D(0.9, idx * 2.1 + phaseY, phaseX) * driftScale
    const pulse = 1 + posterNoise2D(idx * 1.3 + phaseX, phaseY) * 0.12

    const cx = width * (orb.x + dx)
    const cy = height * (orb.y + dy)
    const rad = scale * orb.radius * pulse
    const alpha = (isDarkTheme ? orb.alpha : orb.alpha * 0.68) * (0.88 + 0.12 * pulse)
    const [or, og, ob] = orb.color

    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad)
    if (orb.depth === 0) {
      grad.addColorStop(0, `rgba(${or}, ${og}, ${ob}, ${alpha * 0.75})`)
      grad.addColorStop(0.55, `rgba(${or}, ${og}, ${ob}, ${alpha * 0.28})`)
      grad.addColorStop(1, `rgba(${or}, ${og}, ${ob}, 0)`)
    } else if (orb.depth === 1) {
      grad.addColorStop(0, `rgba(${or}, ${og}, ${ob}, ${alpha * 0.52})`)
      grad.addColorStop(0.7, `rgba(${or}, ${og}, ${ob}, ${alpha * 0.42})`)
      grad.addColorStop(0.9, `rgba(${or}, ${og}, ${ob}, ${alpha * 0.2})`)
      grad.addColorStop(1, `rgba(${or}, ${og}, ${ob}, 0)`)
    } else {
      grad.addColorStop(0, `rgba(${or}, ${og}, ${ob}, ${alpha * 0.2})`)
      grad.addColorStop(0.76, `rgba(${or}, ${og}, ${ob}, ${alpha * 0.34})`)
      grad.addColorStop(0.92, `rgba(${or}, ${og}, ${ob}, ${alpha * 0.5})`)
      grad.addColorStop(1, `rgba(${or}, ${og}, ${ob}, 0)`)
    }
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(cx, cy, rad, 0, Math.PI * 2)
    ctx.fill()

    if (orb.rim) {
      ctx.strokeStyle = `rgba(${or}, ${og}, ${ob}, ${alpha * (orb.depth === 2 ? 0.56 : 0.34)})`
      ctx.lineWidth = Math.max(1, rad * (orb.depth === 2 ? 0.032 : 0.02))
      ctx.beginPath()
      ctx.arc(cx, cy, rad * 0.86, 0, Math.PI * 2)
      ctx.stroke()

      if (orb.depth === 2) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * (isDarkTheme ? 0.48 : 0.58)})`
        ctx.lineWidth = Math.max(0.8, rad * 0.018)
        ctx.beginPath()
        ctx.arc(cx, cy, rad * 0.86, -Math.PI * 0.82, -Math.PI * 0.32)
        ctx.stroke()
      }
    }
  })

  ctx.restore()
  applyFilmGrainOverlay(ctx, width, height, isDarkTheme, isDarkTheme ? 0.26 : 0.2, timeSec)
}

function drawNoirBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  isDarkTheme: boolean,
  timeSec = 0,
  loopDurationSec = POSTER_CLIP_DURATION_SEC,
) {
  const angle = getLoopAngle(timeSec, loopDurationSec)
  const sway = posterNoise2D(Math.cos(angle) * 0.45, Math.sin(angle) * 0.45)

  const base = ctx.createLinearGradient(0, 0, 0, height)
  if (isDarkTheme) {
    base.addColorStop(0, '#141518')
    base.addColorStop(0.45, '#09090b')
    base.addColorStop(1, '#040406')
  } else {
    base.addColorStop(0, '#f8f8f9')
    base.addColorStop(0.5, '#e7e8ec')
    base.addColorStop(1, '#cfd1d7')
  }
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  // Overhead volumetric cenital spotlight cone
  const topX = width * (0.5 + sway * 0.045)
  const beamW = width * 0.42
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(topX - width * 0.14, 0)
  ctx.lineTo(topX + width * 0.14, 0)
  ctx.lineTo(topX + beamW, height)
  ctx.lineTo(topX - beamW, height)
  ctx.closePath()
  const beamGrad = ctx.createLinearGradient(topX, 0, topX, height * 0.92)
  if (isDarkTheme) {
    beamGrad.addColorStop(0, `rgba(255, 255, 255, ${0.17 + sway * 0.025})`)
    beamGrad.addColorStop(0.32, `rgba(235, 240, 248, 0.075)`)
    beamGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.015)')
    beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)')
  } else {
    beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.65)')
    beamGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.18)')
    beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)')
  }
  ctx.fillStyle = beamGrad
  ctx.fill()
  ctx.restore()

  // High-contrast radial cenital halo + ultra-subtle dominant color whisper
  const spot = ctx.createRadialGradient(
    topX,
    height * 0.08,
    0,
    width * 0.5,
    height * 0.34,
    Math.max(width, height) * 0.68,
  )
  spot.addColorStop(
    0,
    isDarkTheme ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.45)',
  )
  spot.addColorStop(
    0.45,
    `rgba(${r}, ${g}, ${b}, ${isDarkTheme ? 0.065 : 0.04})`,
  )
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = spot
  ctx.fillRect(0, 0, width, height)

  // Subtle architectural contrast diagonal shadow bars
  ctx.save()
  ctx.fillStyle = isDarkTheme ? 'rgba(0, 0, 0, 0.18)' : 'rgba(15, 23, 42, 0.045)'
  ctx.beginPath()
  ctx.moveTo(0, height * 0.28)
  ctx.lineTo(width * 0.4, 0)
  ctx.lineTo(width * 0.56, 0)
  ctx.lineTo(0, height * 0.42)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // Authentic fine simplex-noise cinema grain
  applyFilmGrainOverlay(ctx, width, height, isDarkTheme, isDarkTheme ? 0.72 : 0.48, timeSec)

  // Deep high-contrast vignette
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.46,
    Math.min(width, height) * 0.2,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.76,
  )
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vignette.addColorStop(0.62, isDarkTheme ? 'rgba(0, 0, 0, 0.28)' : 'rgba(15, 23, 42, 0.08)')
  vignette.addColorStop(
    1,
    isDarkTheme ? 'rgba(0, 0, 0, 0.84)' : 'rgba(15, 23, 42, 0.3)',
  )
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, width, height)
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  isDarkTheme: boolean,
  background: PosterBackgroundId = DEFAULT_POSTER_BACKGROUND_ID,
  timeSec = 0,
  loopDurationSec = POSTER_CLIP_DURATION_SEC,
) {
  switch (background) {
    case 'aurora':
      drawAuroraBackdrop(ctx, width, height, r, g, b, isDarkTheme, timeSec, loopDurationSec)
      return
    case 'grid':
      drawGridBackdrop(ctx, width, height, r, g, b, timeSec, loopDurationSec)
      return
    case 'bokeh':
      drawBokehBackdrop(ctx, width, height, r, g, b, isDarkTheme, timeSec, loopDurationSec)
      return
    case 'noir':
      drawNoirBackdrop(ctx, width, height, r, g, b, isDarkTheme, timeSec, loopDurationSec)
      return
    case 'ambient':
    default:
      drawAmbientBackdrop(ctx, width, height, r, g, b, isDarkTheme, timeSec, loopDurationSec)
  }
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

function measureTopInkOffset(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSize: number,
): number {
  const m = ctx.measureText(text) as TextMetrics & {
    actualBoundingBoxAscent?: number
  }
  if (typeof m.actualBoundingBoxAscent === 'number' && Number.isFinite(m.actualBoundingBoxAscent)) {
    return Math.max(0, Math.min(fontSize * 0.34, -m.actualBoundingBoxAscent))
  }
  return 0
}

function measureBottomInkOffset(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSize: number,
): number {
  const m = ctx.measureText(text) as TextMetrics & {
    actualBoundingBoxDescent?: number
  }
  if (typeof m.actualBoundingBoxDescent === 'number' && Number.isFinite(m.actualBoundingBoxDescent)) {
    return Math.max(fontSize * 0.72, Math.min(fontSize * 1.12, m.actualBoundingBoxDescent))
  }
  return Math.round(fontSize * 0.92)
}

function drawAmbientClipParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  isDarkTheme: boolean,
  timeSec: number,
  loopDurationSec: number,
) {
  const angle = getLoopAngle(timeSec, loopDurationSec)
  const rng = createSeededRng(0x55b9d1)
  const count = 26
  const coreR = clampByte(r * 0.45 + 140)
  const coreG = clampByte(g * 0.45 + 140)
  const coreB = clampByte(b * 0.45 + 140)

  ctx.save()
  for (let i = 0; i < count; i += 1) {
    const baseX = rng() * width
    const baseY = rng() * height
    const radius = 1.4 + rng() * 3.4
    const orbitX = (14 + rng() * 34) * (rng() > 0.5 ? 1 : -1)
    const orbitY = (18 + rng() * 44) * (rng() > 0.5 ? 1 : -1)
    const phase = rng() * Math.PI * 2
    const x = baseX + Math.sin(angle + phase) * orbitX
    const y = baseY + Math.cos(angle + phase) * orbitY
    const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(angle * 2 + phase * 1.7))
    const alpha = (isDarkTheme ? 0.36 : 0.24) * twinkle

    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.8)
    grad.addColorStop(0, `rgba(${coreR}, ${coreG}, ${coreB}, ${alpha})`)
    grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${alpha * 0.45})`)
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, radius * 2.8, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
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
    ambientRgb?: readonly [number, number, number]
    activeVerseAlpha?: number
    activeVerseOffsetY?: number
    activeGlowStrength?: number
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
    ambientRgb,
    activeVerseAlpha = 1,
    activeVerseOffsetY = 0,
    activeGlowStrength = 0,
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

  if (ambientRgb && activeGlowStrength > 0.01) {
    const [ar, ag, ab] = ambientRgb
    const pulseGrad = ctx.createLinearGradient(cardX, bandTop, cardX + cardW, bandTop)
    pulseGrad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${0.22 * activeGlowStrength})`)
    pulseGrad.addColorStop(0.45, `rgba(${ar}, ${ag}, ${ab}, ${0.09 * activeGlowStrength})`)
    pulseGrad.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`)
    ctx.fillStyle = pulseGrad
    ctx.fillRect(cardX, bandTop, cardW, metrics.activeBlockH)
  }

  ctx.fillStyle = vars['--editor-active-bar']
  ctx.fillRect(cardX, bandTop, 4, metrics.activeBlockH)

  let innerY = bandTop + metrics.bandPadY + activeVerseOffsetY
  metrics.selectedWrapped.forEach((item, lineIdx) => {
    ctx.save()
    ctx.globalAlpha = Math.max(0.05, Math.min(1, activeVerseAlpha))
    drawLineNumber(
      item.lineNumber,
      innerY + Math.round((metrics.lineH - lineNumFontSize) * 0.45),
      true,
    )

    ctx.save()
    if (ambientRgb && activeGlowStrength > 0.01) {
      ctx.shadowColor = `rgba(${ambientRgb[0]}, ${ambientRgb[1]}, ${ambientRgb[2]}, ${0.55 * activeGlowStrength})`
      ctx.shadowBlur = 16 * activeGlowStrength
    }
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
    ctx.restore()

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

interface VerseMotionState {
  alpha: number
  offsetY: number
  glow: number
}

function renderClassicPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: PosterRenderOptions,
  prepared: PreparedPosterLyrics,
  coverImage: HTMLImageElement | null,
  rgb: { r: number; g: number; b: number },
  verseMotion: VerseMotionState,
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
    ambientRgb: [rgb.r, rgb.g, rgb.b],
    activeVerseAlpha: verseMotion.alpha,
    activeVerseOffsetY: verseMotion.offsetY,
    activeGlowStrength: verseMotion.glow,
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

  ctx.font = `700 ${titleFontSize}px ${YOUTUBE_FONT_STACK}`
  setCanvasLetterSpacing(ctx, TITLE_LETTER_SPACING)
  ctx.fillStyle = vars['--editor-text']
  ctx.fillText(
    truncateText(ctx, options.title || 'Pista sin título', metaMaxW),
    metaX,
    hasArtist ? centerY - (isPortrait ? 14 : 11) : centerY,
  )
  setCanvasLetterSpacing(ctx, '0px')

  if (hasArtist) {
    ctx.font = `400 ${artistFontSize}px ${YOUTUBE_FONT_STACK}`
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
  verseMotion: VerseMotionState,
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

  // Measure sidebar metadata with symmetric visual ink spacing below the flush square cover
  const metaPadX = isPortrait ? 24 : 26
  const metaVisualMargin = isPortrait ? 18 : 16
  const artistGap = isPortrait ? 6 : 5
  const metaMaxW = sidebarW - metaPadX * 2
  const titleFontSize = isPortrait ? 26 : 25
  const titleLineH = Math.round(titleFontSize * 1.18)
  const artistFontSize = isPortrait ? 19 : 18
  const artistLineH = Math.round(artistFontSize * 1.18)
  const hasArtist = Boolean(options.artist?.trim())

  ctx.textBaseline = 'top'
  ctx.font = `700 ${titleFontSize}px ${YOUTUBE_FONT_STACK}`
  setCanvasLetterSpacing(ctx, TITLE_LETTER_SPACING)
  const titleRows = wrapText(ctx, options.title || 'Pista sin título', metaMaxW).slice(
    0,
    isPortrait ? 3 : 2,
  )
  const renderedTitleRows = titleRows.map((row, idx) =>
    idx === titleRows.length - 1 ? truncateText(ctx, row, metaMaxW) : row,
  )
  const titleTopInkOffset = measureTopInkOffset(
    ctx,
    renderedTitleRows[0] ?? '',
    titleFontSize,
  )
  const lastTitleInkBottom = measureBottomInkOffset(
    ctx,
    renderedTitleRows[renderedTitleRows.length - 1] ?? '',
    titleFontSize,
  )
  setCanvasLetterSpacing(ctx, '0px')

  const artistRows = hasArtist
    ? (() => {
        ctx.font = `400 ${artistFontSize}px ${YOUTUBE_FONT_STACK}`
        return wrapText(ctx, options.artist!.trim(), metaMaxW).slice(0, 2)
      })()
    : []
  const renderedArtistRows = artistRows.map((row, idx) =>
    idx === artistRows.length - 1 ? truncateText(ctx, row, metaMaxW) : row,
  )
  const lastArtistInkBottom =
    renderedArtistRows.length > 0
      ? (() => {
          ctx.font = `400 ${artistFontSize}px ${YOUTUBE_FONT_STACK}`
          return measureBottomInkOffset(
            ctx,
            renderedArtistRows[renderedArtistRows.length - 1] ?? '',
            artistFontSize,
          )
        })()
      : 0

  const metaContentInkH =
    renderedArtistRows.length > 0
      ? (renderedTitleRows.length - 1) * titleLineH +
        titleLineH +
        artistGap +
        (renderedArtistRows.length - 1) * artistLineH +
        lastArtistInkBottom
      : (renderedTitleRows.length - 1) * titleLineH + lastTitleInkBottom

  const dividerH = 1
  const sidebarMetaH = Math.ceil(
    dividerH +
      metaVisualMargin +
      Math.max(0, metaContentInkH - titleTopInkOffset) +
      metaVisualMargin,
  )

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
  const coverH = Math.max(120, Math.min(sidebarW, sidebarH - sidebarMetaH))
  drawCoverSurface(
    ctx,
    coverImage,
    sidebarX,
    sidebarY,
    sidebarW,
    coverH,
    rgb.r,
    rgb.g,
    rgb.b,
    isDarkTheme,
  )

  // Hairline divider separating cover from metadata
  ctx.fillStyle = vars['--editor-border-subtle']
  ctx.fillRect(sidebarX, sidebarY + coverH, sidebarW, dividerH)

  // Title & Artist symmetrically framed between divider and bottom edge
  const metaStartY =
    sidebarY + coverH + dividerH + metaVisualMargin - titleTopInkOffset
  const metaX = sidebarX + metaPadX

  ctx.textBaseline = 'top'
  ctx.font = `700 ${titleFontSize}px ${YOUTUBE_FONT_STACK}`
  setCanvasLetterSpacing(ctx, TITLE_LETTER_SPACING)
  ctx.fillStyle = vars['--editor-text']
  renderedTitleRows.forEach((row, idx) => {
    ctx.fillText(row, metaX, metaStartY + idx * titleLineH)
  })
  setCanvasLetterSpacing(ctx, '0px')

  if (renderedArtistRows.length > 0) {
    const artistStartY =
      metaStartY + renderedTitleRows.length * titleLineH + artistGap
    ctx.font = `400 ${artistFontSize}px ${YOUTUBE_FONT_STACK}`
    ctx.fillStyle = vars['--editor-text-muted']
    renderedArtistRows.forEach((row, idx) => {
      ctx.fillText(row, metaX, artistStartY + idx * artistLineH)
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
    ambientRgb: [rgb.r, rgb.g, rgb.b],
    activeVerseAlpha: verseMotion.alpha,
    activeVerseOffsetY: verseMotion.offsetY,
    activeGlowStrength: verseMotion.glow,
  })

  ctx.restore()

  drawCardFrame(ctx, codeCardX, codeCardY, codeCardW, codeCardH, cardRadius, isDarkTheme)
}

export function renderPosterToCanvas(
  canvas: HTMLCanvasElement,
  options: PosterRenderOptions,
  coverImage: HTMLImageElement | null,
  motionOverrides?: {
    particles?: boolean
    animateVerse?: boolean
  },
) {
  const { width, height } = POSTER_DIMENSIONS[options.format]
  const isDarkTheme = options.editorTheme.tone === 'dark'
  const rgb = parseRgbTriplet(options.ambientRgb, DEFAULT_DARK_AMBIENT_RGB)
  const layout: PosterLayout = options.layout ?? 'classic'
  const background: PosterBackgroundId =
    options.background ?? DEFAULT_POSTER_BACKGROUND_ID
  const timeSec =
    typeof options.timeSec === 'number' && Number.isFinite(options.timeSec)
      ? Math.max(0, options.timeSec)
      : 0
  const loopDurationSec =
    typeof options.loopDurationSec === 'number' &&
    Number.isFinite(options.loopDurationSec) &&
    options.loopDurationSec > 0
      ? options.loopDurationSec
      : POSTER_CLIP_DURATION_SEC

  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  drawBackdrop(
    ctx,
    width,
    height,
    rgb.r,
    rgb.g,
    rgb.b,
    isDarkTheme,
    background,
    timeSec,
    loopDurationSec,
  )

  if (motionOverrides?.particles) {
    drawAmbientClipParticles(
      ctx,
      width,
      height,
      rgb.r,
      rgb.g,
      rgb.b,
      isDarkTheme,
      timeSec,
      loopDurationSec,
    )
  }

  let verseMotion: VerseMotionState = { alpha: 1, offsetY: 0, glow: 0 }
  if (motionOverrides?.animateVerse) {
    const enterProgress = Math.min(1, timeSec / 0.72)
    const easedEnter = 1 - Math.pow(1 - enterProgress, 3)
    const angle = getLoopAngle(timeSec, loopDurationSec)
    const glowPulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(angle))
    verseMotion = {
      alpha: 0.25 + 0.75 * easedEnter,
      offsetY: (1 - easedEnter) * 10,
      glow: glowPulse,
    }
  }

  const prepared = preparePosterLyrics(options)

  if (layout === 'split') {
    renderSplitPoster(
      ctx,
      width,
      height,
      options,
      prepared,
      coverImage,
      rgb,
      verseMotion,
    )
  } else {
    renderClassicPoster(
      ctx,
      width,
      height,
      options,
      prepared,
      coverImage,
      rgb,
      verseMotion,
    )
  }
}

export function getPreferredWebmMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  if (typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'video/webm'
  }
  for (const mime of WEBM_MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime
    } catch {
      // Ignore probe error and keep checking fallbacks
    }
  }
  return null
}

export function isWebmExportSupported(): boolean {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    return false
  }
  try {
    const probe = document.createElement('canvas')
    if (typeof probe.captureStream !== 'function') return false
    return getPreferredWebmMimeType() !== null
  } catch {
    return false
  }
}

export async function exportPosterWebm(
  options: PosterVideoExportOptions,
): Promise<PosterExportResult> {
  const slug = toSlugFilename(options.title, '').replace(/\.$/, '') || 'lyric'
  const filename = `${slug}-clip-${options.format === 'portrait' ? '4x5' : '16x9'}.webm`
  const durationSec = Math.max(
    2,
    Math.min(12, options.durationSec ?? POSTER_CLIP_DURATION_SEC),
  )
  const fps = Math.max(15, Math.min(60, options.fps ?? POSTER_CLIP_FPS))

  if (options.signal?.aborted) {
    return { ok: false, filename, usedCoverFallback: false, cancelled: true }
  }

  let stream: MediaStream | null = null
  let recorder: MediaRecorder | null = null
  let rafId: number | null = null

  const stopAll = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId)
      rafId = null
    }
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop()
      } catch {
        // Ignore stop errors
      }
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop()
        } catch {
          // Ignore track stop errors
        }
      }
      stream = null
    }
  }

  try {
    if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
      return {
        ok: false,
        filename,
        usedCoverFallback: false,
        error: 'Tu navegador no soporta grabación de video WebM.',
      }
    }

    const mimeType = getPreferredWebmMimeType()
    if (!mimeType) {
      return {
        ok: false,
        filename,
        usedCoverFallback: false,
        error: 'Tu navegador no soporta el formato WebM (VP9/VP8).',
      }
    }

    await ensurePosterFontsReady()
    if (options.signal?.aborted) {
      return { ok: false, filename, usedCoverFallback: false, cancelled: true }
    }

    const coverImage = await loadCoverImageSafe(options.coverUrl)
    const usedCoverFallback = Boolean(options.coverUrl && !coverImage)
    if (options.signal?.aborted) {
      return { ok: false, filename, usedCoverFallback, cancelled: true }
    }

    const canvas = document.createElement('canvas')
    if (typeof canvas.captureStream !== 'function') {
      return {
        ok: false,
        filename,
        usedCoverFallback,
        error: 'Este navegador no soporta captura de video desde canvas.',
      }
    }

    let safeCover: HTMLImageElement | null = coverImage
    const renderFrameAt = (timeSec: number) => {
      renderPosterToCanvas(
        canvas,
        {
          ...options,
          timeSec,
          loopDurationSec: durationSec,
        },
        safeCover,
        { particles: true, animateVerse: true },
      )
    }

    // Pre-draw frame 0 before starting the recorder
    renderFrameAt(0)

    try {
      stream = canvas.captureStream(fps)
    } catch {
      // Fallback without external cover image if canvas became tainted
      safeCover = null
      renderFrameAt(0)
      stream = canvas.captureStream(fps)
    }

    const chunks: BlobPart[] = []
    try {
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 6_000_000,
      })
    } catch {
      recorder = new MediaRecorder(stream)
    }

    const recordedBlob = await new Promise<Blob>((resolve, reject) => {
      let finished = false
      const cleanupAbort = () => {
        options.signal?.removeEventListener('abort', handleAbort)
      }
      const handleAbort = () => {
        if (finished) return
        finished = true
        stopAll()
        cleanupAbort()
        reject(new DOMException('Exportación cancelada', 'AbortError'))
      }

      options.signal?.addEventListener('abort', handleAbort, { once: true })

      recorder!.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data)
        }
      }

      recorder!.onerror = () => {
        if (finished) return
        finished = true
        cleanupAbort()
        reject(new Error('No se pudo codificar el clip de video WebM.'))
      }

      recorder!.onstop = () => {
        if (finished) return
        finished = true
        cleanupAbort()
        const finalType = recorder?.mimeType || mimeType || 'video/webm'
        const blob = new Blob(chunks, { type: finalType })
        if (blob.size <= 0) {
          reject(new Error('El archivo WebM generado está vacío.'))
          return
        }
        resolve(blob)
      }

      recorder!.start(250)
      const startMs = performance.now()
      const totalMs = durationSec * 1000
      const frameIntervalMs = 1000 / fps
      let lastDrawMs = startMs - frameIntervalMs

      const step = (now: number) => {
        if (finished) return
        const elapsedMs = now - startMs
        const elapsedSec = Math.min(durationSec, elapsedMs / 1000)

        if (now - lastDrawMs >= frameIntervalMs * 0.85 || elapsedMs >= totalMs) {
          lastDrawMs = now
          renderFrameAt(elapsedSec)
          options.onProgress?.(
            Math.min(1, elapsedMs / totalMs),
            elapsedSec,
            durationSec,
          )
        }

        if (elapsedMs >= totalMs) {
          rafId = null
          if (recorder && recorder.state !== 'inactive') {
            recorder.stop()
          }
          return
        }
        rafId = window.requestAnimationFrame(step)
      }

      options.onProgress?.(0, 0, durationSec)
      rafId = window.requestAnimationFrame(step)
    })

    stopAll()

    const url = URL.createObjectURL(recordedBlob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()

    window.setTimeout(() => {
      URL.revokeObjectURL(url)
    }, 1500)

    return {
      ok: true,
      filename,
      usedCoverFallback: usedCoverFallback || (Boolean(options.coverUrl) && safeCover === null),
    }
  } catch (err) {
    stopAll()
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, filename, usedCoverFallback: false, cancelled: true }
    }
    return {
      ok: false,
      filename,
      usedCoverFallback: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo exportar el clip animado WebM.',
    }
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
    await ensurePosterFontsReady()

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
