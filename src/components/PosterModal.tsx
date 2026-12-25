import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronLeft,
  ChevronRight,
  Film,
  ImageDown,
  LayoutPanelLeft,
  Loader2,
  Monitor,
  Smartphone,
  Square,
  X,
} from 'lucide-react'
import type { EditorLanguage } from '../config/editorLanguages'
import type { EditorTheme } from '../config/editorThemes'
import type { LyricLine } from '../utils/lrcParser'
import {
  ensurePosterFontsReady,
  exportPosterPng,
  exportPosterWebm,
  getPosterBackground,
  isWebmExportSupported,
  loadCoverImageSafe,
  loadPosterBackground,
  loadPosterLayout,
  MAX_POSTER_LINE_COUNT,
  POSTER_BACKGROUNDS,
  POSTER_CLIP_DURATION_SEC,
  POSTER_CLIP_FPS,
  POSTER_DIMENSIONS,
  renderPosterToCanvas,
  resolvePosterSelection,
  savePosterBackground,
  savePosterLayout,
  type PosterBackgroundId,
  type PosterFormat,
  type PosterLayout,
} from '../utils/posterGenerator'
import { countValidTranslations } from '../utils/translations'

export interface PosterModalProps {
  isOpen: boolean
  lines: readonly LyricLine[]
  activeIndex: number
  translations: readonly string[]
  showTranslation: boolean
  title: string
  artist?: string
  coverUrl: string | null
  ambientRgb: string
  editorTheme: EditorTheme
  editorLanguage: EditorLanguage
  onExported: (filename: string, usedCoverFallback: boolean) => void
  onVideoExported?: (filename: string, usedCoverFallback: boolean) => void
  onError: (message: string) => void
  onClose: () => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]
const LINE_COUNT_OPTIONS = Array.from(
  { length: MAX_POSTER_LINE_COUNT },
  (_, index) => index + 1,
)

function stopGlobalPropagation(event: ReactKeyboardEvent<HTMLElement>) {
  event.stopPropagation()
  event.nativeEvent.stopPropagation()
}

interface PosterDialogProps {
  lines: readonly LyricLine[]
  activeIndex: number
  translations: readonly string[]
  showTranslation: boolean
  title: string
  artist?: string
  coverUrl: string | null
  ambientRgb: string
  editorTheme: EditorTheme
  editorLanguage: EditorLanguage
  onExported: (filename: string, usedCoverFallback: boolean) => void
  onVideoExported?: (filename: string, usedCoverFallback: boolean) => void
  onError: (message: string) => void
  onClose: () => void
}

function PosterDialog({
  lines,
  activeIndex,
  translations,
  showTranslation,
  title,
  artist,
  coverUrl,
  ambientRgb,
  editorTheme,
  editorLanguage,
  onExported,
  onVideoExported,
  onError,
  onClose,
}: PosterDialogProps) {
  const defaultIndex =
    lines.length > 0
      ? Math.max(0, Math.min(lines.length - 1, activeIndex >= 0 ? activeIndex : 0))
      : 0

  const hasTranslations = useMemo(
    () => countValidTranslations(translations) > 0,
    [translations],
  )

  const [selectedIndex, setSelectedIndex] = useState(defaultIndex)
  const [lineCount, setLineCount] = useState(1)
  const [layout, setLayout] = useState<PosterLayout>(loadPosterLayout)
  const [background, setBackground] =
    useState<PosterBackgroundId>(loadPosterBackground)
  const [format, setFormat] = useState<PosterFormat>('portrait')
  const [includeContext, setIncludeContext] = useState(true)
  const [includeTranslation, setIncludeTranslation] = useState(
    showTranslation && hasTranslations,
  )
  const [fontsVersion, setFontsVersion] = useState(0)
  const [isExporting, setIsExporting] = useState(false)
  const [isExportingVideo, setIsExportingVideo] = useState(false)
  const [videoProgress, setVideoProgress] = useState(0)
  const [videoSupported] = useState(() => isWebmExportSupported())
  const [coverImage, setCoverImage] = useState<HTMLImageElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const videoAbortRef = useRef<AbortController | null>(null)
  const activeBackground = useMemo(
    () => getPosterBackground(background),
    [background],
  )

  const selection = useMemo(
    () => resolvePosterSelection(lines.length, selectedIndex, lineCount),
    [lines.length, selectedIndex, lineCount],
  )

  const rangeLabel = useMemo(() => {
    if (lines.length === 0) return ''
    const startLabel = String(selection.startIndex + 1).padStart(2, '0')
    if (selection.count <= 1) return startLabel
    const endLabel = String(selection.endIndex + 1).padStart(2, '0')
    return `${startLabel}–${endLabel}`
  }, [lines.length, selection.startIndex, selection.endIndex, selection.count])

  useEffect(() => {
    let cancelled = false
    void ensurePosterFontsReady().then(() => {
      if (!cancelled) {
        setFontsVersion((prev) => prev + 1)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void loadCoverImageSafe(coverUrl).then((img) => {
      if (!cancelled) {
        setCoverImage(img)
      }
    })
    return () => {
      cancelled = true
    }
  }, [coverUrl])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        videoAbortRef.current?.abort()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [onClose])

  useEffect(() => {
    return () => {
      videoAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const canvas = previewCanvasRef.current
    if (!canvas) return

    const baseOptions = {
      lines,
      selectedIndex: selection.startIndex,
      lineCount: selection.count,
      layout,
      background,
      translations,
      showTranslation: includeTranslation,
      includeContext,
      title,
      artist,
      coverUrl,
      ambientRgb,
      editorTheme,
      editorLanguage,
      format,
      loopDurationSec: POSTER_CLIP_DURATION_SEC,
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

    // Render crisp initial frame immediately
    renderPosterToCanvas(canvas, { ...baseOptions, timeSec: 0 }, coverImage)

    if (reducedMotion || typeof window === 'undefined') return

    let rafId = 0
    const startMs = performance.now()
    let lastDrawMs = startMs

    const tick = (now: number) => {
      if (now - lastDrawMs >= 42) {
        lastDrawMs = now
        const timeSec =
          ((now - startMs) / 1000) % POSTER_CLIP_DURATION_SEC
        renderPosterToCanvas(
          canvas,
          { ...baseOptions, timeSec },
          coverImage,
        )
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [
    lines,
    selection.startIndex,
    selection.count,
    layout,
    background,
    translations,
    includeTranslation,
    includeContext,
    title,
    artist,
    coverUrl,
    ambientRgb,
    editorTheme,
    editorLanguage,
    format,
    coverImage,
    fontsVersion,
  ])

  const handleSelectLayout = (nextLayout: PosterLayout) => {
    setLayout(nextLayout)
    savePosterLayout(nextLayout)
  }

  const handleSelectBackground = (nextBackground: PosterBackgroundId) => {
    setBackground(nextBackground)
    savePosterBackground(nextBackground)
  }

  const handleSelectLineCount = (nextCount: number) => {
    setLineCount(nextCount)
    if (lines.length > 0 && selectedIndex + nextCount > lines.length) {
      setSelectedIndex(Math.max(0, lines.length - nextCount))
    }
  }

  const handleDownload = async () => {
    if (isExporting || isExportingVideo) return
    setIsExporting(true)
    const result = await exportPosterPng({
      lines,
      selectedIndex: selection.startIndex,
      lineCount: selection.count,
      layout,
      background,
      translations,
      showTranslation: includeTranslation,
      includeContext,
      title,
      artist,
      coverUrl,
      ambientRgb,
      editorTheme,
      editorLanguage,
      format,
      timeSec: 0,
    })
    setIsExporting(false)

    if (result.ok) {
      onExported(result.filename, result.usedCoverFallback)
      onClose()
    } else {
      onError(result.error ?? 'No se pudo descargar el poster PNG.')
    }
  }

  const handleExportVideo = async () => {
    if (isExporting || isExportingVideo) return
    if (!videoSupported) {
      onError('Tu navegador no soporta exportar video WebM.')
      return
    }

    const controller = new AbortController()
    videoAbortRef.current = controller
    setIsExportingVideo(true)
    setVideoProgress(0)

    try {
      const result = await exportPosterWebm({
        lines,
        selectedIndex: selection.startIndex,
        lineCount: selection.count,
        layout,
        background,
        translations,
        showTranslation: includeTranslation,
        includeContext,
        title,
        artist,
        coverUrl,
        ambientRgb,
        editorTheme,
        editorLanguage,
        format,
        durationSec: POSTER_CLIP_DURATION_SEC,
        fps: POSTER_CLIP_FPS,
        signal: controller.signal,
        onProgress: (progress) => {
          setVideoProgress(progress)
        },
      })

      if (result.cancelled) return

      if (result.ok) {
        if (onVideoExported) {
          onVideoExported(result.filename, result.usedCoverFallback)
        } else {
          onExported(result.filename, result.usedCoverFallback)
        }
        onClose()
      } else {
        onError(result.error ?? 'No se pudo exportar el clip animado WebM.')
      }
    } catch {
      onError('Tu navegador no pudo completar la exportación WebM.')
    } finally {
      if (videoAbortRef.current === controller) {
        videoAbortRef.current = null
      }
      setIsExportingVideo(false)
      setVideoProgress(0)
    }
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="poster-dialog-title"
      initial={{ opacity: 0, scale: 0.96, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: -4 }}
      transition={{ duration: 0.18, ease: UI_EASE }}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={stopGlobalPropagation}
      className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/98 shadow-[0_28px_70px_-24px_rgba(15,23,42,0.34)] dark:border-[#2f2f2f] dark:bg-[#1b1b1b]/98 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_28px_72px_-20px_rgba(0,0,0,0.9)]"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 dark:border-[#2b2b2b]">
        <div className="flex min-w-0 items-center gap-2">
          <ImageDown
            className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2
              id="poster-dialog-title"
              className="truncate text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-[#e5e5e5]"
            >
              Poster PNG · Share Lyric
            </h2>
            <p className="truncate text-[11px] text-slate-500 dark:text-[#8c8c8c]">
              {editorTheme.name} · {editorLanguage.name} ·{' '}
              {layout === 'split' ? 'Lateral' : 'Clásico'} ·{' '}
              {activeBackground.name} · {POSTER_DIMENSIONS[format].label}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar generador de poster"
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-100 hover:text-slate-900 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="lyrics-scroll flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4">
        <div className="flex items-center justify-center rounded-xl border border-slate-200/80 bg-slate-100/80 p-3 dark:border-[#2a2a2a] dark:bg-[#121212]">
          <canvas
            ref={previewCanvasRef}
            aria-label="Vista previa del poster PNG"
            className={[
              'max-w-full rounded-xl shadow-[0_14px_38px_-14px_rgba(0,0,0,0.45)]',
              format === 'portrait'
                ? 'h-auto max-h-[21rem] w-auto'
                : 'h-auto max-h-[19rem] w-full',
            ].join(' ')}
          />
        </div>

        {lines.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="poster-line-select"
                className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-[#8c8c8c]"
              >
                <span>Línea inicial</span>
                {rangeLabel && (
                  <span className="mono-code rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-[#2a2a2a] dark:text-[#d4d4d4]">
                    {selection.count > 1 ? `Líneas ${rangeLabel}` : `Línea ${rangeLabel}`}
                  </span>
                )}
              </label>

              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] font-medium text-slate-500 dark:text-[#7c7c7c]">
                  Versos
                </span>
                <div
                  role="group"
                  aria-label="Cantidad de versos consecutivos"
                  className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-[#2e2e2e] dark:bg-[#141414]"
                >
                  {LINE_COUNT_OPTIONS.map((countOption) => {
                    const isSelected = selection.count === countOption
                    const isDisabled = countOption > lines.length
                    return (
                      <button
                        key={countOption}
                        type="button"
                        disabled={isDisabled}
                        aria-pressed={isSelected}
                        aria-label={`Mostrar ${countOption} ${countOption === 1 ? 'línea' : 'líneas'}`}
                        onClick={() => handleSelectLineCount(countOption)}
                        className={[
                          'mono-code inline-flex h-5 w-6 cursor-pointer items-center justify-center rounded-[6px] text-[10.5px] font-semibold tabular-nums transition-colors duration-140 disabled:cursor-not-allowed disabled:opacity-35',
                          isSelected
                            ? 'bg-white text-sky-800 shadow-xs dark:bg-[#2a2d2e] dark:text-[#e5e5e5]'
                            : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
                        ].join(' ')}
                      >
                        {countOption}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedIndex((prev) => Math.max(0, prev - 1))}
                disabled={selectedIndex <= 0}
                aria-label="Línea anterior"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-[background-color,transform] duration-140 hover:bg-slate-100 active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#303030] dark:bg-[#141414] dark:text-[#d4d4d4] dark:hover:bg-[#262626]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <select
                id="poster-line-select"
                value={selection.startIndex}
                onChange={(event) =>
                  setSelectedIndex(Number(event.currentTarget.value))
                }
                className="mono-code h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-[#303030] dark:bg-[#141414] dark:text-[#e5e5e5] dark:focus:border-sky-400/60"
              >
                {lines.map((line, index) => (
                  <option key={`${line.time}-${index}`} value={index}>
                    {String(index + 1).padStart(2, '0')}
                    {index === activeIndex ? ' (actual)' : ''} — {line.text}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() =>
                  setSelectedIndex((prev) =>
                    Math.min(lines.length - 1, prev + 1),
                  )
                }
                disabled={selectedIndex >= lines.length - 1}
                aria-label="Línea siguiente"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-[background-color,transform] duration-140 hover:bg-slate-100 active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#303030] dark:bg-[#141414] dark:text-[#d4d4d4] dark:hover:bg-[#262626]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-medium text-slate-600 dark:text-[#8c8c8c]">
            Fondo
          </span>
          <div
            role="group"
            aria-label="Fondo del poster"
            className="flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-[#2e2e2e] dark:bg-[#141414]"
          >
            {POSTER_BACKGROUNDS.map((preset) => {
              const isSelected = background === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectBackground(preset.id)}
                  className={[
                    'cursor-pointer rounded-[9px] px-2.5 py-1 text-[11px] font-medium transition-colors duration-140',
                    isSelected
                      ? 'bg-white text-sky-800 shadow-xs dark:bg-[#2a2d2e] dark:text-[#e5e5e5]'
                      : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
                  ].join(' ')}
                >
                  {preset.name}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Diseño del poster"
              className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-[#2e2e2e] dark:bg-[#141414]"
            >
              <button
                type="button"
                onClick={() => handleSelectLayout('classic')}
                aria-pressed={layout === 'classic'}
                className={[
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-140',
                  layout === 'classic'
                    ? 'bg-white text-sky-800 shadow-xs dark:bg-[#2a2d2e] dark:text-[#e5e5e5]'
                    : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
                ].join(' ')}
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clásico</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectLayout('split')}
                aria-pressed={layout === 'split'}
                className={[
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-140',
                  layout === 'split'
                    ? 'bg-white text-sky-800 shadow-xs dark:bg-[#2a2d2e] dark:text-[#e5e5e5]'
                    : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
                ].join(' ')}
              >
                <LayoutPanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lateral</span>
              </button>
            </div>

            <div
              role="group"
              aria-label="Formato del poster"
              className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-[#2e2e2e] dark:bg-[#141414]"
            >
              <button
                type="button"
                onClick={() => setFormat('portrait')}
                aria-pressed={format === 'portrait'}
                className={[
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-140',
                  format === 'portrait'
                    ? 'bg-white text-sky-800 shadow-xs dark:bg-[#2a2d2e] dark:text-[#e5e5e5]'
                    : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
                ].join(' ')}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>1080×1350</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('landscape')}
                aria-pressed={format === 'landscape'}
                className={[
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-140',
                  format === 'landscape'
                    ? 'bg-white text-sky-800 shadow-xs dark:bg-[#2a2d2e] dark:text-[#e5e5e5]'
                    : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
                ].join(' ')}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                <span>1200×675</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 dark:text-[#d4d4d4]">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(event) =>
                  setIncludeContext(event.currentTarget.checked)
                }
                className="h-3.5 w-3.5 accent-sky-600 dark:accent-sky-400"
              />
              <span>Versos vecinos</span>
            </label>

            {hasTranslations && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 dark:text-[#d4d4d4]">
                <input
                  type="checkbox"
                  checked={includeTranslation}
                  onChange={(event) =>
                    setIncludeTranslation(event.currentTarget.checked)
                  }
                  className="h-3.5 w-3.5 accent-sky-600 dark:accent-sky-400"
                />
                <span>Traducción</span>
              </label>
            )}
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/70 dark:border-[#2b2b2b] dark:bg-[#161616]">
        {isExportingVideo && (
          <div className="px-4 pt-2.5">
            <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-600 dark:text-[#a8a8a8]">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin text-sky-600 dark:text-sky-400" aria-hidden="true" />
                Renderizando clip en bucle ({POSTER_CLIP_DURATION_SEC}s · {POSTER_CLIP_FPS} fps)
              </span>
              <span className="mono-code tabular-nums text-slate-800 dark:text-[#e5e5e5]">
                {Math.round(videoProgress * 100)}%
              </span>
            </div>
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-white/10">
              <div
                className="h-full origin-left rounded-full transition-[transform] duration-150 ease-[var(--ease-out)]"
                style={{
                  transform: `scaleX(${Math.max(0.02, Math.min(1, videoProgress))})`,
                  backgroundColor: `rgb(${ambientRgb})`,
                }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3">
          <button
            type="button"
            onClick={() => {
              videoAbortRef.current?.abort()
              onClose()
            }}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-[background-color,transform] duration-150 hover:bg-slate-50 active:scale-[0.96] dark:border-[#303030] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:bg-[#2a2d2e]"
          >
            {isExportingVideo ? 'Cancelar clip' : 'Cancelar'}
          </button>

          <button
            type="button"
            onClick={() => {
              void handleExportVideo()
            }}
            disabled={isExporting || isExportingVideo}
            title={
              videoSupported
                ? `Exportar clip animado en bucle (${POSTER_CLIP_DURATION_SEC}s, WebM)`
                : 'Exportación WebM no soportada en este navegador'
            }
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-[background-color,border-color,transform] duration-150 hover:border-sky-500/45 hover:bg-sky-50/70 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-55 dark:border-[#3a3a3a] dark:bg-[#222222] dark:text-[#e5e5e5] dark:hover:border-sky-400/50 dark:hover:bg-[#2c2c2c]"
          >
            {isExportingVideo ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Film className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            )}
            <span>
              {isExportingVideo
                ? `Grabando ${Math.round(videoProgress * 100)}%`
                : 'Exportar Video (.webm)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              void handleDownload()
            }}
            disabled={isExporting || isExportingVideo}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-slate-800 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#e5e5e5] dark:text-[#121212] dark:hover:bg-white"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ImageDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isExporting ? 'Generando...' : 'Descargar PNG'}</span>
          </button>
        </div>
      </div>
    </motion.div>
  )
}

export function PosterModal(props: PosterModalProps) {
  return (
    <AnimatePresence>
      {props.isOpen && (
        <motion.div
          key="poster-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: UI_EASE }}
          onClick={props.onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6 backdrop-blur-[3px] dark:bg-black/68"
        >
          <PosterDialog
            key={props.title}
            lines={props.lines}
            activeIndex={props.activeIndex}
            translations={props.translations}
            showTranslation={props.showTranslation}
            title={props.title}
            artist={props.artist}
            coverUrl={props.coverUrl}
            ambientRgb={props.ambientRgb}
            editorTheme={props.editorTheme}
            editorLanguage={props.editorLanguage}
            onExported={props.onExported}
            onVideoExported={props.onVideoExported}
            onError={props.onError}
            onClose={props.onClose}
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default PosterModal
