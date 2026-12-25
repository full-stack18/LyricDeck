import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  ChevronUp,
  Download,
  FileCode2,
  ImageDown,
  Languages,
  Terminal,
  Upload,
  X,
} from 'lucide-react'
import {
  CURSOR_STYLES,
  getCursorStyle,
  type CursorStyle,
  type CursorStyleId,
} from '../config/cursorStyles'
import {
  EDITOR_LANGUAGES,
  getEditorLanguage,
  toSlugFilename,
  type EditorLanguage,
  type EditorLanguageId,
  type LanguageToken,
} from '../config/editorLanguages'
import {
  getEditorTheme,
  type EditorTheme,
  type EditorThemeId,
} from '../config/editorThemes'
import type { ParsedLrc } from '../utils/lrcParser'
import {
  getTabDisplayTitle,
  getTabModifiedReasons,
  type SessionTab,
} from '../utils/sessionTabs'
import {
  executeTerminalCommand,
  type TerminalLineKind,
} from '../utils/terminalCommands'
import { countValidTranslations } from '../utils/translations'
import { getTypewriterState } from '../utils/typewriter'
import { MatrixRainCanvas } from './MatrixRainCanvas'

export type LyricsStageMode = 'ide' | 'terminal'
type IdePanelTab = 'problems' | 'output' | 'terminal'

interface TerminalEntry {
  id: number
  kind: TerminalLineKind
  text: string
}

const SHOW_SHELL_STORAGE_KEY = 'lyricdeck-show-shell'

function loadShowShell(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SHOW_SHELL_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function saveShowShell(show: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      SHOW_SHELL_STORAGE_KEY,
      show ? 'true' : 'false',
    )
  } catch {
    // Ignore storage access errors
  }
}

const INITIAL_TERMINAL_ENTRIES: readonly TerminalEntry[] = [
  {
    id: 0,
    kind: 'info',
    text: 'Shell lista · Escribe "help" para ver comandos.',
  },
]

export interface DemoClockState {
  startMs: number
  offset: number
}

export interface LyricsStageProps {
  lyrics: ParsedLrc
  activeIndex: number
  currentTime: number
  syncOffset?: number
  mode: LyricsStageMode
  isPlaying?: boolean
  isDemo?: boolean
  audioRef?: RefObject<HTMLAudioElement | null>
  demoClockRef?: RefObject<DemoClockState | null>
  onLineClick?: (time: number) => void
  fillHeight?: boolean
  editorTheme?: EditorTheme
  onSelectEditorTheme?: (id: EditorThemeId) => void
  editorLanguage?: EditorLanguage
  onSelectLanguage?: (id: EditorLanguageId) => void
  cursorStyle?: CursorStyle
  onSelectCursorStyle?: (id: CursorStyleId) => void
  translations?: readonly string[]
  showTranslation?: boolean
  onToggleShowTranslation?: () => void
  onSetShowTranslation?: (show: boolean) => void
  onOpenTranslationEditor?: () => void
  onPlay?: () => boolean | void
  onPause?: () => boolean | void
  onTogglePlay?: () => boolean | void
  onSetSyncOffset?: (offset: number) => void
  onOpenPoster?: () => void
  onExportSession?: () => void
  onImportSessionFile?: (file: File) => void
  tabs?: readonly SessionTab[]
  activeTabId?: string
  onSelectTab?: (tabId: string) => void
  onCloseTab?: (tabId: string) => void
  compactChrome?: boolean
}

function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReduced(event.matches)
    }
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  return prefersReduced
}

function formatLineTime(seconds: number): string {
  const safe = Math.max(0, seconds)
  const mins = Math.floor(safe / 60)
  const secs = Math.floor(safe % 60)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function getTokenStyle(kind: LanguageToken['kind']): CSSProperties | undefined {
  switch (kind) {
    case 'keyword':
      return { color: 'var(--editor-keyword)', fontWeight: 500 }
    case 'identifier':
      return { color: 'var(--editor-identifier)' }
    case 'operator':
      return { color: 'var(--editor-operator)' }
    case 'bracket':
      return { color: 'var(--editor-bracket)' }
    default:
      return undefined
  }
}

function renderTokens(tokens: readonly LanguageToken[]) {
  return tokens.map((token, idx) => (
    <span key={`${idx}-${token.text}`} style={getTokenStyle(token.kind)}>
      {token.text}
    </span>
  ))
}

function MacWindowDots() {
  return (
    <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
      <span className="window-dot h-2.5 w-2.5 rounded-full bg-[#ff5f57]/75 ring-1 ring-inset ring-rose-600/20 group-hover/window:bg-[#ff5f57] dark:bg-[#ff5f57]/55 dark:ring-rose-300/15 dark:group-hover/window:bg-[#ff5f57]" />
      <span className="window-dot h-2.5 w-2.5 rounded-full bg-[#febc2e]/80 ring-1 ring-inset ring-amber-600/20 group-hover/window:bg-[#febc2e] dark:bg-[#febc2e]/55 dark:ring-amber-300/15 dark:group-hover/window:bg-[#febc2e]" />
      <span className="window-dot h-2.5 w-2.5 rounded-full bg-[#28c840]/75 ring-1 ring-inset ring-emerald-600/20 group-hover/window:bg-[#28c840] dark:bg-[#28c840]/55 dark:ring-emerald-300/15 dark:group-hover/window:bg-[#28c840]" />
    </div>
  )
}

interface StatusBarPickerOption<T extends string> {
  id: T
  label: string
  meta?: string
  prefix?: string
}

interface StatusBarPickerProps<T extends string> {
  label: string
  ariaLabel: string
  options: readonly StatusBarPickerOption<T>[]
  selectedId: T
  triggerContent: React.ReactNode
  onSelect: (id: T) => void
  align?: 'left' | 'right'
  themeStyle: CSSProperties
  editorThemeId: EditorThemeId
}

interface PopoverPosition {
  left: number
  top?: number
  bottom?: number
  maxHeight: number
}

function StatusBarPicker<T extends string>({
  label,
  ariaLabel,
  options,
  selectedId,
  triggerContent,
  onSelect,
  align = 'left',
  themeStyle,
  editorThemeId,
}: StatusBarPickerProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [popoverPos, setPopoverPos] = useState<PopoverPosition | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)

  const closePopover = useCallback(() => {
    setIsOpen(false)
    setPopoverPos(null)
  }, [])

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight

    if (rect.right < 0 || rect.left > vw || rect.bottom < 0 || rect.top > vh) {
      closePopover()
      return
    }

    const edgeGap = 8
    const triggerGap = 6
    const menuWidth = popoverRef.current?.offsetWidth || 168
    const menuHeight = popoverRef.current?.offsetHeight || 220

    const rawLeft = align === 'right' ? rect.right - menuWidth : rect.left
    const maxLeft = Math.max(edgeGap, vw - menuWidth - edgeGap)
    const left = Math.min(Math.max(edgeGap, rawLeft), maxLeft)

    const spaceAbove = Math.max(0, rect.top - triggerGap - edgeGap)
    const spaceBelow = Math.max(0, vh - rect.bottom - triggerGap - edgeGap)
    const capHeight = Math.max(120, Math.round(vh * 0.6))

    if (spaceAbove < Math.min(menuHeight, 140) && spaceBelow > spaceAbove) {
      setPopoverPos({
        left,
        top: Math.max(edgeGap, rect.bottom + triggerGap),
        maxHeight: Math.max(88, Math.min(capHeight, spaceBelow)),
      })
    } else {
      setPopoverPos({
        left,
        bottom: Math.max(edgeGap, vh - rect.top + triggerGap),
        maxHeight: Math.max(88, Math.min(capHeight, spaceAbove)),
      })
    }
  }, [align, closePopover])

  useLayoutEffect(() => {
    if (!isOpen) return
    updatePopoverPosition()
  }, [isOpen, updatePopoverPosition])

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (triggerRef.current?.contains(target)) return
      if (popoverRef.current?.contains(target)) return
      closePopover()
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closePopover()
        triggerRef.current?.focus()
      }
    }

    const handleViewportChange = () => {
      updatePopoverPosition()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleViewportChange, true)
    }
  }, [closePopover, isOpen, updatePopoverPosition])

  const openUpward = popoverPos?.top === undefined

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (isOpen) {
            closePopover()
          } else {
            setIsOpen(true)
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        title={ariaLabel}
        className="editor-control-focus inline-flex h-5 cursor-pointer items-center gap-1 rounded px-1.5 text-[10.5px] transition-colors duration-150 ease-[var(--ease-out)] hover:bg-black/8 dark:hover:bg-white/10"
        style={{ color: 'var(--editor-text-secondary)' }}
      >
        {triggerContent}
        <ChevronUp
          className={[
            'h-3 w-3 shrink-0 transition-transform duration-150 ease-[var(--ease-out)]',
            isOpen ? 'rotate-180' : 'rotate-0',
          ].join(' ')}
          style={{ color: 'var(--editor-text-muted)' }}
          aria-hidden="true"
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-editor-theme={editorThemeId}
            style={{
              ...themeStyle,
              position: 'fixed',
              left: popoverPos?.left ?? 0,
              top: popoverPos?.top,
              bottom: popoverPos?.bottom,
              maxHeight: popoverPos?.maxHeight ?? '60dvh',
              visibility: popoverPos ? 'visible' : 'hidden',
              backgroundColor: 'var(--editor-panel-bg)',
              borderColor: 'var(--editor-border)',
              color: 'var(--editor-text)',
              transformOrigin: openUpward
                ? align === 'right'
                  ? 'bottom right'
                  : 'bottom left'
                : align === 'right'
                  ? 'top right'
                  : 'top left',
            }}
            className="lyrics-scroll mono-code fixed z-[80] max-h-[60dvh] min-w-[10.5rem] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border p-1 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            <div
              className="px-2 pt-1 pb-1 text-[9.5px] font-semibold tracking-[0.06em] uppercase"
              style={{ color: 'var(--editor-text-muted)' }}
            >
              {label}
            </div>
            <ul role="listbox" aria-label={label} className="space-y-0.5">
              {options.map((option) => {
                const selected = option.id === selectedId
                return (
                  <li key={option.id} role="none">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelect(option.id)
                        closePopover()
                        triggerRef.current?.focus()
                      }}
                      className="editor-control-focus flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] transition-colors duration-120 hover:bg-black/6 dark:hover:bg-white/8"
                      style={{
                        backgroundColor: selected
                          ? 'var(--editor-active-row-bg)'
                          : undefined,
                        color: selected
                          ? 'var(--editor-tab-active-fg)'
                          : 'var(--editor-text-secondary)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {option.prefix && (
                          <span
                            aria-hidden="true"
                            className="w-3 shrink-0 text-center font-bold"
                            style={{ color: 'var(--editor-cursor)' }}
                          >
                            {option.prefix}
                          </span>
                        )}
                        <span className="truncate font-medium">{option.label}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {option.meta && (
                          <span
                            className="text-[10px]"
                            style={{ color: 'var(--editor-text-muted)' }}
                          >
                            {option.meta}
                          </span>
                        )}
                        {selected && (
                          <Check
                            className="h-3 w-3 shrink-0"
                            style={{ color: 'var(--editor-tab-accent)' }}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>,
          document.body,
        )}
    </div>
  )
}

interface LiveTypedLineProps {
  fullText: string
  lineStart: number
  nextLineStart: number | undefined
  currentTime: number
  syncOffset: number
  isPlaying: boolean
  isDemo: boolean
  prefersReducedMotion: boolean
  audioRef?: RefObject<HTMLAudioElement | null>
  demoClockRef?: RefObject<DemoClockState | null>
  showCursor?: boolean
  cursorClassName: string
}

function LiveTypedLine({
  fullText,
  lineStart,
  nextLineStart,
  currentTime,
  syncOffset,
  isPlaying,
  isDemo,
  prefersReducedMotion,
  audioRef,
  demoClockRef,
  showCursor = true,
  cursorClassName,
}: LiveTypedLineProps) {
  const visibleSpanRef = useRef<HTMLSpanElement | null>(null)
  const currentTimeRef = useRef(currentTime)
  const syncOffsetRef = useRef(syncOffset)

  useEffect(() => {
    currentTimeRef.current = currentTime
  }, [currentTime])

  useEffect(() => {
    syncOffsetRef.current = syncOffset
  }, [syncOffset])

  const initialVisibleText = useMemo(
    () =>
      getTypewriterState(
        fullText,
        lineStart,
        nextLineStart,
        currentTime + syncOffset,
        prefersReducedMotion,
      ).visibleText,
    // Snapshot once per mounted line; live updates are written directly via visibleSpanRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fullText, lineStart, nextLineStart, prefersReducedMotion],
  )

  useEffect(() => {
    const span = visibleSpanRef.current
    if (!span) return

    let lastText = span.textContent ?? ''

    const applyText = (time: number) => {
      const nextText = getTypewriterState(
        fullText,
        lineStart,
        nextLineStart,
        time,
        prefersReducedMotion,
      ).visibleText
      if (nextText !== lastText) {
        span.textContent = nextText
        lastText = nextText
      }
    }

    const readLiveTime = (): number => {
      let baseTime = currentTimeRef.current
      if (!isDemo && audioRef?.current) {
        baseTime = audioRef.current.currentTime
      } else if (isDemo && demoClockRef?.current) {
        const elapsed = (performance.now() - demoClockRef.current.startMs) / 1000
        baseTime = demoClockRef.current.offset + elapsed
      }
      return baseTime + syncOffsetRef.current
    }

    applyText(readLiveTime())

    if (!isPlaying || prefersReducedMotion) {
      return
    }

    let rafId = 0
    const tick = () => {
      applyText(readLiveTime())
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [
    fullText,
    lineStart,
    nextLineStart,
    syncOffset,
    isPlaying,
    isDemo,
    prefersReducedMotion,
    audioRef,
    demoClockRef,
  ])

  useEffect(() => {
    if (isPlaying && !prefersReducedMotion) return
    const span = visibleSpanRef.current
    if (!span) return
    const nextText = getTypewriterState(
      fullText,
      lineStart,
      nextLineStart,
      currentTime + syncOffset,
      prefersReducedMotion,
    ).visibleText
    if (span.textContent !== nextText) {
      span.textContent = nextText
    }
  }, [
    fullText,
    lineStart,
    nextLineStart,
    currentTime,
    syncOffset,
    isPlaying,
    prefersReducedMotion,
  ])

  return (
    <>
      <span className="sr-only">{fullText}</span>
      <span aria-hidden="true">
        <span ref={visibleSpanRef}>{initialVisibleText}</span>
        {showCursor && <span className={cursorClassName} />}
      </span>
    </>
  )
}

export function LyricsStage({
  lyrics,
  activeIndex,
  currentTime,
  syncOffset = 0,
  mode,
  isPlaying = false,
  isDemo = true,
  audioRef,
  demoClockRef,
  onLineClick,
  fillHeight = false,
  editorTheme,
  onSelectEditorTheme,
  editorLanguage,
  onSelectLanguage,
  cursorStyle,
  onSelectCursorStyle,
  translations = [],
  showTranslation = false,
  onToggleShowTranslation,
  onSetShowTranslation,
  onOpenTranslationEditor,
  onPlay,
  onPause,
  onTogglePlay,
  onSetSyncOffset,
  onOpenPoster,
  onExportSession,
  onImportSessionFile,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  compactChrome = false,
}: LyricsStageProps) {
  const activeTheme = editorTheme ?? getEditorTheme('dark-modern', 'dark')
  const activeLanguage = editorLanguage ?? getEditorLanguage('typescript')
  const activeCursor = cursorStyle ?? getCursorStyle('block')
  const themeStyle = activeTheme.cssVars as unknown as CSSProperties
  const showMatrixRain = Boolean(activeTheme.hasRainEffect)

  const editorContainerRef = useRef<HTMLDivElement | null>(null)
  const outputContainerRef = useRef<HTMLDivElement | null>(null)
  const activeEditorLineRef = useRef<HTMLButtonElement | null>(null)
  const activeTabBtnRef = useRef<HTMLDivElement | null>(null)
  const terminalInputRef = useRef<HTMLInputElement | null>(null)
  const shellLogRef = useRef<HTMLDivElement | null>(null)
  const shouldFocusShellRef = useRef(false)
  const sessionImportInputRef = useRef<HTMLInputElement | null>(null)
  const terminalEntryIdRef = useRef(1)
  const commandDraftRef = useRef('')
  const prefersReducedMotion = usePrefersReducedMotion()
  const [panelTab, setPanelTab] = useState<IdePanelTab>('output')
  const [showShell, setShowShell] = useState<boolean>(loadShowShell)
  const prevShowShellRef = useRef(showShell)
  const prevPanelTabRef = useRef(panelTab)
  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>(() => [
    ...INITIAL_TERMINAL_ENTRIES,
  ])
  const [terminalInput, setTerminalInput] = useState('')
  const [commandHistory, setCommandHistory] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState<number | null>(null)

  const updateShowShell = (next: boolean) => {
    setShowShell(next)
    saveShowShell(next)
  }

  const filename = toSlugFilename(lyrics.title, activeLanguage.extension)
  const displayTitle =
    lyrics.title?.trim() || filename.slice(0, -activeLanguage.extension.length)
  const hasLines = lyrics.lines.length > 0
  const activeLine = activeIndex >= 0 ? lyrics.lines[activeIndex] : undefined
  const nextLine = activeIndex >= 0 ? lyrics.lines[activeIndex + 1] : undefined
  const totalEditorLines = lyrics.lines.length + 2
  const lineCounterWidth = Math.max(2, String(totalEditorLines).length)
  const validTranslationCount = useMemo(
    () => countValidTranslations(translations),
    [translations],
  )

  const pastLines = useMemo(() => {
    if (activeIndex <= 0) return []
    return lyrics.lines.slice(0, activeIndex)
  }, [lyrics.lines, activeIndex])

  useEffect(() => {
    if (mode !== 'ide') return
    const element = activeEditorLineRef.current
    const container = editorContainerRef.current
    if (!element || !container) return

    const containerRect = container.getBoundingClientRect()
    const elementRect = element.getBoundingClientRect()
    const currentOffset = elementRect.top - containerRect.top
    const targetScrollTop =
      container.scrollTop +
      currentOffset -
      container.clientHeight / 2 +
      elementRect.height / 2

    container.scrollTo({
      top: Math.max(0, targetScrollTop),
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }, [activeIndex, mode, prefersReducedMotion])

  useEffect(() => {
    const shellClosed = prevShowShellRef.current && !showShell
    const panelTabChanged = prevPanelTabRef.current !== panelTab
    prevShowShellRef.current = showShell
    prevPanelTabRef.current = panelTab

    if (mode === 'ide' && (shellClosed || panelTabChanged)) {
      const rafId = window.requestAnimationFrame(() => {
        const container = outputContainerRef.current
        if (!container) return

        const clampElementScroll = (el: HTMLElement | null): number => {
          if (!el) return 0
          const maxTop = Math.max(0, el.scrollHeight - el.clientHeight)
          const clamped = Math.min(Math.max(0, el.scrollTop), maxTop)
          if (el.scrollTop !== clamped) {
            el.scrollTo({ top: clamped, behavior: 'instant' })
          }
          return maxTop
        }

        const parent = container.parentElement
        if (parent) {
          void parent.offsetHeight
          clampElementScroll(parent)
        }

        void container.offsetHeight
        const maxScrollTop = clampElementScroll(container)

        if (panelTab === 'problems') {
          if (container.scrollTop !== 0) {
            container.scrollTo({ top: 0, behavior: 'instant' })
          }
          return
        }

        if (maxScrollTop <= 1) {
          if (container.scrollTop !== 0) {
            container.scrollTo({ top: 0, behavior: 'instant' })
          }
          return
        }

        container.scrollTo({
          top: maxScrollTop,
          behavior:
            shellClosed || prefersReducedMotion ? 'instant' : 'smooth',
        })
      })

      return () => window.cancelAnimationFrame(rafId)
    }

    const container = outputContainerRef.current
    if (!container) return
    if (mode === 'ide' && panelTab !== 'output' && panelTab !== 'terminal') return

    const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight)
    if (maxScrollTop <= 1) {
      if (container.scrollTop !== 0) {
        container.scrollTo({ top: 0, behavior: 'instant' })
      }
      return
    }

    container.scrollTo({
      top: maxScrollTop,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }, [activeIndex, mode, panelTab, prefersReducedMotion, showShell])

  useEffect(() => {
    if (mode !== 'ide' || panelTab !== 'terminal' || compactChrome || !showShell) {
      return
    }
    const logContainer = shellLogRef.current
    if (logContainer) {
      logContainer.scrollTop = logContainer.scrollHeight
    }
    if (shouldFocusShellRef.current) {
      shouldFocusShellRef.current = false
      terminalInputRef.current?.focus()
    }
  }, [compactChrome, mode, panelTab, showShell, terminalEntries])

  const handleImportFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file && onImportSessionFile) {
      onImportSessionFile(file)
    }
  }

  const runTerminalCommand = (raw: string) => {
    const trimmed = raw.trim()
    setTerminalInput('')
    setHistoryIndex(null)
    commandDraftRef.current = ''

    if (!trimmed) return

    setCommandHistory((prev) =>
      prev[prev.length - 1] === trimmed ? prev : [...prev.slice(-49), trimmed],
    )

    const result = executeTerminalCommand(trimmed, {
      isPlaying,
      syncOffset,
      showTranslation,
      activeThemeId: activeTheme.id,
      activeLanguageId: activeLanguage.id,
      onPlay,
      onPause,
      onTogglePlay,
      onSetTheme: onSelectEditorTheme,
      onSetLanguage: onSelectLanguage,
      onSetOffset: onSetSyncOffset,
      onSetShowTranslation,
    })

    if (result.clear) {
      setTerminalEntries([])
      return
    }

    const commandEntry: TerminalEntry = {
      id: terminalEntryIdRef.current++,
      kind: 'command',
      text: trimmed,
    }
    const outputEntries: TerminalEntry[] = result.outputs.map((output) => ({
      id: terminalEntryIdRef.current++,
      kind: output.kind,
      text: output.text,
    }))

    setTerminalEntries((prev) => [...prev.slice(-140), commandEntry, ...outputEntries])
  }

  const handleTerminalKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation()
    event.nativeEvent.stopPropagation()

    if (event.key === 'Enter') {
      event.preventDefault()
      runTerminalCommand(terminalInput)
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (commandHistory.length === 0) return
      if (historyIndex === null) {
        commandDraftRef.current = terminalInput
        const nextIdx = commandHistory.length - 1
        setHistoryIndex(nextIdx)
        setTerminalInput(commandHistory[nextIdx] ?? '')
      } else if (historyIndex > 0) {
        const nextIdx = historyIndex - 1
        setHistoryIndex(nextIdx)
        setTerminalInput(commandHistory[nextIdx] ?? '')
      }
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (historyIndex === null) return
      if (historyIndex < commandHistory.length - 1) {
        const nextIdx = historyIndex + 1
        setHistoryIndex(nextIdx)
        setTerminalInput(commandHistory[nextIdx] ?? '')
      } else {
        setHistoryIndex(null)
        setTerminalInput(commandDraftRef.current)
      }
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      event.currentTarget.blur()
    }
  }

  const getTerminalLineColor = (kind: TerminalLineKind): string => {
    switch (kind) {
      case 'success':
        return 'var(--editor-output-status)'
      case 'warning':
        return '#f59e0b'
      case 'error':
        return '#f87171'
      case 'command':
        return 'var(--editor-output-active)'
      default:
        return 'var(--editor-text-secondary)'
    }
  }

  const renderHeaderActions = () => {
    if (compactChrome || (!onOpenPoster && !onExportSession && !onImportSessionFile)) {
      return null
    }

    return (
      <div
        className="mono-code flex shrink-0 items-center gap-1 border-l px-2 sm:px-2.5"
        style={{ borderColor: 'var(--editor-border-subtle)' }}
      >
        {onImportSessionFile && (
          <input
            ref={sessionImportInputRef}
            type="file"
            accept=".json,.lyricdeck.json,application/json"
            onChange={handleImportFileChange}
            className="sr-only"
            tabIndex={-1}
            aria-label="Importar archivo de sesión LyricDeck"
          />
        )}

        {onOpenPoster && (
          <button
            type="button"
            onClick={onOpenPoster}
            aria-label="Crear poster PNG para compartir"
            title="Poster PNG · Share Lyric"
            className="editor-control-focus inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10.5px] font-medium transition-[background-color,color,transform] duration-140 ease-[var(--ease-out)] hover:bg-black/8 active:scale-[0.95] dark:hover:bg-white/10"
            style={{ color: 'var(--editor-text-secondary)' }}
          >
            <ImageDown
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--editor-output-prompt)' }}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Poster</span>
          </button>
        )}

        {onExportSession && (
          <button
            type="button"
            onClick={onExportSession}
            aria-label="Exportar sesión (.lyricdeck.json)"
            title="Exportar sesión (.lyricdeck.json)"
            className="editor-control-focus inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10.5px] font-medium transition-[background-color,color,transform] duration-140 ease-[var(--ease-out)] hover:bg-black/8 active:scale-[0.95] dark:hover:bg-white/10"
            style={{ color: 'var(--editor-text-muted)' }}
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">Exportar</span>
          </button>
        )}

        {onImportSessionFile && (
          <button
            type="button"
            onClick={() => sessionImportInputRef.current?.click()}
            aria-label="Importar sesión (.lyricdeck.json)"
            title="Importar sesión (.lyricdeck.json)"
            className="editor-control-focus inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10.5px] font-medium transition-[background-color,color,transform] duration-140 ease-[var(--ease-out)] hover:bg-black/8 active:scale-[0.95] dark:hover:bg-white/10"
            style={{ color: 'var(--editor-text-muted)' }}
          >
            <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">Importar</span>
          </button>
        )}
      </div>
    )
  }

  const getTerminalBorderColor = (kind: TerminalLineKind): string => {
    switch (kind) {
      case 'success':
        return 'color-mix(in srgb, var(--editor-output-status) 48%, transparent)'
      case 'warning':
        return 'rgba(245, 158, 11, 0.45)'
      case 'error':
        return 'rgba(248, 113, 113, 0.48)'
      default:
        return 'var(--editor-border-subtle)'
    }
  }

  const renderShellDock = () => (
    <div
      className="mono-code flex shrink-0 flex-col border-t px-3.5 pt-2 pb-1 text-[11.5px] leading-[1.45] sm:px-4"
      style={{
        backgroundColor: 'var(--editor-bg)',
        borderColor: 'var(--editor-border)',
      }}
      onClick={(event) => {
        const target = event.target instanceof HTMLElement ? event.target : null
        if (target?.closest('button')) return
        const selection = window.getSelection?.()?.toString()
        if (!selection) {
          terminalInputRef.current?.focus()
        }
      }}
    >
      <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 text-[10px] font-medium tracking-[0.06em] uppercase select-none"
          style={{ color: 'var(--editor-text-muted)' }}
        >
          <span
            aria-hidden="true"
            className="font-semibold"
            style={{ color: 'var(--editor-output-prompt)' }}
          >
            &gt;_
          </span>
          <span>Shell</span>
        </span>

        <button
          type="button"
          onClick={() => {
            shouldFocusShellRef.current = false
            terminalInputRef.current?.blur()
            updateShowShell(false)
          }}
          aria-label="Ocultar consola de comandos"
          title="Ocultar shell"
          className="editor-control-focus inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded opacity-65 transition-[background-color,color,opacity,transform] duration-140 ease-[var(--ease-out)] hover:bg-black/10 hover:opacity-100 active:scale-[0.92] dark:hover:bg-white/12"
          style={{ color: 'var(--editor-text-muted)' }}
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      {terminalEntries.length > 0 && (
        <div
          ref={shellLogRef}
          className="lyrics-scroll mb-1.5 max-h-[4.75rem] space-y-1 overflow-y-auto pr-1"
        >
          {terminalEntries.map((entry) =>
            entry.kind === 'command' ? (
              <div
                key={entry.id}
                className="flex items-start gap-1.5 text-[11.5px] leading-[1.4]"
              >
                <span
                  className="shrink-0 font-semibold select-none"
                  style={{ color: 'var(--editor-output-prompt)' }}
                >
                  lyricdeck&gt;
                </span>
                <span
                  className="min-w-0 break-words"
                  style={{ color: 'var(--editor-output-active)' }}
                >
                  {entry.text}
                </span>
              </div>
            ) : (
              <pre
                key={entry.id}
                className="mono-code m-0 border-l-2 py-0.5 pl-2 whitespace-pre-wrap break-words text-[11px] leading-[1.42]"
                style={{
                  color: getTerminalLineColor(entry.kind),
                  borderColor: getTerminalBorderColor(entry.kind),
                }}
              >
                {entry.text}
              </pre>
            ),
          )}
        </div>
      )}

      <div className="flex shrink-0 cursor-text items-center gap-1.5 py-0.5">
        <label
          htmlFor="lyricdeck-terminal-input"
          className="shrink-0 font-semibold select-none"
          style={{ color: 'var(--editor-output-prompt)' }}
        >
          lyricdeck&gt;
        </label>
        <input
          ref={terminalInputRef}
          id="lyricdeck-terminal-input"
          type="text"
          value={terminalInput}
          onChange={(event) => setTerminalInput(event.currentTarget.value)}
          onKeyDown={handleTerminalKeyDown}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="help"
          aria-label="Consola interactiva de LyricDeck"
          className="mono-code min-w-0 flex-1 bg-transparent text-[11.5px] outline-none placeholder:opacity-40"
          style={{
            color: 'var(--editor-output-active)',
            caretColor: 'var(--editor-cursor)',
          }}
        />
      </div>
    </div>
  )

  useEffect(() => {
    activeTabBtnRef.current?.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }, [activeTabId, prefersReducedMotion])

  const languageOptions = useMemo(
    () =>
      EDITOR_LANGUAGES.map((lang) => ({
        id: lang.id,
        label: lang.name,
        meta: lang.extension,
      })),
    [],
  )

  const cursorOptions = useMemo(
    () =>
      CURSOR_STYLES.map((style) => ({
        id: style.id,
        label: style.name,
        prefix: style.glyph,
      })),
    [],
  )

  const renderStatusBar = () => (
    <footer
      className="ld-stage-status-bar mono-code flex h-7 shrink-0 items-center justify-between gap-2 border-t px-2.5 text-[10.5px] sm:px-3.5"
      style={{
        backgroundColor: 'var(--editor-header-bg)',
        borderColor: 'var(--editor-border)',
        color: 'var(--editor-text-muted)',
      }}
    >
      <div className="ld-stage-status-left flex min-w-0 items-center gap-1.5 sm:gap-2.5">
        {compactChrome || !onSelectLanguage ? (
          <span
            className="inline-flex shrink-0 items-center gap-1.5"
            style={{ color: 'var(--editor-text-secondary)' }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full transition-colors duration-200"
              style={{
                backgroundColor: activeLine
                  ? 'var(--editor-output-prompt)'
                  : 'var(--editor-line-num-past)',
              }}
              aria-hidden="true"
            />
            <span>{activeLanguage.name}</span>
          </span>
        ) : (
          <StatusBarPicker
            label="Lenguaje del editor"
            ariaLabel={`Lenguaje del editor: ${activeLanguage.name}`}
            options={languageOptions}
            selectedId={activeLanguage.id}
            onSelect={onSelectLanguage}
            align="left"
            themeStyle={themeStyle}
            editorThemeId={activeTheme.id}
            triggerContent={
              <>
                <span
                  className="h-1.5 w-1.5 rounded-full transition-colors duration-200"
                  style={{
                    backgroundColor: activeLine
                      ? 'var(--editor-output-prompt)'
                      : 'var(--editor-line-num-past)',
                  }}
                  aria-hidden="true"
                />
                <span>{activeLanguage.name}</span>
              </>
            }
          />
        )}

        {!compactChrome && onSelectCursorStyle && (
          <StatusBarPicker
            label="Cursor del typewriter"
            ariaLabel={`Estilo de cursor: ${activeCursor.name}`}
            options={cursorOptions}
            selectedId={activeCursor.id}
            onSelect={onSelectCursorStyle}
            align="left"
            themeStyle={themeStyle}
            editorThemeId={activeTheme.id}
            triggerContent={
              <>
                <span
                  aria-hidden="true"
                  className="font-bold"
                  style={{ color: 'var(--editor-cursor)' }}
                >
                  {activeCursor.glyph}
                </span>
                <span className="hidden sm:inline">{activeCursor.name}</span>
              </>
            }
          />
        )}

        {!compactChrome && onToggleShowTranslation && (
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={onToggleShowTranslation}
              aria-pressed={showTranslation}
              title={
                showTranslation
                  ? `Ocultar traducción (${activeLanguage.commentPrefix})`
                  : `Mostrar traducción (${activeLanguage.commentPrefix})`
              }
              className="editor-control-focus inline-flex h-5 cursor-pointer items-center gap-1 rounded px-1.5 text-[10.5px] transition-colors duration-150 ease-[var(--ease-out)] hover:bg-black/8 dark:hover:bg-white/10"
              style={{
                backgroundColor: showTranslation
                  ? 'var(--editor-badge-bg)'
                  : undefined,
                color: showTranslation
                  ? 'var(--editor-badge-fg)'
                  : 'var(--editor-text-muted)',
              }}
            >
              <span aria-hidden="true" className="font-semibold">
                {activeLanguage.commentPrefix}
              </span>
              <span className="hidden md:inline">Trad.</span>
            </button>

            {onOpenTranslationEditor && (
              <button
                type="button"
                onClick={onOpenTranslationEditor}
                aria-label="Cargar o editar traducción"
                title={
                  validTranslationCount > 0
                    ? `Editar traducción (${validTranslationCount} líneas)`
                    : 'Cargar o pegar traducción'
                }
                className="editor-control-focus inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded transition-colors duration-150 ease-[var(--ease-out)] hover:bg-black/8 dark:hover:bg-white/10"
                style={{
                  color:
                    validTranslationCount > 0
                      ? 'var(--editor-output-prompt)'
                      : 'var(--editor-text-muted)',
                }}
              >
                <Languages className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <span
          className="hidden lg:inline"
          style={{ color: 'var(--editor-line-num)' }}
        >
          UTF-8
        </span>
      </div>

      <div className="ld-stage-status-right flex shrink-0 items-center gap-2.5 tabular-nums sm:gap-3">
        {Math.abs(syncOffset) >= 0.05 && (
          <span
            title="Desfase de sincronización activo"
            className="rounded px-1.5 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: 'var(--editor-badge-bg)',
              color: 'var(--editor-badge-fg)',
            }}
          >
            {syncOffset > 0
              ? `+${syncOffset.toFixed(1)}s`
              : `${syncOffset.toFixed(1)}s`}
          </span>
        )}
        {mode === 'ide' && (
          <span>
            Ln{' '}
            {String(activeIndex >= 0 ? activeIndex + 2 : 1).padStart(
              lineCounterWidth,
              '0',
            )}{' '}
            / {String(totalEditorLines).padStart(lineCounterWidth, '0')}
          </span>
        )}
        {activeLine && (
          <span
            className="hidden font-medium sm:inline"
            style={{ color: 'var(--editor-output-prompt)' }}
          >
            {formatLineTime(activeLine.time)}
          </span>
        )}
      </div>
    </footer>
  )

  const renderHistoryList = (compact: boolean) => {
    if (pastLines.length === 0) return null
    return (
      <ul
        className={compact ? 'space-y-0.5 pt-0.5' : 'space-y-1 pt-1'}
        role="list"
      >
        {pastLines.map((line, index) => (
          <li key={`${line.time}-${index}`}>
            <button
              type="button"
              onClick={() => onLineClick?.(line.time)}
              className={[
                'editor-history-btn editor-control-focus group flex w-full items-start gap-2.5 py-0.5 text-left transition-colors duration-150 ease-[var(--ease-out)]',
                onLineClick ? 'cursor-pointer' : 'cursor-default',
              ].join(' ')}
              style={{ color: 'var(--editor-output-text)' }}
            >
              <span
                aria-hidden="true"
                className="editor-history-dot mt-[0.15em] w-3 shrink-0 select-none text-[11px] transition-colors"
                style={{ color: 'var(--editor-line-num-past)' }}
              >
                ·
              </span>
              <span className="min-w-0 flex-1">{line.text}</span>
            </button>
          </li>
        ))}
      </ul>
    )
  }

  const renderOutputFeed = (compact: boolean) => {
    if (!hasLines) {
      return (
        <p className="py-2 text-xs" style={{ color: 'var(--editor-text-muted)' }}>
          No hay líneas sincronizadas disponibles.
        </p>
      )
    }

    return (
      <div
        className={
          compact
            ? 'ld-stage-output-feed--compact space-y-1.5 text-[12.5px] leading-[1.6]'
            : 'ld-stage-output-feed--full space-y-2 text-[13.5px] leading-[1.65] sm:text-[14.5px]'
        }
      >
        <p
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]"
          style={{ color: 'var(--editor-text-muted)' }}
        >
          <span
            className="font-semibold"
            style={{ color: 'var(--editor-output-status)' }}
          >
            [Running]
          </span>
          <span style={{ color: 'var(--editor-text-secondary)' }}>
            lyricdeck --play &quot;{displayTitle}&quot;
          </span>
        </p>

        {renderHistoryList(compact)}

        {activeLine ? (
          <div
            aria-current="true"
            className={[
              'flex w-full items-start gap-2.5 pt-0.5 font-semibold',
              compact
                ? 'ld-stage-output-active--compact text-[13.5px] leading-[1.58] sm:text-[14.5px]'
                : 'ld-stage-output-active--full text-[16px] leading-[1.55] sm:text-[18.5px]',
            ].join(' ')}
            style={{ color: 'var(--editor-output-active)' }}
          >
            <span
              aria-hidden="true"
              className="mt-[0.22em] w-3 shrink-0 select-none text-xs font-bold"
              style={{ color: 'var(--editor-output-prompt)' }}
            >
              &gt;
            </span>
            <div className="min-w-0 flex-1">
              <span className="lyric-active-glow block tracking-[0.005em]">
                <LiveTypedLine
                  key={`${activeIndex}-${activeLine.time}-${activeLine.text}`}
                  fullText={activeLine.text}
                  lineStart={activeLine.time}
                  nextLineStart={nextLine?.time}
                  currentTime={currentTime}
                  syncOffset={syncOffset}
                  isPlaying={isPlaying}
                  isDemo={isDemo}
                  prefersReducedMotion={prefersReducedMotion}
                  audioRef={audioRef}
                  demoClockRef={demoClockRef}
                  showCursor
                  cursorClassName={activeCursor.className}
                />
              </span>
            </div>
          </div>
        ) : (
          <div
            className="flex items-baseline gap-2.5 pt-1"
            style={{ color: 'var(--editor-text-muted)' }}
          >
            <span
              aria-hidden="true"
              className="w-3 shrink-0 select-none text-xs font-bold"
              style={{ color: 'var(--editor-output-prompt)' }}
            >
              &gt;
            </span>
            <span className="text-[12.5px]">
              Esperando primera línea...
              <span aria-hidden="true" className={activeCursor.className} />
            </span>
          </div>
        )}
      </div>
    )
  }

  const renderTabsStrip = () => {
    const showMultipleTabs = !compactChrome && tabs && tabs.length > 0 && onSelectTab

    if (!showMultipleTabs) {
      return (
        <div
          className="ld-stage-file-tab mono-code relative -mb-px flex min-w-0 items-center gap-2 border-t-2 border-r border-b border-l px-3.5 py-2 text-[12px] sm:px-4"
          style={{
            backgroundColor: 'var(--editor-tab-active-bg)',
            color: 'var(--editor-tab-active-fg)',
            borderTopColor: 'var(--editor-tab-accent)',
            borderRightColor: 'var(--editor-border)',
            borderLeftColor: 'var(--editor-border-subtle)',
            borderBottomColor: 'var(--editor-tab-active-bg)',
          }}
        >
          <FileCode2
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'var(--editor-tab-accent)' }}
            aria-hidden="true"
          />
          <span className="ld-stage-file-tab-name truncate font-medium tracking-[0.005em]">
            {filename}
          </span>
        </div>
      )
    }

    return (
      <div
        role="tablist"
        aria-label="Pestañas de canciones en sesión"
        className="no-scrollbar flex min-w-0 flex-1 items-stretch overflow-x-auto"
      >
        {tabs.map((tab) => {
          const isSelected = tab.id === activeTabId
          const tabTitle = getTabDisplayTitle(tab)
          const tabFilename = toSlugFilename(tabTitle, activeLanguage.extension)
          const modifiedReasons = getTabModifiedReasons(tab)
          const isModified = modifiedReasons.length > 0
          const modifiedLabel = isModified
            ? `Modificado: ${modifiedReasons.join(' · ')}`
            : undefined
          const tabTooltip = modifiedLabel
            ? `${tabTitle} (${tabFilename}) — ${modifiedLabel}`
            : `${tabTitle} (${tabFilename})`

          return (
            <div
              key={tab.id}
              ref={isSelected ? activeTabBtnRef : null}
              role="presentation"
              className="group/tab mono-code relative -mb-px flex max-w-[15rem] shrink-0 items-center border-t-2 border-r border-b border-l text-[12px] transition-colors duration-150"
              style={{
                backgroundColor: isSelected
                  ? 'var(--editor-tab-active-bg)'
                  : 'transparent',
                color: isSelected
                  ? 'var(--editor-tab-active-fg)'
                  : 'var(--editor-text-muted)',
                borderTopColor: isSelected
                  ? 'var(--editor-tab-accent)'
                  : 'transparent',
                borderRightColor: 'var(--editor-border)',
                borderLeftColor: isSelected
                  ? 'var(--editor-border-subtle)'
                  : 'transparent',
                borderBottomColor: isSelected
                  ? 'var(--editor-tab-active-bg)'
                  : 'transparent',
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectTab(tab.id)}
                title={tabTooltip}
                className="ld-stage-tab-item editor-control-focus flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-2 pr-1.5 pl-3 text-left transition-colors duration-150 hover:opacity-100 sm:pl-3.5"
              >
                <FileCode2
                  className="h-3.5 w-3.5 shrink-0"
                  style={{
                    color: isSelected
                      ? 'var(--editor-tab-accent)'
                      : 'var(--editor-text-muted)',
                  }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium tracking-[0.005em]">
                  {tabFilename}
                </span>
                {isModified && (
                  <span
                    role="img"
                    aria-label={modifiedLabel}
                    title={modifiedLabel}
                    className="ml-0.5 shrink-0 text-[9px] leading-none select-none"
                    style={{ color: 'var(--editor-tab-accent)' }}
                  >
                    ●
                  </span>
                )}
              </button>

              {onCloseTab && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    onCloseTab(tab.id)
                  }}
                  aria-label={`Cerrar pestaña ${tabFilename}`}
                  title={`Cerrar ${tabFilename}`}
                  className={[
                    'editor-control-focus mr-1.5 inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded transition-[opacity,background-color,color] duration-150 hover:bg-black/10 dark:hover:bg-white/14',
                    isSelected
                      ? 'opacity-65 hover:opacity-100'
                      : 'opacity-0 group-hover/tab:opacity-75 focus-visible:opacity-100 hover:opacity-100',
                  ].join(' ')}
                  style={{ color: 'var(--editor-text-secondary)' }}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  if (mode === 'terminal') {
    return (
      <section
        key="terminal"
        aria-label="Letras en modo Terminal"
        style={themeStyle}
        data-editor-theme={activeTheme.id}
        className={[
          'ld-stage-window group/window editor-themed-window animate-stage-enter w-full overflow-hidden rounded-[20px]',
          fillHeight ? 'flex min-h-0 flex-1 flex-col' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <header
          className="ld-stage-terminal-header mono-code flex shrink-0 items-center justify-between gap-3 border-b px-3.5 py-2.5 text-xs sm:px-4"
          style={{
            backgroundColor: 'var(--editor-header-bg)',
            borderColor: 'var(--editor-border)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <MacWindowDots />

            <div
              className="flex min-w-0 items-center gap-1.5"
              style={{ color: 'var(--editor-text-secondary)' }}
            >
              <Terminal
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--editor-tab-accent)' }}
                aria-hidden="true"
              />
              <span
                className="shrink-0 font-semibold"
                style={{ color: 'var(--editor-output-status)' }}
              >
                [Running]
              </span>
              <span className="truncate font-medium tracking-[0.005em]">
                lyricdeck --play &quot;{displayTitle}&quot;
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {lyrics.artist && (
              <span
                className="hidden shrink-0 truncate pl-2 text-[11px] md:inline"
                style={{ color: 'var(--editor-text-muted)' }}
              >
                {lyrics.artist}
              </span>
            )}
            {renderHeaderActions()}
          </div>
        </header>

        <div
          className={[
            'relative overflow-hidden',
            fillHeight
              ? 'flex min-h-0 flex-1 flex-col'
              : 'h-[50vh] max-h-[30rem] min-h-[20rem]',
          ].join(' ')}
          style={{ backgroundColor: 'var(--editor-bg)' }}
        >
          {showMatrixRain && (
            <MatrixRainCanvas prefersReducedMotion={prefersReducedMotion} />
          )}
          <div
            ref={outputContainerRef}
            className="ld-stage-terminal-scroll lyrics-scroll lyrics-output-mask mono-code relative z-10 flex h-full min-h-0 flex-1 flex-col justify-end overflow-y-auto px-4 py-6 sm:px-6 sm:py-8"
          >
            <div className="mt-auto">{renderOutputFeed(false)}</div>
          </div>
        </div>

        {renderStatusBar()}
      </section>
    )
  }

  return (
    <section
      key="ide"
      aria-label="Letras en modo IDE"
      style={themeStyle}
      data-editor-theme={activeTheme.id}
      className={[
        'ld-stage-window group/window editor-themed-window animate-stage-enter flex w-full flex-col overflow-hidden rounded-[20px]',
        fillHeight ? 'min-h-0 flex-1' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <header
        className="ld-stage-header flex shrink-0 items-stretch justify-between border-b"
        style={{
          backgroundColor: 'var(--editor-header-bg)',
          borderColor: 'var(--editor-border)',
        }}
      >
        <div className="ld-stage-header-left flex min-w-0 flex-1 items-stretch">
          <div className="ld-stage-header-dots flex shrink-0 items-center px-3.5 py-2.5 sm:px-4">
            <MacWindowDots />
          </div>

          {renderTabsStrip()}
        </div>

        {renderHeaderActions()}

        {(lyrics.title || lyrics.artist) && compactChrome && (
          <div
            className="ld-stage-chrome-meta mono-code hidden min-w-0 shrink-0 items-center gap-2 pr-4 text-[11px] sm:flex"
            style={{ color: 'var(--editor-text-muted)' }}
          >
            {lyrics.title && (
              <span
                className="max-w-[10rem] truncate"
                style={{ color: 'var(--editor-text-secondary)' }}
              >
                {lyrics.title}
              </span>
            )}
            {lyrics.title && lyrics.artist && (
              <span
                style={{ color: 'var(--editor-line-num-past)' }}
                aria-hidden="true"
              >
                /
              </span>
            )}
            {lyrics.artist && (
              <span className="max-w-[9rem] truncate">{lyrics.artist}</span>
            )}
          </div>
        )}
      </header>

      <div
        className={[
          'flex min-h-0 flex-1 flex-col',
          fillHeight ? '' : 'h-[54vh] max-h-[33rem] min-h-[22rem]',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div
          className="relative flex min-h-0 flex-[1.35] flex-col overflow-hidden"
          style={{ backgroundColor: 'var(--editor-bg)' }}
        >
          {showMatrixRain && (
            <MatrixRainCanvas prefersReducedMotion={prefersReducedMotion} />
          )}
          <div
            ref={editorContainerRef}
            aria-label="Editor de código con letra"
            className="ld-stage-editor lyrics-scroll mono-code relative z-10 min-h-0 flex-1 overflow-y-auto py-3 text-[12px] leading-[1.68] sm:py-3.5 sm:text-[13px]"
          >
            {!hasLines ? (
              <p
                className="px-6 py-8 text-center text-xs"
                style={{ color: 'var(--editor-text-muted)' }}
              >
                No hay líneas sincronizadas disponibles.
              </p>
            ) : (
              <div>
                <div className="ld-stage-editor-row flex items-baseline gap-3 px-3 py-0.5 sm:gap-4 sm:px-4">
                  <span
                    aria-hidden="true"
                    className="ld-stage-line-num shrink-0 select-none border-r pr-3 text-right text-[11px] tabular-nums sm:pr-3.5"
                    style={{
                      width: `calc(${lineCounterWidth}ch + 1.5rem)`,
                      borderColor: 'var(--editor-border-subtle)',
                      color: 'var(--editor-line-num)',
                    }}
                  >
                    {String(1).padStart(lineCounterWidth, '0')}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                    {renderTokens(activeLanguage.openingTokens)}
                  </span>
                </div>

                {lyrics.lines.map((line, index) => {
                  const isActive = index === activeIndex
                  const isPast = activeIndex >= 0 && index < activeIndex
                  const isLastLine = index === lyrics.lines.length - 1
                  const showComma = !isLastLine || activeLanguage.trailingComma
                  const escaped = line.text.replaceAll('"', '\\"')
                  const codeLineNumber = index + 2
                  const lineTranslation = showTranslation
                    ? translations[index]?.trim() || ''
                    : ''

                  return (
                    <div key={`${line.time}-${index}`}>
                      <button
                        ref={isActive ? activeEditorLineRef : null}
                        type="button"
                        onClick={() => onLineClick?.(line.time)}
                        aria-current={isActive ? 'true' : undefined}
                        className={[
                          'ld-stage-editor-row editor-line-row group relative flex w-full items-start gap-3 px-3 py-0.5 text-left transition-colors duration-150 ease-[var(--ease-out)] sm:gap-4 sm:px-4',
                          onLineClick ? 'cursor-pointer' : 'cursor-default',
                        ].join(' ')}
                        style={{
                          backgroundColor: isActive
                            ? 'var(--editor-active-row-bg)'
                            : undefined,
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className={[
                            'pointer-events-none absolute top-0 bottom-0 left-0 w-[2.5px] transition-opacity duration-150',
                            isActive ? 'opacity-100' : 'opacity-0',
                          ].join(' ')}
                          style={{ backgroundColor: 'var(--editor-active-bar)' }}
                        />

                        <span
                          aria-hidden="true"
                          className={[
                            'ld-stage-line-num shrink-0 select-none border-r pr-3 text-right text-[11px] tabular-nums transition-colors duration-150 sm:pr-3.5',
                            isActive ? 'font-semibold' : '',
                          ].join(' ')}
                          style={{
                            width: `calc(${lineCounterWidth}ch + 1.5rem)`,
                            borderColor: 'var(--editor-border-subtle)',
                            color: isActive
                              ? 'var(--editor-line-num-active)'
                              : isPast
                                ? 'var(--editor-line-num-past)'
                                : 'var(--editor-line-num)',
                          }}
                        >
                          {String(codeLineNumber).padStart(lineCounterWidth, '0')}
                        </span>

                        <span
                          className={[
                            'ld-stage-editor-text min-w-0 flex-1 pl-4 break-words transition-opacity duration-150 sm:pl-5',
                            isPast && !isActive ? 'opacity-65' : 'opacity-100',
                          ].join(' ')}
                        >
                          <span className="block">
                            <span
                              className={isActive ? 'font-semibold' : undefined}
                              style={{
                                color: isActive
                                  ? 'var(--editor-string-active)'
                                  : 'var(--editor-string)',
                              }}
                            >
                              &quot;{escaped}&quot;
                            </span>
                            {showComma && (
                              <span style={{ color: 'var(--editor-operator)' }}>
                                ,
                              </span>
                            )}
                          </span>
                          {lineTranslation && (
                            <span
                              className="block text-[0.9em] leading-[1.45]"
                              style={{
                                color: 'var(--editor-text-muted)',
                                opacity: isActive ? 0.96 : 0.78,
                              }}
                            >
                              {activeLanguage.commentPrefix} {lineTranslation}
                            </span>
                          )}
                        </span>
                      </button>
                    </div>
                  )
                })}

                <div className="ld-stage-editor-row flex items-baseline gap-3 px-3 py-0.5 sm:gap-4 sm:px-4">
                  <span
                    aria-hidden="true"
                    className="ld-stage-line-num shrink-0 select-none border-r pr-3 text-right text-[11px] tabular-nums sm:pr-3.5"
                    style={{
                      width: `calc(${lineCounterWidth}ch + 1.5rem)`,
                      borderColor: 'var(--editor-border-subtle)',
                      color: 'var(--editor-line-num)',
                    }}
                  >
                    {String(totalEditorLines).padStart(lineCounterWidth, '0')}
                  </span>
                  <span className="min-w-0 flex-1">
                    {renderTokens(activeLanguage.closingTokens)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          className="ld-stage-output-panel flex min-h-[8.5rem] flex-1 flex-col border-t"
          style={{
            backgroundColor: 'var(--editor-panel-bg)',
            borderColor: 'var(--editor-border)',
          }}
        >
          <div
            className="ld-stage-panel-bar mono-code flex shrink-0 items-center justify-between gap-3 border-b px-3.5 text-[10.5px] font-medium tracking-[0.06em] sm:px-4"
            style={{ borderColor: 'var(--editor-border-subtle)' }}
          >
            <div
              role="tablist"
              aria-label="Paneles de salida del editor"
              className="ld-stage-panel-tabs flex min-w-0 items-center gap-5"
            >
              {(
                [
                  { id: 'problems', label: 'PROBLEMS' },
                  { id: 'output', label: 'OUTPUT' },
                  { id: 'terminal', label: 'TERMINAL' },
                ] as const
              ).map((tab) => {
                const selected = panelTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setPanelTab(tab.id)}
                    className="ld-stage-panel-tab editor-tab-btn editor-control-focus relative cursor-pointer py-2 transition-colors duration-150 ease-[var(--ease-out)]"
                    style={{
                      color: selected
                        ? 'var(--editor-tab-active-fg)'
                        : 'var(--editor-text-muted)',
                    }}
                  >
                    {tab.label}
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 bottom-0 left-0 h-[1.5px]"
                        style={{ backgroundColor: 'var(--editor-output-prompt)' }}
                      />
                    )}
                  </button>
                )
              })}
            </div>

            {panelTab === 'terminal' && !compactChrome && (
              <button
                type="button"
                onClick={() => {
                  const next = !showShell
                  shouldFocusShellRef.current = next
                  if (!next) {
                    terminalInputRef.current?.blur()
                  }
                  updateShowShell(next)
                }}
                aria-pressed={showShell}
                aria-label={
                  showShell
                    ? 'Ocultar consola de comandos'
                    : 'Mostrar consola de comandos'
                }
                title={
                  showShell
                    ? 'Ocultar shell interactiva'
                    : 'Mostrar shell interactiva'
                }
                className="editor-control-focus inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10px] font-medium tracking-[0.02em] transition-[background-color,color,transform] duration-140 ease-[var(--ease-out)] hover:bg-black/8 active:scale-[0.95] dark:hover:bg-white/10"
                style={{
                  backgroundColor: showShell
                    ? 'var(--editor-badge-bg)'
                    : undefined,
                  color: showShell
                    ? 'var(--editor-badge-fg)'
                    : 'var(--editor-text-muted)',
                }}
              >
                <span aria-hidden="true" className="font-semibold">
                  &gt;_
                </span>
                <span>Shell</span>
              </button>
            )}
          </div>

          <div
            ref={outputContainerRef}
            className="ld-stage-output-scroll lyrics-scroll mono-code flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 py-2.5 sm:px-4 sm:py-3"
          >
            {panelTab === 'problems' ? (
              <p
                className="text-[12px]"
                style={{ color: 'var(--editor-text-muted)' }}
              >
                No se han detectado problemas en{' '}
                <span style={{ color: 'var(--editor-text-secondary)' }}>
                  {filename}
                </span>
                .
              </p>
            ) : (
              renderOutputFeed(true)
            )}
          </div>

          {panelTab === 'terminal' && !compactChrome && showShell && renderShellDock()}
        </div>
      </div>

      {renderStatusBar()}
    </section>
  )
}

export default LyricsStage
