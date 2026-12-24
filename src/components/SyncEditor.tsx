import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { motion } from 'motion/react'
import {
  Check,
  Download,
  FilePenLine,
  ListMusic,
  LocateFixed,
  Play,
  RotateCcw,
  Timer,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { serializeLrc, type ParsedLrc } from '../utils/lrcParser'
import {
  clampSyncOffset,
  MAX_SYNC_OFFSET_SECONDS,
  MIN_SYNC_OFFSET_SECONDS,
} from '../utils/syncOffsetStorage'
import { formatSyncTime } from '../utils/time'

export interface SyncEditorProps {
  isOpen: boolean
  currentTime: number
  currentLyrics: ParsedLrc
  syncOffset: number
  onSyncOffsetChange: (offset: number) => void
  onApplyLyrics: (lyrics: ParsedLrc) => void
  onClose: () => void
}

function formatOffsetLabel(offset: number): string {
  const normalized = Math.abs(offset) < 0.05 ? 0 : offset
  return `${normalized > 0 ? '+' : ''}${normalized.toFixed(1)}s`
}

const OFFSET_STEP_BUTTONS = [
  { delta: -5, label: '-5s', title: 'Retrasar letra 5s', ariaLabel: 'Restar 5 segundos al offset' },
  { delta: -1, label: '-1s', title: 'Retrasar letra 1s', ariaLabel: 'Restar 1 segundo al offset' },
  { delta: -0.5, label: '-0.5', title: 'Retrasar letra 0.5s', ariaLabel: 'Restar 0.5 segundos al offset' },
  { delta: -0.1, label: '-0.1', title: 'Retrasar letra 0.1s', ariaLabel: 'Restar 0.1 segundos al offset' },
  { delta: 0.1, label: '+0.1', title: 'Adelantar letra 0.1s', ariaLabel: 'Sumar 0.1 segundos al offset' },
  { delta: 0.5, label: '+0.5', title: 'Adelantar letra 0.5s', ariaLabel: 'Sumar 0.5 segundos al offset' },
  { delta: 1, label: '+1s', title: 'Adelantar letra 1s', ariaLabel: 'Sumar 1 segundo al offset' },
  { delta: 5, label: '+5s', title: 'Adelantar letra 5s', ariaLabel: 'Sumar 5 segundos al offset' },
] as const

type EditorTab = 'text' | 'sync'

interface SyncLine {
  text: string
  time: number | null
}

interface UndoEntry {
  index: number
  previousTime: number | null
}

const MAX_UNDO_HISTORY = 200
const STATUS_TIMEOUT_MS = 2400

function toLrcFilename(title: string): string {
  const trimmed = title.trim()
  if (!trimmed) return 'cancion.lrc'

  const slug = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return slug ? `${slug}.lrc` : 'cancion.lrc'
}

function parsePlainLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function reconcileLines(
  plainLines: readonly string[],
  previousLines: readonly SyncLine[],
): { nextLines: SyncLine[]; changed: boolean } {
  let changed = plainLines.length !== previousLines.length

  const nextLines = plainLines.map((text, index) => {
    const prev = previousLines[index]
    if (prev && prev.text === text) {
      return prev
    }
    changed = true
    return { text, time: null }
  })

  return { nextLines, changed }
}

function stopGlobalPropagation(event: ReactKeyboardEvent<HTMLElement>) {
  event.stopPropagation()
  event.nativeEvent.stopPropagation()
}

export function SyncEditor({
  isOpen,
  currentTime,
  currentLyrics,
  syncOffset,
  onSyncOffsetChange,
  onApplyLyrics,
  onClose,
}: SyncEditorProps) {
  const [activeTab, setActiveTab] = useState<EditorTab>('text')
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [rawText, setRawText] = useState('')
  const [lines, setLines] = useState<SyncLine[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const syncPanelRef = useRef<HTMLDivElement | null>(null)
  const selectedRowRef = useRef<HTMLButtonElement | null>(null)
  const statusTimerRef = useRef<number | null>(null)

  const showStatus = useCallback((message: string) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current)
    }
    setStatusMessage(message)
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null)
      statusTimerRef.current = null
    }, STATUS_TIMEOUT_MS)
  }, [])

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current)
        statusTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!isOpen || activeTab !== 'sync') return
    const row = selectedRowRef.current
    if (!row) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    row.scrollIntoView({
      block: 'nearest',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }, [isOpen, activeTab, selectedIndex])

  const plainLineCount = useMemo(() => parsePlainLines(rawText).length, [rawText])
  const markedCount = useMemo(
    () => lines.filter((line) => line.time !== null).length,
    [lines],
  )
  const hasMarkedLines = markedCount > 0

  const focusSyncPanel = () => {
    window.requestAnimationFrame(() => {
      syncPanelRef.current?.focus()
    })
  }

  const switchToSyncTab = () => {
    const plainLines = parsePlainLines(rawText)
    const { nextLines, changed } = reconcileLines(plainLines, lines)

    setLines(nextLines)
    if (changed) {
      setUndoStack([])
      setSelectedIndex((prev) =>
        nextLines.length === 0 ? 0 : Math.min(prev, nextLines.length - 1),
      )
    }
    setActiveTab('sync')
    setStatusMessage(null)

    if (nextLines.length > 0) {
      focusSyncPanel()
    }
  }

  const handleLoadCurrentLyrics = () => {
    const text = currentLyrics.lines.map((line) => line.text).join('\n')
    const nextLines = currentLyrics.lines.map((line) => ({
      text: line.text,
      time: null,
    }))

    setTitle(currentLyrics.title ?? '')
    setArtist(currentLyrics.artist ?? '')
    setRawText(text)
    setLines(nextLines)
    setSelectedIndex(0)
    setUndoStack([])
    showStatus('Letra actual cargada sin marcas')

    if (activeTab === 'sync' && nextLines.length > 0) {
      focusSyncPanel()
    }
  }

  const handleClearText = () => {
    setRawText('')
    setLines([])
    setSelectedIndex(0)
    setUndoStack([])
    setStatusMessage(null)
  }

  const markCurrentLine = () => {
    if (lines.length === 0) return

    const targetIndex = Math.max(0, Math.min(lines.length - 1, selectedIndex))
    const stampedTime = Number(Math.max(0, currentTime).toFixed(2))
    const previousTime = lines[targetIndex].time

    setUndoStack((prev) => [
      ...prev.slice(-(MAX_UNDO_HISTORY - 1)),
      { index: targetIndex, previousTime },
    ])

    setLines((prev) =>
      prev.map((line, index) =>
        index === targetIndex ? { ...line, time: stampedTime } : line,
      ),
    )

    setSelectedIndex((prev) => (prev < lines.length - 1 ? prev + 1 : prev))
    setStatusMessage(null)
  }

  const handleUndo = () => {
    if (undoStack.length === 0) return

    const last = undoStack[undoStack.length - 1]
    setUndoStack((prev) => prev.slice(0, -1))
    setLines((prev) =>
      prev.map((line, index) =>
        index === last.index ? { ...line, time: last.previousTime } : line,
      ),
    )
    setSelectedIndex(Math.max(0, Math.min(lines.length - 1, last.index)))
    setStatusMessage(null)
  }

  const handleResetMarks = () => {
    if (!hasMarkedLines) return

    setLines((prev) => prev.map((line) => ({ ...line, time: null })))
    setSelectedIndex(0)
    setUndoStack([])
    showStatus('Marcas reiniciadas')
  }

  const firstLyricLine = currentLyrics.lines[0]

  const handleSnapFirstLineHere = () => {
    if (!firstLyricLine) return
    // Playback matches lyrics at (currentTime + syncOffset), so aligning
    // line 1's timestamp to the current audio position uses firstLine.time - currentTime.
    const nextOffset = clampSyncOffset(firstLyricLine.time - currentTime)
    onSyncOffsetChange(nextOffset)
    showStatus(`Línea 1 fijada (${formatOffsetLabel(nextOffset)})`)
  }

  const buildParsedLrc = (): ParsedLrc => {
    const trimmedTitle = title.trim()
    const trimmedArtist = artist.trim()
    const syncedLines = lines
      .filter((line): line is { text: string; time: number } => line.time !== null)
      .map((line) => ({ time: line.time, text: line.text }))
      .sort((a, b) => a.time - b.time)

    return {
      ...(trimmedTitle ? { title: trimmedTitle } : {}),
      ...(trimmedArtist ? { artist: trimmedArtist } : {}),
      lines: syncedLines,
    }
  }

  const handleApply = () => {
    const parsed = buildParsedLrc()
    if (parsed.lines.length === 0) return

    onApplyLyrics(parsed)
    showStatus('Letra aplicada al reproductor')
  }

  const handleDownload = () => {
    const parsed = buildParsedLrc()
    if (parsed.lines.length === 0) return

    const content = serializeLrc(parsed)
    const filename = toLrcFilename(title)
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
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

    showStatus(`Descargado ${filename}`)
  }

  const handleEditorKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!isOpen) return

    const target = event.target
    if (
      target instanceof HTMLElement &&
      (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
        target.isContentEditable)
    ) {
      stopGlobalPropagation(event)
      return
    }

    if (activeTab === 'sync' && event.key === 'Enter' && !event.repeat) {
      if (
        target instanceof HTMLButtonElement &&
        target.dataset.syncMark !== 'allow'
      ) {
        return
      }
      if (lines.length === 0) return

      event.preventDefault()
      stopGlobalPropagation(event)
      markCurrentLine()
    }
  }

  return (
    <aside
      hidden={!isOpen}
      aria-label="Editor de sincronización de letras"
      onKeyDown={handleEditorKeyDown}
      className={
        isOpen
          ? 'studio-surface animate-sync-panel-enter flex w-full shrink-0 flex-col overflow-hidden rounded-[20px] lg:max-h-[calc(100vh-4rem)] lg:w-[24rem] xl:w-[26rem]'
          : 'hidden'
      }
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/85 bg-slate-100/90 px-4 py-3 dark:border-[#2b2b2b] dark:bg-[#181818]">
        <div className="flex min-w-0 items-center gap-2">
          <Timer
            className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
            aria-hidden="true"
          />
          <h2 className="truncate text-xs font-semibold tracking-wide text-slate-800 dark:text-[#e5e5e5]">
            Sincronizar .lrc
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar editor de sincronización"
          title="Cerrar panel"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-200/75 hover:text-slate-900 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </header>

      <div className="shrink-0 border-b border-slate-200/75 bg-slate-50/75 px-3 py-2.5 dark:border-[#2b2b2b] dark:bg-[#181818]">
        <div
          role="tablist"
          aria-label="Pasos del editor de sincronización"
          className="relative grid grid-cols-2 rounded-xl border border-slate-200/90 bg-slate-100 p-0.5 dark:border-[#2b2b2b] dark:bg-[#141414]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'text'}
            onClick={() => setActiveTab('text')}
            className={[
              'relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
              activeTab === 'text'
                ? 'text-sky-800 dark:text-[#e5e5e5]'
                : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
            ].join(' ')}
          >
            {activeTab === 'text' && (
              <motion.span
                layoutId="sync-tab-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="pointer-events-none absolute inset-0 -z-10 rounded-[9px] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.12),inset_0_0_0_1px_rgba(14,165,233,0.22)] dark:bg-[#2a2d2e] dark:shadow-[inset_0_0_0_1px_#3c3c3c]"
              />
            )}
            <FilePenLine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>1. Letra</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sync'}
            onClick={switchToSyncTab}
            className={[
              'relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
              activeTab === 'sync'
                ? 'text-sky-800 dark:text-[#e5e5e5]'
                : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
            ].join(' ')}
          >
            {activeTab === 'sync' && (
              <motion.span
                layoutId="sync-tab-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="pointer-events-none absolute inset-0 -z-10 rounded-[9px] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.12),inset_0_0_0_1px_rgba(14,165,233,0.22)] dark:bg-[#2a2d2e] dark:shadow-[inset_0_0_0_1px_#3c3c3c]"
              />
            )}
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>2. Marcar</span>
          </button>
        </div>
      </div>

      {activeTab === 'text' ? (
        <div key="text" className="animate-tab-enter flex min-h-0 flex-1 flex-col gap-3 p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-[#8c8c8c]">
                Título <span className="text-slate-400 dark:text-[#6e6e6e]">(opcional)</span>
              </span>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.currentTarget.value)}
                onKeyDown={stopGlobalPropagation}
                placeholder="Ej. Frecuencia Nocturna"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)] focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#e5e5e5] dark:placeholder:text-[#6e6e6e] dark:focus:border-sky-400/60 dark:focus:ring-sky-400/30"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-[#8c8c8c]">
                Artista <span className="text-slate-400 dark:text-[#6e6e6e]">(opcional)</span>
              </span>
              <input
                type="text"
                value={artist}
                onChange={(event) => setArtist(event.currentTarget.value)}
                onKeyDown={stopGlobalPropagation}
                placeholder="Ej. Nexo Lunar"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)] focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#e5e5e5] dark:placeholder:text-[#6e6e6e] dark:focus:border-sky-400/60 dark:focus:ring-sky-400/30"
              />
            </label>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sync-editor-lyrics"
                className="text-[11px] font-medium text-slate-600 dark:text-[#8c8c8c]"
              >
                Letra en texto plano
              </label>

              <div className="flex items-center gap-1">
                {currentLyrics.lines.length > 0 && (
                  <button
                    type="button"
                    onClick={handleLoadCurrentLyrics}
                    title="Copiar la letra actual del reproductor sin timestamps"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-sky-700 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-sky-500/12 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:text-sky-400/90 dark:hover:text-sky-200 dark:focus-visible:ring-sky-400/75"
                  >
                    <ListMusic className="h-3 w-3" aria-hidden="true" />
                    <span>Usar actual</span>
                  </button>
                )}

                {rawText && (
                  <button
                    type="button"
                    onClick={handleClearText}
                    title="Limpiar texto"
                    aria-label="Limpiar texto"
                    className="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-400 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-200/75 hover:text-slate-800 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <textarea
              id="sync-editor-lyrics"
              value={rawText}
              onChange={(event) => setRawText(event.currentTarget.value)}
              onKeyDown={stopGlobalPropagation}
              rows={9}
              placeholder={'Pega la letra aquí,\nun verso por línea...'}
              className="lyrics-scroll mono-code min-h-[11rem] w-full flex-1 resize-y rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)] focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:placeholder:text-[#6e6e6e] dark:focus:border-sky-400/60 dark:focus:ring-sky-400/30"
            />

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#8c8c8c]">
              <span>
                {plainLineCount}{' '}
                {plainLineCount === 1 ? 'línea detectada' : 'líneas detectadas'}
              </span>
              {statusMessage && (
                <span
                  role="status"
                  className="animate-status-enter font-medium text-sky-700 dark:text-sky-300/95"
                >
                  {statusMessage}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={switchToSyncTab}
            disabled={plainLineCount === 0}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-600/30 bg-sky-500/12 px-3 py-2 text-xs font-medium text-sky-800 transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] hover:border-sky-600/50 hover:bg-sky-500/20 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:border-sky-400/55 dark:hover:bg-sky-500/25 dark:focus-visible:ring-sky-400/65"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Ir a sincronizar</span>
          </button>
        </div>
      ) : (
        <div
          key="sync"
          ref={syncPanelRef}
          tabIndex={-1}
          className="animate-tab-enter flex min-h-0 flex-1 flex-col focus:outline-none"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/75 px-4 py-2.5 dark:border-[#2b2b2b]">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-600 dark:bg-sky-400" />
              <span className="font-medium tabular-nums text-sky-700 dark:text-sky-300">
                {formatSyncTime(currentTime)}
              </span>
            </div>

            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-[#8c8c8c]">
              {markedCount} / {lines.length} marcadas
            </span>
          </div>

          <div className="flex shrink-0 flex-col gap-2 border-b border-slate-200/75 px-4 py-3 dark:border-[#2b2b2b]">
            <button
              type="button"
              data-sync-mark="allow"
              onClick={markCurrentLine}
              disabled={lines.length === 0}
              className="inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-sky-600/35 bg-sky-500/14 px-3.5 py-2.5 text-xs font-semibold text-sky-900 transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-sky-600/55 hover:bg-sky-500/22 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:border-sky-400/40 dark:bg-sky-500/18 dark:text-sky-100 dark:hover:border-sky-400/65 dark:hover:bg-sky-500/28 dark:focus-visible:ring-sky-400/75"
            >
              <span className="inline-flex items-center gap-2">
                <Timer className="h-4 w-4 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                <span>Marcar tiempo</span>
              </span>
              <kbd className="rounded border border-sky-600/25 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-800 dark:border-sky-400/30 dark:bg-[#141414] dark:text-sky-300">
                Enter
              </kbd>
            </button>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  title="Deshacer última marca"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-[background-color,color,border-color,transform] duration-150 hover:border-slate-300 hover:bg-slate-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/70"
                >
                  <Undo2 className="h-3 w-3" aria-hidden="true" />
                  <span>Deshacer</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetMarks}
                  disabled={!hasMarkedLines}
                  title="Reiniciar todas las marcas de tiempo"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-[background-color,color,border-color,transform] duration-150 hover:border-slate-300 hover:bg-slate-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/70"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reiniciar</span>
                </button>
              </div>

              <span className="hidden text-[10px] text-slate-500 sm:inline dark:text-[#8c8c8c]">
                Clic para elegir línea
              </span>
            </div>
          </div>

          <div className="lyrics-scroll max-h-72 min-h-[10rem] flex-1 overflow-y-auto py-2 lg:max-h-none">
            {lines.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
                <p className="text-xs text-slate-500 dark:text-[#8c8c8c]">
                  Aún no hay líneas para sincronizar.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('text')}
                    className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-[border-color,color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:border-slate-300 hover:bg-slate-100 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
                  >
                    Pegar letra
                  </button>
                  {currentLyrics.lines.length > 0 && (
                    <button
                      type="button"
                      onClick={handleLoadCurrentLyrics}
                      className="cursor-pointer rounded-lg border border-sky-600/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-800 transition-[border-color,background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:border-sky-600/50 hover:bg-sky-500/18 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-sky-400/30 dark:text-sky-300 dark:hover:border-sky-400/50 dark:hover:bg-sky-500/20 dark:hover:text-sky-100 dark:focus-visible:ring-sky-400/75"
                    >
                      Usar letra actual
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <ul className="space-y-0.5" role="list">
                {lines.map((line, index) => {
                  const isSelected = index === selectedIndex
                  const isMarked = line.time !== null

                  return (
                    <li key={`${index}-${line.text}`}>
                      <button
                        ref={isSelected ? selectedRowRef : null}
                        type="button"
                        data-sync-mark="allow"
                        onClick={() => setSelectedIndex(index)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={[
                          'relative flex w-full cursor-pointer items-baseline gap-2.5 py-2 pr-3 pl-3 text-left mono-code text-xs transition-[background-color,color] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
                          isSelected
                            ? 'bg-gradient-to-r from-sky-500/[0.13] via-cyan-500/[0.05] to-transparent text-slate-950 dark:from-white/[0.08] dark:via-white/[0.03] dark:to-transparent dark:text-[#e5e5e5]'
                            : isMarked
                              ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#d4d4d4] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5]'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#d4d4d4]',
                        ].join(' ')}
                      >
                        <span
                          aria-hidden="true"
                          className={[
                            'pointer-events-none absolute top-1 bottom-1 left-0 w-[2.5px] rounded-r-full bg-sky-600 transition-[opacity,transform] duration-150 ease-[var(--ease-out)] dark:bg-sky-400',
                            isSelected ? 'scale-y-100 opacity-100' : 'scale-y-50 opacity-0',
                          ].join(' ')}
                        />
                        <span
                          className={[
                            'w-[4.5rem] shrink-0 text-[11px] tabular-nums',
                            isMarked
                              ? isSelected
                                ? 'font-medium text-sky-700 dark:text-sky-300'
                                : 'text-cyan-700 dark:text-cyan-400/85'
                              : 'text-slate-400 dark:text-[#6e6e6e]',
                          ].join(' ')}
                        >
                          {line.time !== null ? formatSyncTime(line.time) : '--:--.--'}
                        </span>

                        <span className="min-w-0 flex-1 break-words leading-snug">
                          {line.text}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      <footer className="shrink-0 space-y-2.5 border-t border-slate-200/85 bg-slate-100/85 px-4 py-3 dark:border-[#2b2b2b] dark:bg-[#181818]">
        <div
          role="group"
          aria-label="Offset de sincronización"
          className="space-y-2 rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-2 dark:border-[#2b2b2b] dark:bg-[#141414]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                title="Positivo adelanta la letra; negativo la retrasa"
                className="text-[10.5px] font-medium text-slate-600 dark:text-[#8c8c8c]"
              >
                Offset
              </span>
              <button
                type="button"
                onClick={() => onSyncOffsetChange(0)}
                title="Restablecer offset a 0.0s"
                aria-label={`Offset actual ${formatOffsetLabel(syncOffset)}. Clic para restablecer a 0.0s`}
                className={[
                  'min-w-[3.4rem] cursor-pointer rounded-md px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold tabular-nums transition-colors duration-150',
                  Math.abs(syncOffset) >= 0.05
                    ? 'bg-sky-500/14 text-sky-700 hover:bg-sky-500/22 dark:bg-sky-500/18 dark:text-sky-300 dark:hover:bg-sky-500/28'
                    : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/70 dark:bg-[#1f1f1f] dark:text-[#d4d4d4] dark:hover:bg-[#2a2d2e]',
                ].join(' ')}
              >
                {formatOffsetLabel(syncOffset)}
              </button>
            </div>

            <button
              type="button"
              onClick={handleSnapFirstLineHere}
              disabled={!firstLyricLine}
              title={
                firstLyricLine
                  ? `Ajusta el offset para que la línea 1 (${formatSyncTime(firstLyricLine.time)}) empiece en ${formatSyncTime(currentTime)}`
                  : 'No hay letra cargada'
              }
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-sky-600/30 bg-sky-500/10 px-2 py-0.5 text-[10.5px] font-medium text-sky-800 transition-[background-color,border-color,color,transform] duration-150 hover:border-sky-600/50 hover:bg-sky-500/18 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-sky-400/30 dark:bg-sky-500/14 dark:text-sky-200 dark:hover:border-sky-400/50 dark:hover:bg-sky-500/24 dark:focus-visible:ring-sky-400/70"
            >
              <LocateFixed className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Fijar línea 1 aquí</span>
            </button>
          </div>

          <div className="grid grid-cols-8 gap-1">
            {OFFSET_STEP_BUTTONS.map((step) => {
              const isNegative = step.delta < 0
              const isFine = Math.abs(step.delta) === 0.1
              const isLarge = Math.abs(step.delta) >= 1
              const isDisabled = isNegative
                ? syncOffset <= MIN_SYNC_OFFSET_SECONDS
                : syncOffset >= MAX_SYNC_OFFSET_SECONDS

              return (
                <button
                  key={step.label}
                  type="button"
                  onClick={() =>
                    onSyncOffsetChange(clampSyncOffset(syncOffset + step.delta))
                  }
                  disabled={isDisabled}
                  aria-label={step.ariaLabel}
                  title={step.title}
                  className={[
                    'cursor-pointer rounded-md py-1 font-mono text-[10px] tabular-nums transition-[background-color,color,transform] duration-150 active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:focus-visible:ring-sky-400/70',
                    isLarge
                      ? 'bg-slate-100/90 font-semibold text-slate-700 hover:bg-slate-200/80 hover:text-slate-950 dark:bg-[#1e1e1e] dark:text-[#c7c7c7] dark:hover:bg-[#2a2d2e] dark:hover:text-white'
                      : isFine
                        ? 'font-semibold text-slate-700 hover:bg-slate-200/75 hover:text-slate-950 dark:text-[#d4d4d4] dark:hover:bg-[#2a2d2e] dark:hover:text-white'
                        : 'font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-[#9a9a9a] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5]',
                  ].join(' ')}
                >
                  {step.label}
                </button>
              )
            })}
          </div>
        </div>

        {statusMessage && activeTab === 'sync' && (
          <p
            role="status"
            className="animate-status-enter text-center text-[11px] font-medium text-sky-700 dark:text-sky-300"
          >
            {statusMessage}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleApply}
            disabled={!hasMarkedLines}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-600/30 bg-sky-500/12 px-2.5 py-2 text-xs font-medium text-sky-800 transition-[background-color,border-color,color,transform] duration-150 hover:border-sky-600/50 hover:bg-sky-500/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-sky-400/30 dark:bg-sky-500/12 dark:text-sky-200 dark:hover:border-sky-400/50 dark:hover:bg-sky-500/22 dark:focus-visible:ring-sky-400/70"
          >
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Aplicar</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!hasMarkedLines}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 transition-[background-color,border-color,color,transform] duration-150 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-[#333333] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:border-[#444444] dark:hover:bg-[#2a2d2e] dark:hover:text-white dark:focus-visible:ring-sky-400/70"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Descargar .lrc</span>
          </button>
        </div>
      </footer>
    </aside>
  )
}

export default SyncEditor
