import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { FileCode2, Terminal } from 'lucide-react'
import { getEditorTheme, type EditorTheme } from '../config/editorThemes'
import type { ParsedLrc } from '../utils/lrcParser'
import { getTypewriterState } from '../utils/typewriter'
import { MatrixRainCanvas } from './MatrixRainCanvas'

export type LyricsStageMode = 'ide' | 'terminal'
type IdePanelTab = 'problems' | 'output' | 'terminal'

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

function toSlugFilename(title?: string): string {
  if (!title?.trim()) return 'cancion.ts'
  const slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug ? `${slug}.ts` : 'cancion.ts'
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
        {showCursor && <span className="terminal-cursor" />}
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
}: LyricsStageProps) {
  const activeTheme = editorTheme ?? getEditorTheme('dark-modern', 'dark')
  const themeStyle = activeTheme.cssVars as unknown as CSSProperties
  const showMatrixRain = Boolean(activeTheme.hasRainEffect)

  const editorContainerRef = useRef<HTMLDivElement | null>(null)
  const outputContainerRef = useRef<HTMLDivElement | null>(null)
  const activeEditorLineRef = useRef<HTMLButtonElement | null>(null)
  const prefersReducedMotion = usePrefersReducedMotion()
  const [panelTab, setPanelTab] = useState<IdePanelTab>('output')

  const filename = toSlugFilename(lyrics.title)
  const displayTitle = lyrics.title?.trim() || filename.replace(/\.ts$/, '')
  const hasLines = lyrics.lines.length > 0
  const activeLine = activeIndex >= 0 ? lyrics.lines[activeIndex] : undefined
  const nextLine = activeIndex >= 0 ? lyrics.lines[activeIndex + 1] : undefined
  const totalEditorLines = lyrics.lines.length + 2
  const lineCounterWidth = Math.max(2, String(totalEditorLines).length)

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
    const container = outputContainerRef.current
    if (!container) return
    if (mode === 'ide' && panelTab !== 'output' && panelTab !== 'terminal') return

    container.scrollTo({
      top: container.scrollHeight,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }, [activeIndex, mode, panelTab, prefersReducedMotion])

  const renderHistoryList = (compact: boolean) => {
    if (pastLines.length === 0) return null
    return (
      <ul className={compact ? 'space-y-0.5 pt-0.5' : 'space-y-1 pt-1'} role="list">
        {pastLines.map((line, index) => (
          <li key={`${line.time}-${index}`}>
            <button
              type="button"
              onClick={() => onLineClick?.(line.time)}
              className={[
                'editor-history-btn editor-control-focus group flex w-full items-baseline gap-2.5 py-0.5 text-left transition-colors duration-150 ease-[var(--ease-out)]',
                onLineClick ? 'cursor-pointer' : 'cursor-default',
              ].join(' ')}
              style={{ color: 'var(--editor-output-text)' }}
            >
              <span
                aria-hidden="true"
                className="editor-history-dot w-3 shrink-0 select-none text-[11px] transition-colors"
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

  const renderOutputFeed = (compact: boolean, variant: 'output' | 'terminal' = 'output') => {
    if (!hasLines) {
      return (
        <p className="py-4 text-xs" style={{ color: 'var(--editor-text-muted)' }}>
          No hay líneas sincronizadas disponibles.
        </p>
      )
    }

    return (
      <div className={compact ? 'space-y-1.5 text-[12.5px] leading-[1.6]' : 'space-y-2 text-[13.5px] leading-[1.65] sm:text-[14.5px]'}>
        {variant === 'terminal' ? (
          <p
            className="flex flex-wrap items-center gap-x-1.5 text-[11.5px]"
            style={{ color: 'var(--editor-text-muted)' }}
          >
            <span className="font-semibold" style={{ color: 'var(--editor-output-prompt)' }}>
              ~/lyricdeck
            </span>
            <span style={{ color: 'var(--editor-output-status)' }}>$</span>
            <span style={{ color: 'var(--editor-text-secondary)' }}>
              lyricdeck --watch {filename}
            </span>
          </p>
        ) : (
          <p
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]"
            style={{ color: 'var(--editor-text-muted)' }}
          >
            <span className="font-semibold" style={{ color: 'var(--editor-output-status)' }}>
              [Running]
            </span>
            <span style={{ color: 'var(--editor-text-secondary)' }}>
              lyricdeck --play &quot;{displayTitle}&quot;
            </span>
          </p>
        )}

        {renderHistoryList(compact)}

        {activeLine ? (
          <div
            aria-current="true"
            className={[
              'flex w-full items-baseline gap-2.5 pt-0.5 font-semibold',
              compact ? 'text-[13.5px] leading-[1.58] sm:text-[14.5px]' : 'text-[16px] leading-[1.55] sm:text-[18.5px]',
            ].join(' ')}
            style={{ color: 'var(--editor-output-active)' }}
          >
            <span
              aria-hidden="true"
              className="w-3 shrink-0 select-none text-xs font-bold"
              style={{ color: 'var(--editor-output-prompt)' }}
            >
              &gt;
            </span>
            <span className="lyric-active-glow min-w-0 flex-1 tracking-[0.005em]">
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
              />
            </span>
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
              {variant === 'terminal' ? 'listo' : 'Esperando primera línea...'}
              <span aria-hidden="true" className="terminal-cursor" />
            </span>
          </div>
        )}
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
          'group/window editor-themed-window animate-stage-enter w-full overflow-hidden rounded-[20px]',
          fillHeight ? 'flex min-h-0 flex-1 flex-col' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <header
          className="mono-code flex shrink-0 items-center justify-between gap-3 border-b px-3.5 py-2.5 text-xs sm:px-4"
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

          {lyrics.artist && (
            <span
              className="hidden shrink-0 truncate pl-2 text-[11px] sm:inline"
              style={{ color: 'var(--editor-text-muted)' }}
            >
              {lyrics.artist}
            </span>
          )}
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
            className="lyrics-scroll lyrics-output-mask mono-code relative z-10 flex h-full min-h-0 flex-1 flex-col justify-end overflow-y-auto px-4 py-6 sm:px-6 sm:py-8"
          >
            <div className="mt-auto">{renderOutputFeed(false)}</div>
          </div>
        </div>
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
        'group/window editor-themed-window animate-stage-enter flex w-full flex-col overflow-hidden rounded-[20px]',
        fillHeight ? 'min-h-0 flex-1' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <header
        className="flex shrink-0 items-stretch justify-between gap-2 border-b"
        style={{
          backgroundColor: 'var(--editor-header-bg)',
          borderColor: 'var(--editor-border)',
        }}
      >
        <div className="flex min-w-0 items-stretch">
          <div className="flex shrink-0 items-center px-3.5 py-2.5 sm:px-4">
            <MacWindowDots />
          </div>

          <div
            className="mono-code relative -mb-px flex min-w-0 items-center gap-2 border-t-2 border-r border-b border-l px-3.5 py-2 text-[12px] sm:px-4"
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
            <span className="truncate font-medium tracking-[0.005em]">
              {filename}
            </span>
          </div>
        </div>

        {(lyrics.title || lyrics.artist) && (
          <div
            className="mono-code hidden min-w-0 items-center gap-2 pr-4 text-[11px] sm:flex"
            style={{ color: 'var(--editor-text-muted)' }}
          >
            {lyrics.title && (
              <span className="truncate" style={{ color: 'var(--editor-text-secondary)' }}>
                {lyrics.title}
              </span>
            )}
            {lyrics.title && lyrics.artist && (
              <span style={{ color: 'var(--editor-line-num-past)' }} aria-hidden="true">
                /
              </span>
            )}
            {lyrics.artist && <span className="truncate">{lyrics.artist}</span>}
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
            className="lyrics-scroll mono-code relative z-10 min-h-0 flex-1 overflow-y-auto py-3 text-[12px] leading-[1.68] sm:py-3.5 sm:text-[13px]"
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
                <div className="flex items-baseline gap-3 px-3 py-0.5 sm:gap-4 sm:px-4">
                  <span
                    aria-hidden="true"
                    className="shrink-0 select-none border-r pr-3 text-right text-[11px] tabular-nums sm:pr-3.5"
                    style={{
                      width: `calc(${lineCounterWidth}ch + 1.5rem)`,
                      borderColor: 'var(--editor-border-subtle)',
                      color: 'var(--editor-line-num)',
                    }}
                  >
                    {String(1).padStart(lineCounterWidth, '0')}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                    <span className="font-medium" style={{ color: 'var(--editor-keyword)' }}>
                      const
                    </span>{' '}
                    <span style={{ color: 'var(--editor-identifier)' }}>lyrics</span>{' '}
                    <span style={{ color: 'var(--editor-operator)' }}>=</span>{' '}
                    <span style={{ color: 'var(--editor-bracket)' }}>[</span>
                  </span>
                </div>

                {lyrics.lines.map((line, index) => {
                  const isActive = index === activeIndex
                  const isPast = activeIndex >= 0 && index < activeIndex
                  const escaped = line.text.replaceAll('"', '\\"')
                  const codeLineNumber = index + 2

                  return (
                    <div key={`${line.time}-${index}`}>
                      <button
                        ref={isActive ? activeEditorLineRef : null}
                        type="button"
                        onClick={() => onLineClick?.(line.time)}
                        aria-current={isActive ? 'true' : undefined}
                        className={[
                          'editor-line-row group relative flex w-full items-baseline gap-3 px-3 py-0.5 text-left transition-colors duration-150 ease-[var(--ease-out)] sm:gap-4 sm:px-4',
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
                            'shrink-0 select-none border-r pr-3 text-right text-[11px] tabular-nums transition-colors duration-150 sm:pr-3.5',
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
                            'min-w-0 flex-1 pl-4 break-words transition-opacity duration-150 sm:pl-5',
                            isPast && !isActive ? 'opacity-65' : 'opacity-100',
                          ].join(' ')}
                        >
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
                          <span style={{ color: 'var(--editor-operator)' }}>,</span>
                        </span>
                      </button>
                    </div>
                  )
                })}

                <div className="flex items-baseline gap-3 px-3 py-0.5 sm:gap-4 sm:px-4">
                  <span
                    aria-hidden="true"
                    className="shrink-0 select-none border-r pr-3 text-right text-[11px] tabular-nums sm:pr-3.5"
                    style={{
                      width: `calc(${lineCounterWidth}ch + 1.5rem)`,
                      borderColor: 'var(--editor-border-subtle)',
                      color: 'var(--editor-line-num)',
                    }}
                  >
                    {String(totalEditorLines).padStart(lineCounterWidth, '0')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span style={{ color: 'var(--editor-bracket)' }}>]</span>{' '}
                    <span className="font-medium" style={{ color: 'var(--editor-keyword)' }}>
                      as
                    </span>{' '}
                    <span className="font-medium" style={{ color: 'var(--editor-keyword)' }}>
                      const
                    </span>
                    <span style={{ color: 'var(--editor-operator)' }}>;</span>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          className="flex min-h-[8.5rem] flex-1 flex-col border-t"
          style={{
            backgroundColor: 'var(--editor-panel-bg)',
            borderColor: 'var(--editor-border)',
          }}
        >
          <div
            role="tablist"
            aria-label="Paneles de salida del editor"
            className="mono-code flex shrink-0 items-center gap-5 border-b px-3.5 text-[10.5px] font-medium tracking-[0.06em] sm:px-4"
            style={{ borderColor: 'var(--editor-border-subtle)' }}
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
                  className="editor-tab-btn editor-control-focus relative cursor-pointer py-2 transition-colors duration-150 ease-[var(--ease-out)]"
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

          <div
            ref={outputContainerRef}
            className="lyrics-scroll mono-code flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 py-2.5 sm:px-4 sm:py-3"
          >
            {panelTab === 'problems' ? (
              <p className="text-[12px]" style={{ color: 'var(--editor-text-muted)' }}>
                No se han detectado problemas en{' '}
                <span style={{ color: 'var(--editor-text-secondary)' }}>{filename}</span>.
              </p>
            ) : panelTab === 'terminal' ? (
              <div className="mt-auto">{renderOutputFeed(true, 'terminal')}</div>
            ) : (
              <div className="mt-auto">{renderOutputFeed(true, 'output')}</div>
            )}
          </div>
        </div>
      </div>

      <footer
        className="mono-code flex h-7 shrink-0 items-center justify-between border-t px-3.5 text-[10.5px] sm:px-4"
        style={{
          backgroundColor: 'var(--editor-header-bg)',
          borderColor: 'var(--editor-border)',
          color: 'var(--editor-text-muted)',
        }}
      >
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5"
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
            <span>TypeScript</span>
          </span>
          <span
            className="hidden sm:inline"
            style={{ color: 'var(--editor-line-num)' }}
          >
            UTF-8
          </span>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          {Math.abs(syncOffset) >= 0.05 && (
            <span
              title="Desfase de sincronización activo"
              className="rounded px-1.5 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: 'var(--editor-badge-bg)',
                color: 'var(--editor-badge-fg)',
              }}
            >
              {syncOffset > 0 ? `+${syncOffset.toFixed(1)}s` : `${syncOffset.toFixed(1)}s`}
            </span>
          )}
          <span>
            Ln {String(activeIndex >= 0 ? activeIndex + 2 : 1).padStart(lineCounterWidth, '0')} /{' '}
            {String(totalEditorLines).padStart(lineCounterWidth, '0')}
          </span>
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
    </section>
  )
}

export default LyricsStage
