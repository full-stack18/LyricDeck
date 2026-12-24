import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { MotionConfig, motion } from 'motion/react'
import { Maximize2, Minimize2, Monitor, Smartphone, X } from 'lucide-react'
import { AppHeader } from './components/AppHeader'
import { ControlBar } from './components/ControlBar'
import { CoverArt } from './components/CoverArt'
import { MarqueeText } from './components/MarqueeText'
import { LyricsSearchPopover } from './components/LyricsSearchPopover'
import { LyricsStage, type LyricsStageMode } from './components/LyricsStage'
import { SyncEditor } from './components/SyncEditor'
import { VisualizerCanvas } from './components/VisualizerCanvas'
import {
  DEFAULT_DARK_EDITOR_THEME_ID,
  DEFAULT_LIGHT_EDITOR_THEME_ID,
  getEditorTheme,
  loadEditorThemeId,
  saveEditorThemeId,
  type EditorThemeId,
} from './config/editorThemes'
import { demoLyrics } from './data/demoLyrics'
import { useTheme } from './hooks/useTheme'
import { fetchCoverArt } from './utils/coverArt'
import {
  DEFAULT_DARK_AMBIENT_RGB,
  DEFAULT_LIGHT_AMBIENT_RGB,
  extractDominantColor,
  formatRgbTriplet,
} from './utils/dominantColor'
import {
  buildDefaultSearchQuery,
  cleanTrackQuery,
  findBestSyncedMatch,
  searchLrclib,
  type LrclibTrack,
} from './utils/lrclib'
import {
  findActiveLineIndex,
  parseLrc,
  type ParsedLrc,
} from './utils/lrcParser'
import {
  clampSyncOffset,
  getSyncOffsetSongKey,
  loadSyncOffset,
  saveSyncOffset,
} from './utils/syncOffsetStorage'
import { formatTime, getProgressPercent } from './utils/time'

type AspectRatio = '16:9' | '9:16'

const SEEK_STEP_SECONDS = 5
const DEFAULT_VOLUME = 0.8
const RECORDING_CONTROLS_HIDE_DELAY_MS = 1500

function getLyricsDuration(lyrics: ParsedLrc): number {
  const lastLine = lyrics.lines[lyrics.lines.length - 1]
  return lastLine ? lastLine.time + 5 : 30
}

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').trim() || filename
}

function revokeBlobUrl(url: string | null) {
  if (url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url)
  }
}

export function App() {
  const { theme, isDark, toggleTheme } = useTheme()

  const [lyrics, setLyrics] = useState<ParsedLrc>(demoLyrics)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioFileName, setAudioFileName] = useState<string | null>(null)
  const [coverUrl, setCoverUrl] = useState<string | null>(null)
  const [mode, setMode] = useState<LyricsStageMode>('ide')
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(() => getLyricsDuration(demoLyrics))
  const [bufferedPercent, setBufferedPercent] = useState(100)
  const [volume, setVolume] = useState(DEFAULT_VOLUME)
  const [isMuted, setIsMuted] = useState(false)
  const [isRecordingMode, setIsRecordingMode] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  )
  const [savedEditorThemeId, setSavedEditorThemeId] = useState<EditorThemeId | null>(
    loadEditorThemeId,
  )
  const [showRecordingControls, setShowRecordingControls] = useState(false)
  const [isSyncEditorOpen, setIsSyncEditorOpen] = useState(false)
  const [isLyricsSearchOpen, setIsLyricsSearchOpen] = useState(false)
  const [ambientRgb, setAmbientRgb] = useState(() =>
    formatRgbTriplet(DEFAULT_DARK_AMBIENT_RGB),
  )
  const [syncOffset, setSyncOffset] = useState(() => {
    const demoKey = getSyncOffsetSongKey({
      audioFileName: null,
      title: demoLyrics.title,
      artist: demoLyrics.artist,
    })
    return demoKey ? loadSyncOffset(demoKey) : 0
  })
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9')
  const [notice, setNotice] = useState<string | null>(null)

  const mainRef = useRef<HTMLElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const demoClockRef = useRef<{ startMs: number; offset: number } | null>(null)
  const pulseEnergyRef = useRef(0)
  const pulseActiveRef = useRef(false)
  const prefersReducedMotionRef = useRef(false)
  const objectUrlRef = useRef<string | null>(null)
  const coverObjectUrlRef = useRef<string | null>(null)
  const hasManualCoverRef = useRef(false)
  const lyricsSourceRef = useRef<'demo' | 'auto' | 'manual'>('demo')
  const trackFetchAbortRef = useRef<AbortController | null>(null)
  const pendingCoverFetchRef = useRef<{
    audioUrl: string
    query: string
    rawFileName: string
    controller: AbortController
    started: boolean
  } | null>(null)
  const lastActiveIndexRef = useRef(-1)
  const previousVolumeRef = useRef(DEFAULT_VOLUME)
  const lrcRequestIdRef = useRef(0)
  const recordingHideTimerRef = useRef<number | null>(null)
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null)

  const isDemo = audioUrl === null
  const editorTheme = useMemo(
    () => getEditorTheme(savedEditorThemeId, theme),
    [savedEditorThemeId, theme],
  )

  const handleSelectEditorTheme = useCallback((nextId: EditorThemeId) => {
    setSavedEditorThemeId(nextId)
    saveEditorThemeId(nextId)
  }, [])

  const handleToggleTheme = useCallback(() => {
    const nextMode = isDark ? 'light' : 'dark'
    if (
      (isDark && savedEditorThemeId === DEFAULT_DARK_EDITOR_THEME_ID) ||
      (!isDark && savedEditorThemeId === DEFAULT_LIGHT_EDITOR_THEME_ID)
    ) {
      const pairedId =
        nextMode === 'dark'
          ? DEFAULT_DARK_EDITOR_THEME_ID
          : DEFAULT_LIGHT_EDITOR_THEME_ID
      setSavedEditorThemeId(pairedId)
      saveEditorThemeId(pairedId)
    }
    toggleTheme()
  }, [isDark, savedEditorThemeId, toggleTheme])

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return
    try {
      if (document.fullscreenElement) {
        const result = document.exitFullscreen?.()
        if (result && typeof result.catch === 'function') {
          result.catch(() => {})
        }
      } else {
        const result = document.documentElement.requestFullscreen?.()
        if (result && typeof result.catch === 'function') {
          result.catch(() => {})
        }
      }
    } catch {
      // Ignore fullscreen permission or browser support errors silently
    }
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    prefersReducedMotionRef.current = mediaQuery.matches

    const handleChange = (event: MediaQueryListEvent) => {
      prefersReducedMotionRef.current = event.matches
      if (event.matches) {
        pulseEnergyRef.current = 0
        mainRef.current?.style.setProperty('--ambient-pulse', '0')
      }
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    const active = isFullscreen || isRecordingMode
    pulseActiveRef.current = active
    if (!active || !isPlaying || prefersReducedMotionRef.current) {
      pulseEnergyRef.current = 0
      mainRef.current?.style.setProperty('--ambient-pulse', '0')
    }
  }, [isFullscreen, isRecordingMode, isPlaying])

  const handleEnergyChange = useCallback((energy: number) => {
    const main = mainRef.current
    if (!main) return
    if (!pulseActiveRef.current || prefersReducedMotionRef.current) {
      if (pulseEnergyRef.current !== 0) {
        pulseEnergyRef.current = 0
        main.style.setProperty('--ambient-pulse', '0')
      }
      return
    }
    const clamped = Math.max(0, Math.min(1, energy))
    const smoothed =
      pulseEnergyRef.current + (clamped - pulseEnergyRef.current) * 0.16
    const nextValue = smoothed < 0.005 ? 0 : smoothed
    if (Math.abs(nextValue - pulseEnergyRef.current) >= 0.004 || nextValue === 0) {
      pulseEnergyRef.current = nextValue
      main.style.setProperty('--ambient-pulse', nextValue.toFixed(3))
    }
  }, [])

  const currentSongKey = useMemo(
    () =>
      getSyncOffsetSongKey({
        audioFileName,
        title: lyrics.title,
        artist: lyrics.artist,
      }),
    [audioFileName, lyrics.title, lyrics.artist],
  )

  const handleSyncOffsetChange = useCallback(
    (nextOffset: number) => {
      const clamped = clampSyncOffset(nextOffset)
      setSyncOffset(clamped)
      if (currentSongKey) {
        saveSyncOffset(currentSongKey, clamped)
      }
    },
    [currentSongKey],
  )

  const activeIndex = useMemo(
    () => findActiveLineIndex(lyrics.lines, currentTime + syncOffset),
    [lyrics.lines, currentTime, syncOffset],
  )

  useEffect(() => {
    lastActiveIndexRef.current = activeIndex
  }, [activeIndex])

  const clearRecordingHideTimer = useCallback(() => {
    if (recordingHideTimerRef.current !== null) {
      window.clearTimeout(recordingHideTimerRef.current)
      recordingHideTimerRef.current = null
    }
  }, [])

  const hideRecordingControlsNow = useCallback(() => {
    clearRecordingHideTimer()
    setShowRecordingControls(false)
  }, [clearRecordingHideTimer])

  const revealRecordingControls = useCallback(() => {
    setShowRecordingControls(true)
    clearRecordingHideTimer()
    recordingHideTimerRef.current = window.setTimeout(() => {
      setShowRecordingControls(false)
      recordingHideTimerRef.current = null
    }, RECORDING_CONTROLS_HIDE_DELAY_MS)
  }, [clearRecordingHideTimer])

  useEffect(() => {
    if (!isRecordingMode) {
      clearRecordingHideTimer()
      lastPointerPosRef.current = null
    }
    return clearRecordingHideTimer
  }, [isRecordingMode, clearRecordingHideTimer])

  const areRecordingControlsVisible = isRecordingMode && showRecordingControls

  useEffect(() => {
    objectUrlRef.current = audioUrl
  }, [audioUrl])

  useEffect(() => {
    coverObjectUrlRef.current = coverUrl
  }, [coverUrl])

  useEffect(() => {
    return () => {
      trackFetchAbortRef.current?.abort()
      trackFetchAbortRef.current = null
      revokeBlobUrl(objectUrlRef.current)
      objectUrlRef.current = null
      revokeBlobUrl(coverObjectUrlRef.current)
      coverObjectUrlRef.current = null
    }
  }, [])

  useEffect(() => {
    const fallback = isDark ? DEFAULT_DARK_AMBIENT_RGB : DEFAULT_LIGHT_AMBIENT_RGB
    let cancelled = false

    void extractDominantColor(coverUrl, fallback).then((color) => {
      if (!cancelled) {
        setAmbientRgb(formatRgbTriplet(color))
      }
    })

    return () => {
      cancelled = true
    }
  }, [coverUrl, isDark])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = volume
    audio.muted = isMuted
  }, [volume, isMuted, audioUrl])

  useEffect(() => {
    if (!isDemo || !isPlaying) {
      demoClockRef.current = null
      return
    }

    demoClockRef.current = { startMs: performance.now(), offset: currentTime }
    const intervalId = window.setInterval(() => {
      const clock = demoClockRef.current
      if (!clock) return

      const elapsed = (performance.now() - clock.startMs) / 1000
      const nextTime = clock.offset + elapsed

      if (nextTime >= duration) {
        demoClockRef.current = null
        setCurrentTime(0)
        setIsPlaying(false)
      } else {
        setCurrentTime(nextTime)
      }
    }, 40)

    return () => {
      window.clearInterval(intervalId)
    }
    // Intentionally anchor elapsed time when playback starts or mode changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, isPlaying, duration])

  // Track exact line transitions for real audio so activeIndex and LiveTypedLine
  // switch immediately at line.time instead of waiting up to ~250ms for timeupdate.
  useEffect(() => {
    if (isDemo || !isPlaying) return

    let rafId = 0
    const tick = () => {
      const audio = audioRef.current
      if (audio) {
        const audioTime = audio.currentTime
        const nextIdx = findActiveLineIndex(lyrics.lines, audioTime + syncOffset)
        if (nextIdx !== lastActiveIndexRef.current) {
          lastActiveIndexRef.current = nextIdx
          setCurrentTime(audioTime)
        }
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [isDemo, isPlaying, lyrics.lines, syncOffset])

  const updateBufferedProgress = useCallback((audio: HTMLAudioElement) => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
      setBufferedPercent(0)
      return
    }
    if (audio.buffered.length === 0) {
      setBufferedPercent(0)
      return
    }
    const end = audio.buffered.end(audio.buffered.length - 1)
    setBufferedPercent(Math.max(0, Math.min(100, (end / audio.duration) * 100)))
  }, [])

  const seekTo = useCallback(
    (time: number) => {
      const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0
      const clamped = Math.max(0, Math.min(safeDuration, time))
      setCurrentTime(clamped)

      if (isDemo) {
        if (isPlaying) {
          demoClockRef.current = { startMs: performance.now(), offset: clamped }
        }
      } else if (audioRef.current) {
        audioRef.current.currentTime = clamped
      }
    },
    [duration, isDemo, isPlaying],
  )

  const seekToLine = useCallback(
    (lineTime: number) => {
      seekTo(Math.max(0, lineTime - syncOffset))
    },
    [seekTo, syncOffset],
  )

  const togglePlay = useCallback(() => {
    if (isDemo) {
      setIsPlaying((prev) => !prev)
      return
    }

    const audio = audioRef.current
    if (!audio) return

    if (isPlaying) {
      audio.pause()
      setIsPlaying(false)
    } else {
      void audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false))
    }
  }, [isDemo, isPlaying])

  const handleVolumeChange = useCallback((nextVolume: number) => {
    const clamped = Math.max(0, Math.min(1, nextVolume))
    setVolume(clamped)
    if (clamped > 0) {
      previousVolumeRef.current = clamped
      setIsMuted(false)
    } else {
      setIsMuted(true)
    }
  }, [])

  const handleToggleMute = useCallback(() => {
    if (isMuted || volume <= 0) {
      const restored =
        previousVolumeRef.current > 0 ? previousVolumeRef.current : DEFAULT_VOLUME
      setVolume(restored)
      setIsMuted(false)
    } else {
      previousVolumeRef.current = volume
      setIsMuted(true)
    }
  }, [isMuted, volume])

  const applyParsedLyrics = useCallback(
    (parsed: ParsedLrc) => {
      if (parsed.lines.length === 0) {
        setNotice('La letra no contiene líneas sincronizadas válidas.')
        return
      }

      setLyrics(parsed)
      setNotice(null)

      if (isDemo) {
        const nextSongKey = getSyncOffsetSongKey({
          audioFileName: null,
          title: parsed.title,
          artist: parsed.artist,
        })
        setSyncOffset(nextSongKey ? loadSyncOffset(nextSongKey) : 0)

        const nextDuration = getLyricsDuration(parsed)
        setDuration(nextDuration)
        setCurrentTime((prev) => {
          const clamped = Math.min(prev, nextDuration)
          if (isPlaying) {
            demoClockRef.current = { startMs: performance.now(), offset: clamped }
          }
          return clamped
        })
      }
    },
    [isDemo, isPlaying],
  )

  const startPendingCoverFetch = useCallback((durationSeconds?: number) => {
    const pending = pendingCoverFetchRef.current
    if (!pending || pending.started || pending.controller.signal.aborted) return
    pending.started = true

    if (hasManualCoverRef.current) return

    void fetchCoverArt(pending.query, {
      signal: pending.controller.signal,
      durationSeconds,
      rawFileName: pending.rawFileName,
    }).then((artworkUrl) => {
      if (pending.controller.signal.aborted || hasManualCoverRef.current) return
      if (artworkUrl) {
        revokeBlobUrl(coverObjectUrlRef.current)
        coverObjectUrlRef.current = artworkUrl
        setCoverUrl(artworkUrl)
      } else {
        revokeBlobUrl(coverObjectUrlRef.current)
        coverObjectUrlRef.current = null
        setCoverUrl(null)
      }
    })
  }, [])

  const handleAudioFileSelect = useCallback(
    (file: File) => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
      }

      trackFetchAbortRef.current?.abort()
      const controller = new AbortController()
      trackFetchAbortRef.current = controller
      pendingCoverFetchRef.current = null

      revokeBlobUrl(objectUrlRef.current)

      const nextUrl = URL.createObjectURL(file)
      objectUrlRef.current = nextUrl
      demoClockRef.current = null

      const nextFileName = stripFileExtension(file.name)
      const nextSongKey = getSyncOffsetSongKey({
        audioFileName: nextFileName,
      })
      setAudioUrl(nextUrl)
      setAudioFileName(nextFileName)
      setIsPlaying(false)
      setCurrentTime(0)
      setDuration(0)
      setBufferedPercent(0)
      setSyncOffset(nextSongKey ? loadSyncOffset(nextSongKey) : 0)
      setNotice(null)

      const cleanQuery = cleanTrackQuery(file.name)
      if (!cleanQuery) return

      // Defer cover art fetch until audio metadata loads so we can score by real track duration.
      if (!hasManualCoverRef.current) {
        pendingCoverFetchRef.current = {
          audioUrl: nextUrl,
          query: cleanQuery,
          rawFileName: file.name,
          controller,
          started: false,
        }
      }

      // Background exact-match lyrics auto-fetch when the user has not loaded a custom .lrc.
      if (lyricsSourceRef.current !== 'manual') {
        const requestId = ++lrcRequestIdRef.current
        void searchLrclib(cleanQuery, {
          signal: controller.signal,
          limit: 8,
        })
          .then((results) => {
            if (
              controller.signal.aborted ||
              requestId !== lrcRequestIdRef.current ||
              lyricsSourceRef.current === 'manual'
            ) {
              return
            }
            const match = findBestSyncedMatch(results, cleanQuery)
            if (!match?.syncedLyrics) return

            const parsed = parseLrc(match.syncedLyrics)
            if (parsed.lines.length === 0) return

            lyricsSourceRef.current = 'auto'
            setLyrics({
              title: parsed.title ?? match.trackName,
              artist: parsed.artist ?? match.artistName,
              lines: parsed.lines,
            })
          })
          .catch(() => {
            // Silent failure: never block playback or disturb the user.
          })
      }
    },
    [],
  )

  const handleLrcFileSelect = useCallback(
    async (file: File) => {
      const requestId = ++lrcRequestIdRef.current
      try {
        const raw = await file.text()
        if (requestId !== lrcRequestIdRef.current) return

        const parsed = parseLrc(raw)
        if (parsed.lines.length === 0) {
          setNotice('El archivo .lrc no contiene líneas sincronizadas válidas.')
          return
        }

        lyricsSourceRef.current = 'manual'
        applyParsedLyrics(parsed)
      } catch {
        if (requestId !== lrcRequestIdRef.current) return
        setNotice('No se pudo leer el archivo .lrc.')
      }
    },
    [applyParsedLyrics],
  )

  const handleSelectSearchTrack = useCallback(
    (track: LrclibTrack) => {
      if (!track.syncedLyrics) return
      const parsed = parseLrc(track.syncedLyrics)
      if (parsed.lines.length === 0) {
        setNotice('La letra seleccionada no contiene líneas sincronizadas válidas.')
        return
      }

      lrcRequestIdRef.current += 1
      lyricsSourceRef.current = 'manual'
      applyParsedLyrics({
        title: parsed.title ?? track.trackName,
        artist: parsed.artist ?? track.artistName,
        lines: parsed.lines,
      })
      setIsLyricsSearchOpen(false)
    },
    [applyParsedLyrics],
  )

  const handleCoverSelect = useCallback((file: File) => {
    revokeBlobUrl(coverObjectUrlRef.current)
    const nextUrl = URL.createObjectURL(file)
    coverObjectUrlRef.current = nextUrl
    hasManualCoverRef.current = true
    setCoverUrl(nextUrl)
    setNotice(null)
  }, [])

  const handleClearCover = useCallback(() => {
    revokeBlobUrl(coverObjectUrlRef.current)
    coverObjectUrlRef.current = null
    hasManualCoverRef.current = false
    setCoverUrl(null)
  }, [])

  const handleInvalidCover = useCallback(() => {
    setNotice('Formato de portada no compatible. Usa una imagen .jpg, .png o .webp.')
  }, [])

  const shortcutHandlersRef = useRef({
    togglePlay,
    toggleFullscreen,
    seekBy: (delta: number) => seekTo(currentTime + delta),
    isRecordingMode,
    isLyricsSearchOpen,
  })

  useEffect(() => {
    shortcutHandlersRef.current = {
      togglePlay,
      toggleFullscreen,
      seekBy: (delta: number) => seekTo(currentTime + delta),
      isRecordingMode,
      isLyricsSearchOpen,
    }
  }, [togglePlay, toggleFullscreen, seekTo, currentTime, isRecordingMode, isLyricsSearchOpen])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (shortcutHandlersRef.current.isLyricsSearchOpen) {
        return
      }

      const target = event.target
      if (
        target instanceof HTMLElement &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.isContentEditable)
      ) {
        return
      }

      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault()
        shortcutHandlersRef.current.togglePlay()
        return
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        shortcutHandlersRef.current.seekBy(-SEEK_STEP_SECONDS)
        return
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault()
        shortcutHandlersRef.current.seekBy(SEEK_STEP_SECONDS)
        return
      }

      if (
        event.key.toLowerCase() === 'f' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault()
        shortcutHandlersRef.current.toggleFullscreen()
        return
      }

      if (
        event.key.toLowerCase() === 'r' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault()
        clearRecordingHideTimer()
        setShowRecordingControls(false)
        setIsRecordingMode((prev) => {
          const next = !prev
          if (next) {
            setIsSyncEditorOpen(false)
          }
          return next
        })
        return
      }

      if (event.key === 'Escape' && shortcutHandlersRef.current.isRecordingMode) {
        event.preventDefault()
        clearRecordingHideTimer()
        setShowRecordingControls(false)
        setIsRecordingMode(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [clearRecordingHideTimer])

  const displayTitle = lyrics.title ?? audioFileName ?? 'Pista sin título'
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0
  const safeCurrentTime =
    safeDuration > 0 ? Math.max(0, Math.min(safeDuration, currentTime)) : 0
  const recordingProgressPercent = getProgressPercent(
    safeCurrentTime,
    safeDuration,
  )
  const searchInitialQuery = useMemo(
    () => buildDefaultSearchQuery(lyrics.title, lyrics.artist, audioFileName),
    [lyrics.title, lyrics.artist, audioFileName],
  )

  return (
    <MotionConfig reducedMotion="user">
      <main
        ref={mainRef}
        style={{ '--ambient-rgb': ambientRgb } as CSSProperties}
        className={
          isRecordingMode
            ? 'relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f1f5f9] p-3 sm:p-6 dark:bg-[#121212]'
            : 'relative flex min-h-screen flex-col items-center justify-center overflow-x-clip px-4 py-5 sm:px-6 sm:py-7'
        }
      >
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          {isRecordingMode ? (
            <div className="recording-backdrop-glow absolute inset-0" />
          ) : (
            <>
              <div className="ambient-glow-orb absolute -top-24 left-[8%] h-[26rem] w-[26rem] rounded-full sm:h-[32rem] sm:w-[32rem]" />
              <div className="ambient-glow-orb-soft absolute right-[6%] -bottom-28 h-[24rem] w-[24rem] rounded-full sm:h-[30rem] sm:w-[30rem]" />
            </>
          )}
        </div>
        <audio
          ref={audioRef}
          src={audioUrl ?? undefined}
          preload="metadata"
          className="hidden"
          onLoadedMetadata={(event) => {
            const nextDuration = event.currentTarget.duration
            const hasValidDuration =
              Number.isFinite(nextDuration) && nextDuration > 0
            if (hasValidDuration) {
              setDuration(nextDuration)
            }
            event.currentTarget.volume = volume
            event.currentTarget.muted = isMuted
            updateBufferedProgress(event.currentTarget)
            startPendingCoverFetch(hasValidDuration ? nextDuration : undefined)
          }}
          onProgress={(event) => {
            updateBufferedProgress(event.currentTarget)
          }}
          onTimeUpdate={(event) => {
            setCurrentTime(event.currentTarget.currentTime)
          }}
          onEnded={() => {
            setIsPlaying(false)
            setCurrentTime(0)
          }}
        />

        {isRecordingMode ? (
          <div
            key="recording-shell"
            className={[
              'relative z-10 flex items-center justify-center',
              aspectRatio === '16:9' ? 'aspect-video' : 'aspect-[9/16]',
            ].join(' ')}
            style={{
              width:
                aspectRatio === '16:9'
                  ? 'min(100%, 74rem, calc((100vh - 3rem) * 16 / 9))'
                  : 'min(100%, 30rem, calc((100vh - 3rem) * 9 / 16))',
            }}
          >
            <div aria-hidden="true" className="recording-glow-halo" />
            <div
              key="recording"
              onMouseMove={(event) => {
                const prev = lastPointerPosRef.current
                if (prev && prev.x === event.clientX && prev.y === event.clientY) {
                  return
                }
                lastPointerPosRef.current = { x: event.clientX, y: event.clientY }
                revealRecordingControls()
              }}
              onMouseLeave={() => {
                lastPointerPosRef.current = null
                hideRecordingControlsNow()
              }}
              className="animate-recording-enter recording-frame-glow relative z-10 flex h-full w-full flex-col gap-3 overflow-hidden rounded-[24px] border bg-[#f8fafc] p-4 sm:gap-4 sm:p-5 dark:bg-[#141414]"
              style={{
                backgroundImage: isDark
                  ? 'none'
                  : 'radial-gradient(ellipse 80% 50% at 50% -15%, rgba(var(--ambient-rgb), 0.1), transparent 70%), radial-gradient(ellipse 50% 45% at 85% 95%, rgba(var(--ambient-rgb), 0.06), transparent 65%)',
              }}
            >
            <div
              onFocus={(event) => {
                if (
                  event.target instanceof HTMLElement &&
                  event.target.matches(':focus-visible')
                ) {
                  revealRecordingControls()
                }
              }}
              className={[
                'absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md transition-[opacity,transform] duration-300 ease-[var(--ease-out)] sm:top-4 sm:right-4 dark:border-[#2b2b2b] dark:bg-[#181818]/95 dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.85)]',
                areRecordingControlsVisible
                  ? 'pointer-events-auto translate-y-0 opacity-100'
                  : 'pointer-events-none -translate-y-1 opacity-0',
              ].join(' ')}
            >
              <div
                role="group"
                aria-label="Relación de aspecto del marco"
                className="relative grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-[#121212]"
              >
                <button
                  type="button"
                  onClick={(event) => {
                    lastPointerPosRef.current = { x: event.clientX, y: event.clientY }
                    event.currentTarget.blur()
                    hideRecordingControlsNow()
                    setAspectRatio('16:9')
                  }}
                  aria-pressed={aspectRatio === '16:9'}
                  title="Formato horizontal 16:9"
                  className={[
                    'relative z-10 inline-flex cursor-pointer items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
                    aspectRatio === '16:9'
                      ? 'text-sky-800 dark:text-[#e5e5e5]'
                      : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
                  ].join(' ')}
                >
                  {aspectRatio === '16:9' && (
                    <motion.span
                      layoutId="aspect-ratio-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="pointer-events-none absolute inset-0 -z-10 rounded-md bg-white shadow-xs dark:bg-[#2a2d2e] dark:shadow-[inset_0_0_0_1px_#3c3c3c]"
                    />
                  )}
                  <Monitor className="h-3 w-3" aria-hidden="true" />
                  <span>16:9</span>
                </button>

                <button
                  type="button"
                  onClick={(event) => {
                    lastPointerPosRef.current = { x: event.clientX, y: event.clientY }
                    event.currentTarget.blur()
                    hideRecordingControlsNow()
                    setAspectRatio('9:16')
                  }}
                  aria-pressed={aspectRatio === '9:16'}
                  title="Formato vertical 9:16"
                  className={[
                    'relative z-10 inline-flex cursor-pointer items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
                    aspectRatio === '9:16'
                      ? 'text-sky-800 dark:text-[#e5e5e5]'
                      : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
                  ].join(' ')}
                >
                  {aspectRatio === '9:16' && (
                    <motion.span
                      layoutId="aspect-ratio-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="pointer-events-none absolute inset-0 -z-10 rounded-md bg-white shadow-xs dark:bg-[#2a2d2e] dark:shadow-[inset_0_0_0_1px_#3c3c3c]"
                    />
                  )}
                  <Smartphone className="h-3 w-3" aria-hidden="true" />
                  <span>9:16</span>
                </button>
              </div>

              <span
                className="h-4 w-px bg-slate-200 dark:bg-[#2b2b2b]"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={(event) => {
                  lastPointerPosRef.current = { x: event.clientX, y: event.clientY }
                  event.currentTarget.blur()
                  hideRecordingControlsNow()
                  toggleFullscreen()
                }}
                aria-pressed={isFullscreen}
                aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                title={isFullscreen ? 'Salir de pantalla completa (F)' : 'Pantalla completa (F)'}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-100 hover:text-slate-900 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  hideRecordingControlsNow()
                  setIsRecordingMode(false)
                }}
                aria-label="Salir del modo grabación"
                title="Salir del modo grabación (Esc)"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-100 hover:text-slate-900 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {aspectRatio === '16:9' ? (
              <div className="flex min-h-0 flex-1 items-stretch gap-4 sm:gap-5">
                <aside className="studio-surface relative flex w-[34%] max-w-[19.5rem] min-w-[12.5rem] shrink-0 flex-col overflow-hidden rounded-[20px]">
                  <div className="relative z-10 min-h-0 w-full shrink overflow-hidden">
                    <CoverArt
                      coverUrl={coverUrl}
                      title={displayTitle}
                      isPlaying={isPlaying}
                      interactive={false}
                      flush
                      className="w-full aspect-square object-cover"
                    />
                  </div>

                  <div className="relative z-10 flex shrink-0 grow flex-col justify-start gap-4 px-3.5 pt-5 pb-3.5 sm:px-4 sm:pt-6 sm:pb-4">
                    <div className="min-w-0 shrink-0">
                      <h2 className="font-youtube text-sm font-bold tracking-[-0.015em] text-slate-950 sm:text-[15px] dark:text-[#e5e5e5]">
                        <MarqueeText text={displayTitle} mode="auto" />
                      </h2>
                      {lyrics.artist && (
                        <p className="font-youtube mt-0.5 truncate text-xs font-normal text-slate-500 dark:text-[#8c8c8c]">
                          {lyrics.artist}
                        </p>
                      )}
                    </div>

                    <div className="w-full shrink-0 space-y-1.5">
                      <div
                        role="progressbar"
                        aria-label="Progreso de reproducción"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(safeDuration)}
                        aria-valuenow={Math.round(safeCurrentTime)}
                        aria-valuetext={`${formatTime(safeCurrentTime)} de ${formatTime(safeDuration)}`}
                        className="relative h-1 w-full rounded-full bg-slate-300/65 dark:bg-[#2b2b2b]"
                      >
                        <div
                          className="h-full rounded-full bg-slate-600/80 dark:bg-[#d4d4d4]/85"
                          style={{ width: `${recordingProgressPercent}%` }}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.2)] dark:bg-[#e5e5e5] dark:shadow-[0_1px_2px_rgba(0,0,0,0.5)]"
                          style={{
                            left: `clamp(4px, ${recordingProgressPercent}%, calc(100% - 4px))`,
                          }}
                        />
                      </div>
                      <div className="mono-code flex items-center justify-between text-[10.5px] leading-none tabular-nums text-slate-500 dark:text-[#8c8c8c]">
                        <span>{formatTime(safeCurrentTime)}</span>
                        <span>{formatTime(safeDuration)}</span>
                      </div>
                    </div>

                    <div className="w-full shrink-0">
                      <VisualizerCanvas
                        audioRef={audioRef}
                        isPlaying={isPlaying}
                        isDemo={isDemo}
                        isDark={isDark}
                        accentRgb={ambientRgb}
                        onEnergyChange={handleEnergyChange}
                        className="h-12"
                      />
                    </div>
                  </div>
                </aside>

                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                  <LyricsStage
                    lyrics={lyrics}
                    activeIndex={activeIndex}
                    currentTime={currentTime}
                    syncOffset={syncOffset}
                    mode={mode}
                    isPlaying={isPlaying}
                    isDemo={isDemo}
                    audioRef={audioRef}
                    demoClockRef={demoClockRef}
                    onLineClick={seekToLine}
                    editorTheme={editorTheme}
                    fillHeight
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="studio-surface flex shrink-0 items-center gap-3.5 overflow-hidden rounded-2xl pr-4">
                  <CoverArt
                    coverUrl={coverUrl}
                    title={displayTitle}
                    isPlaying={isPlaying}
                    interactive={false}
                    flush
                    logoSize="compact"
                    className="aspect-square h-20 w-20 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-youtube text-sm font-bold tracking-[-0.015em] text-slate-950 dark:text-[#e5e5e5]">
                      <MarqueeText text={displayTitle} mode="auto" />
                    </h2>
                    {lyrics.artist && (
                      <p className="font-youtube mt-0.5 truncate text-xs font-normal text-slate-500 dark:text-[#8c8c8c]">
                        {lyrics.artist}
                      </p>
                    )}
                  </div>
                </div>

                <LyricsStage
                  lyrics={lyrics}
                  activeIndex={activeIndex}
                  currentTime={currentTime}
                  syncOffset={syncOffset}
                  mode={mode}
                  isPlaying={isPlaying}
                  isDemo={isDemo}
                  audioRef={audioRef}
                  demoClockRef={demoClockRef}
                  onLineClick={seekToLine}
                  editorTheme={editorTheme}
                  fillHeight
                />

                <div className="shrink-0 px-2 py-1">
                  <VisualizerCanvas
                    audioRef={audioRef}
                    isPlaying={isPlaying}
                    isDemo={isDemo}
                    isDark={isDark}
                    accentRgb={ambientRgb}
                    onEnergyChange={handleEnergyChange}
                    className="h-12"
                  />
                </div>
              </>
            )}
            </div>
          </div>
        ) : (
          <div
            key="workspace"
            className={[
              'animate-workspace-enter relative z-10 flex w-full flex-col items-stretch gap-3.5 sm:gap-4',
              isSyncEditorOpen ? 'max-w-[96rem]' : 'max-w-[78rem]',
            ].join(' ')}
          >
            <AppHeader
              trackTitle={displayTitle}
              trackArtist={lyrics.artist}
              theme={theme}
              editorTheme={editorTheme}
              notice={notice}
              onToggleTheme={handleToggleTheme}
              onSelectEditorTheme={handleSelectEditorTheme}
            />

            <div className="flex w-full flex-col gap-4 lg:h-[calc(100vh-7.5rem)] lg:min-h-[38rem] lg:max-h-[48rem] lg:flex-row lg:items-stretch">
              <aside
                aria-label="Panel del reproductor"
                className="studio-surface flex w-full shrink-0 flex-col overflow-hidden rounded-[20px] lg:w-[22.5rem] xl:w-[24rem]"
              >
                <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden">
                  <CoverArt
                    coverUrl={coverUrl}
                    title={displayTitle}
                    isPlaying={isPlaying}
                    interactive
                    flush
                    onSelectCover={handleCoverSelect}
                    onClearCover={handleClearCover}
                    onInvalidFile={handleInvalidCover}
                    className="aspect-square w-full lg:h-full lg:aspect-auto"
                  />
                </div>

                <div className="flex shrink-0 flex-col gap-2.5 p-3.5 pt-2.5 sm:px-4 sm:pb-4">
                  <VisualizerCanvas
                    audioRef={audioRef}
                    isPlaying={isPlaying}
                    isDemo={isDemo}
                    isDark={isDark}
                    accentRgb={ambientRgb}
                    onEnergyChange={handleEnergyChange}
                    className="h-11"
                  />

                  <div className="min-w-0 px-0.5">
                    <h1 className="font-youtube text-[16px] leading-snug font-bold tracking-[-0.015em] text-slate-950 dark:text-[#e5e5e5]">
                      <MarqueeText
                        text={displayTitle}
                        mode="hover"
                        title={displayTitle}
                      />
                    </h1>
                    <p className="font-youtube mt-0.5 truncate text-xs font-normal text-slate-500 dark:text-[#8c8c8c]">
                      {lyrics.artist ?? (isDemo ? 'Pista demo' : 'Artista desconocido')}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <ControlBar
                      embedded
                      isPlaying={isPlaying}
                      currentTime={currentTime}
                      duration={duration}
                      bufferedPercent={isDemo ? 100 : bufferedPercent}
                      volume={volume}
                      isMuted={isMuted}
                      mode={mode}
                      isSyncEditorOpen={isSyncEditorOpen}
                      onTogglePlay={togglePlay}
                      onSeek={seekTo}
                      onVolumeChange={handleVolumeChange}
                      onToggleMute={handleToggleMute}
                      onAudioFileSelect={handleAudioFileSelect}
                      onLrcFileSelect={(file) => {
                        void handleLrcFileSelect(file)
                      }}
                      onOpenLyricsSearch={() => setIsLyricsSearchOpen(true)}
                      onModeChange={setMode}
                      onToggleSyncEditor={() => setIsSyncEditorOpen((prev) => !prev)}
                      onEnterRecordingMode={() => {
                        hideRecordingControlsNow()
                        setIsSyncEditorOpen(false)
                        setIsLyricsSearchOpen(false)
                        setIsRecordingMode(true)
                      }}
                    />
                  </div>
                </div>
              </aside>

              <div className="flex min-h-[26rem] min-w-0 flex-1 flex-col sm:min-h-[30rem] lg:min-h-0">
                <LyricsStage
                  lyrics={lyrics}
                  activeIndex={activeIndex}
                  currentTime={currentTime}
                  syncOffset={syncOffset}
                  mode={mode}
                  isPlaying={isPlaying}
                  isDemo={isDemo}
                  audioRef={audioRef}
                  demoClockRef={demoClockRef}
                  onLineClick={seekToLine}
                  editorTheme={editorTheme}
                  fillHeight
                />
              </div>

              <SyncEditor
                isOpen={isSyncEditorOpen}
                currentTime={currentTime}
                currentLyrics={lyrics}
                syncOffset={syncOffset}
                onSyncOffsetChange={handleSyncOffsetChange}
                onApplyLyrics={applyParsedLyrics}
                onClose={() => setIsSyncEditorOpen(false)}
              />
            </div>
          </div>
        )}

        <LyricsSearchPopover
          isOpen={isLyricsSearchOpen}
          initialQuery={searchInitialQuery}
          onSelectTrack={handleSelectSearchTrack}
          onClose={() => setIsLyricsSearchOpen(false)}
        />
      </main>
    </MotionConfig>
  )
}

export default App
