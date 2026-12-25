import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { MotionConfig, motion } from 'motion/react'
import {
  AudioLines,
  Maximize2,
  Minimize2,
  Monitor,
  SlidersHorizontal,
  Smartphone,
  X,
} from 'lucide-react'
import { AmbientParticlesCanvas } from './components/AmbientParticlesCanvas'
import { AppHeader } from './components/AppHeader'
import { ControlBar } from './components/ControlBar'
import { CoverArt } from './components/CoverArt'
import { LyricsStage, type LyricsStageMode } from './components/LyricsStage'
import { MarqueeText } from './components/MarqueeText'
import { RecordingEffectSelector } from './components/RecordingEffectSelector'
import { RotateDeviceOverlay } from './components/RotateDeviceOverlay'
import { SeekBar } from './components/SeekBar'
import { StylePickerPopover } from './components/StylePickerPopover'
import {
  ToastContainer,
  type ToastItem,
  type ToastKind,
} from './components/ToastContainer'
import { VisualizerCanvas } from './components/VisualizerCanvas'

const SyncEditor = lazy(() =>
  import('./components/SyncEditor').then((m) => ({ default: m.SyncEditor })),
)
const LyricsSearchPopover = lazy(() =>
  import('./components/LyricsSearchPopover').then((m) => ({
    default: m.LyricsSearchPopover,
  })),
)
const TranslationPopover = lazy(() =>
  import('./components/TranslationPopover').then((m) => ({
    default: m.TranslationPopover,
  })),
)
const PosterModal = lazy(() =>
  import('./components/PosterModal').then((m) => ({ default: m.PosterModal })),
)
import {
  getCursorStyle,
  loadCursorStyleId,
  saveCursorStyleId,
  type CursorStyleId,
} from './config/cursorStyles'
import {
  getEditorLanguage,
  loadEditorLanguageId,
  saveEditorLanguageId,
  type EditorLanguageId,
} from './config/editorLanguages'
import {
  DEFAULT_DARK_EDITOR_THEME_ID,
  DEFAULT_LIGHT_EDITOR_THEME_ID,
  getEditorTheme,
  loadEditorThemeId,
  saveEditorThemeId,
  type EditorThemeId,
} from './config/editorThemes'
import {
  loadRecordingEffectId,
  saveRecordingEffectId,
  type RecordingEffectId,
} from './config/recordingEffects'
import {
  loadSeekBarStyleId,
  saveSeekBarStyleId,
  SEEKBAR_STYLES,
  type SeekBarStyleId,
} from './config/seekBarStyles'
import {
  loadVisualizerStyleId,
  saveVisualizerStyleId,
  VISUALIZER_STYLES,
  type VisualizerStyleId,
} from './config/visualizerStyles'
import { demoLyrics } from './data/demoLyrics'
import { useTheme } from './hooks/useTheme'
import { fetchCoverArt } from './utils/coverArt'
import {
  DEFAULT_DARK_AMBIENT_RGB,
  DEFAULT_LIGHT_AMBIENT_RGB,
  extractDominantColor,
  formatRgbTriplet,
  isExternalHttpUrl,
} from './utils/dominantColor'
import { extractAudioFileMetadata } from './utils/id3Parser'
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
  buildSessionBackupFilename,
  createSessionBackup,
  serializeSessionBackup,
  validateAndParseSessionBackup,
} from './utils/sessionBackup'
import {
  createDemoTab,
  createTabId,
  getLyricsDuration,
  getTabDisplayTitle,
  loadSessionTabs,
  removeSessionTab,
  saveSessionTabs,
  type SessionTab,
} from './utils/sessionTabs'
import {
  clampSyncOffset,
  getSyncOffsetSongKey,
  loadSyncOffset,
  saveSyncOffset,
} from './utils/syncOffsetStorage'
import {
  countValidTranslations,
  loadShowTranslation,
  saveShowTranslation,
} from './utils/translations'

type AspectRatio = '16:9' | '9:16'

const SEEK_STEP_SECONDS = 5
const DEFAULT_VOLUME = 0.8
const RECORDING_CONTROLS_HIDE_DELAY_MS = 1500
const CROSSFADE_OUT_MS = 300
const CROSSFADE_IN_MS = 380
const FADE_OUT_ONLY_MS = 500
const MAX_VISIBLE_TOASTS = 4

interface PendingCoverFetch {
  tabId: string
  query: string
  fallbackQuery: string
  rawFileName: string
  controller: AbortController
  id3Done: boolean
  embeddedCoverBlob: Blob | null
  metadataLoaded: boolean
  durationSeconds?: number
  started: boolean
}

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').trim() || filename
}

function revokeBlobUrl(url: string | null | undefined) {
  if (url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url)
  }
}

interface LockableScreenOrientation {
  lock?: (orientation: string) => Promise<void> | void
}

function tryLockLandscapeOrientation(options?: { touchOnly?: boolean }): void {
  if (typeof window === 'undefined') return
  if (
    options?.touchOnly &&
    !window.matchMedia?.('(pointer: coarse)').matches
  ) {
    return
  }
  try {
    const orientation = (
      window.screen as Screen & { orientation?: LockableScreenOrientation }
    )?.orientation
    const result = orientation?.lock?.('landscape')
    if (result && typeof result.catch === 'function') {
      result.catch(() => {})
    }
  } catch {
    // Ignore unsupported orientation lock errors silently
  }
}

function createInitialSessionState(): {
  tabs: SessionTab[]
  activeTabId: string
} {
  const restored = loadSessionTabs()
  if (restored && restored.tabs.length > 0) {
    return restored
  }
  const demoKey = getSyncOffsetSongKey({
    audioFileName: null,
    title: demoLyrics.title,
    artist: demoLyrics.artist,
  })
  const demoOffset = demoKey ? loadSyncOffset(demoKey) : 0
  const demoTab = createDemoTab(demoLyrics, demoOffset, demoKey)
  return {
    tabs: [demoTab],
    activeTabId: demoTab.id,
  }
}

export function App() {
  const { theme, isDark, setTheme, toggleTheme } = useTheme()

  const [initialSession] = useState(createInitialSessionState)
  const [tabs, setTabs] = useState<SessionTab[]>(initialSession.tabs)
  const [activeTabId, setActiveTabId] = useState<string>(
    initialSession.activeTabId,
  )

  const initialActiveTab =
    initialSession.tabs.find((tab) => tab.id === initialSession.activeTabId) ??
    initialSession.tabs[0]!

  const [mode, setMode] = useState<LyricsStageMode>('ide')
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(initialActiveTab.savedTime)
  const [duration, setDuration] = useState(initialActiveTab.duration)
  const [bufferedPercent, setBufferedPercent] = useState(100)
  const [volume, setVolume] = useState(DEFAULT_VOLUME)
  const [isMuted, setIsMuted] = useState(false)
  const [isRecordingMode, setIsRecordingMode] = useState(false)
  const [recordingEffectId, setRecordingEffectId] = useState<RecordingEffectId>(
    loadRecordingEffectId,
  )
  const [visualizerStyleId, setVisualizerStyleId] =
    useState<VisualizerStyleId>(loadVisualizerStyleId)
  const [seekBarStyleId, setSeekBarStyleId] =
    useState<SeekBarStyleId>(loadSeekBarStyleId)
  const [isRecordingMenuOpen, setIsRecordingMenuOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  )
  const [savedEditorThemeId, setSavedEditorThemeId] =
    useState<EditorThemeId | null>(loadEditorThemeId)
  const [editorLanguageId, setEditorLanguageId] = useState<EditorLanguageId>(
    loadEditorLanguageId,
  )
  const [cursorStyleId, setCursorStyleId] =
    useState<CursorStyleId>(loadCursorStyleId)
  const [showTranslation, setShowTranslation] = useState<boolean>(
    loadShowTranslation,
  )
  const [isTranslationEditorOpen, setIsTranslationEditorOpen] = useState(false)
  const [showRecordingControls, setShowRecordingControls] = useState(false)
  const [isSyncEditorOpen, setIsSyncEditorOpen] = useState(false)
  const [hasOpenedSyncEditor, setHasOpenedSyncEditor] = useState(false)
  const [isLyricsSearchOpen, setIsLyricsSearchOpen] = useState(false)
  const [hasOpenedLyricsSearch, setHasOpenedLyricsSearch] = useState(false)
  const [hasOpenedTranslation, setHasOpenedTranslation] = useState(false)
  const [isPosterOpen, setIsPosterOpen] = useState(false)
  const [hasOpenedPoster, setHasOpenedPoster] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )
  const [ambientRgb, setAmbientRgb] = useState(() =>
    formatRgbTriplet(DEFAULT_DARK_AMBIENT_RGB),
  )
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9')
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const mainRef = useRef<HTMLElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const demoClockRef = useRef<{ startMs: number; offset: number } | null>(null)
  const pulseEnergyRef = useRef(0)
  const pulseActiveRef = useRef(false)
  const prefersReducedMotionRef = useRef(false)
  const tabsRef = useRef<SessionTab[]>(tabs)
  const activeTabIdRef = useRef<string>(activeTabId)
  const tabControllersRef = useRef<Map<string, AbortController>>(new Map())
  const pendingCoversRef = useRef<Map<string, PendingCoverFetch>>(new Map())
  const pendingSeekTimeRef = useRef<number | null>(null)
  const lastActiveIndexRef = useRef(-1)
  const previousVolumeRef = useRef(DEFAULT_VOLUME)
  const recordingHideTimerRef = useRef<number | null>(null)
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null)
  const openRecordingMenusRef = useRef<Set<string>>(new Set())
  const recordingEffectMenuOpenRef = useRef(false)
  const fadeRafRef = useRef<number | null>(null)
  const fadeTokenRef = useRef(0)
  const pendingFadeInRef = useRef(false)
  const targetVolumeRef = useRef(volume)
  const isMutedRef = useRef(isMuted)
  const toastCounterRef = useRef(0)

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id))
  }, [])

  const pushToast = useCallback(
    (
      message: string,
      kind: ToastKind = 'info',
      options?: { id?: string; durationMs?: number },
    ) => {
      const id = options?.id ?? `toast-${++toastCounterRef.current}`
      const nonce = ++toastCounterRef.current
      setToasts((prev) => {
        const existingIndex = prev.findIndex((item) => item.id === id)
        if (existingIndex !== -1) {
          const updated = [...prev]
          updated[existingIndex] = {
            id,
            kind,
            message,
            durationMs: options?.durationMs,
            nonce,
          }
          return updated
        }
        const next: ToastItem[] = [
          ...prev,
          { id, kind, message, durationMs: options?.durationMs, nonce },
        ]
        return next.length > MAX_VISIBLE_TOASTS
          ? next.slice(next.length - MAX_VISIBLE_TOASTS)
          : next
      })
    },
    [],
  )

  const cancelAudioFade = useCallback((restoreVolume = true) => {
    fadeTokenRef.current += 1
    pendingFadeInRef.current = false
    if (fadeRafRef.current !== null) {
      window.cancelAnimationFrame(fadeRafRef.current)
      fadeRafRef.current = null
    }
    if (restoreVolume && audioRef.current) {
      audioRef.current.volume = isMutedRef.current ? 0 : targetVolumeRef.current
    }
  }, [])

  const animateAudioVolume = useCallback(
    (
      audio: HTMLAudioElement,
      from: number,
      to: number,
      durationMs: number,
      token: number,
      onComplete?: () => void,
    ) => {
      if (fadeRafRef.current !== null) {
        window.cancelAnimationFrame(fadeRafRef.current)
        fadeRafRef.current = null
      }

      const startTime = performance.now()
      const clampedFrom = Math.max(0, Math.min(1, from))
      const clampedTo = Math.max(0, Math.min(1, to))
      audio.volume = clampedFrom

      const step = (now: number) => {
        if (fadeTokenRef.current !== token) return
        const progress = Math.min(1, (now - startTime) / durationMs)
        const eased =
          clampedTo < clampedFrom
            ? 1 - Math.pow(1 - progress, 2)
            : 1 - Math.pow(1 - progress, 1.8)
        audio.volume = Math.max(
          0,
          Math.min(1, clampedFrom + (clampedTo - clampedFrom) * eased),
        )
        if (progress < 1) {
          fadeRafRef.current = window.requestAnimationFrame(step)
        } else {
          fadeRafRef.current = null
          onComplete?.()
        }
      }

      fadeRafRef.current = window.requestAnimationFrame(step)
    },
    [],
  )

  useEffect(() => {
    targetVolumeRef.current = volume
  }, [volume])

  useEffect(() => {
    isMutedRef.current = isMuted
  }, [isMuted])

  useEffect(() => {
    tabsRef.current = tabs
  }, [tabs])

  useEffect(() => {
    activeTabIdRef.current = activeTabId
  }, [activeTabId])

  useEffect(() => {
    recordingEffectMenuOpenRef.current = isRecordingMenuOpen
  }, [isRecordingMenuOpen])

  useEffect(() => {
    saveSessionTabs(tabs, activeTabId)
  }, [tabs, activeTabId])

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? tabs[0]!,
    [tabs, activeTabId],
  )

  const lyrics = activeTab.lyrics
  const audioUrl = activeTab.audioUrl
  const audioFileName = activeTab.audioFileName
  const coverUrl = activeTab.coverUrl
  const syncOffset = activeTab.syncOffset
  const translations = activeTab.translations

  const isDemo = audioUrl === null && audioFileName === null
  const needsAudioReload = audioUrl === null && audioFileName !== null

  const editorTheme = useMemo(
    () => getEditorTheme(savedEditorThemeId, theme),
    [savedEditorThemeId, theme],
  )
  const editorLanguage = useMemo(
    () => getEditorLanguage(editorLanguageId),
    [editorLanguageId],
  )
  const cursorStyle = useMemo(
    () => getCursorStyle(cursorStyleId),
    [cursorStyleId],
  )

  const updateTabById = useCallback(
    (tabId: string, updater: (tab: SessionTab) => SessionTab) => {
      setTabs((prev) =>
        prev.map((tab) => (tab.id === tabId ? updater(tab) : tab)),
      )
    },
    [],
  )

  const handleSelectEditorTheme = useCallback(
    (nextId: EditorThemeId) => {
      setSavedEditorThemeId(nextId)
      saveEditorThemeId(nextId)
      const nextTheme = getEditorTheme(nextId, theme)
      pushToast(`Tema cambiado a ${nextTheme.name}`, 'info', {
        id: 'editor-theme',
      })
    },
    [pushToast, theme],
  )

  const handleSelectEditorLanguage = useCallback(
    (nextId: EditorLanguageId) => {
      setEditorLanguageId(nextId)
      saveEditorLanguageId(nextId)
      const nextLang = getEditorLanguage(nextId)
      pushToast(`Lenguaje cambiado a ${nextLang.name}`, 'info', {
        id: 'editor-language',
      })
    },
    [pushToast],
  )

  const handleSelectCursorStyle = useCallback((nextId: CursorStyleId) => {
    setCursorStyleId(nextId)
    saveCursorStyleId(nextId)
  }, [])

  const handleSelectRecordingEffect = useCallback(
    (nextId: RecordingEffectId) => {
      setRecordingEffectId(nextId)
      saveRecordingEffectId(nextId)
    },
    [],
  )

  const handleSelectVisualizerStyle = useCallback(
    (nextId: VisualizerStyleId) => {
      setVisualizerStyleId(nextId)
      saveVisualizerStyleId(nextId)
    },
    [],
  )

  const handleSelectSeekBarStyle = useCallback((nextId: SeekBarStyleId) => {
    setSeekBarStyleId(nextId)
    saveSeekBarStyleId(nextId)
  }, [])

  const handleSetShowTranslation = useCallback((next: boolean) => {
    setShowTranslation(next)
    saveShowTranslation(next)
  }, [])

  const handleToggleShowTranslation = useCallback(() => {
    setShowTranslation((prev) => {
      const next = !prev
      saveShowTranslation(next)
      return next
    })
  }, [])

  const handleSaveTranslations = useCallback(
    (nextTranslations: string[]) => {
      updateTabById(activeTabIdRef.current, (tab) => ({
        ...tab,
        translations: nextTranslations,
      }))
      const count = countValidTranslations(nextTranslations)
      pushToast(
        count > 0
          ? `Traducción guardada (${count} ${count === 1 ? 'línea' : 'líneas'})`
          : 'Traducción eliminada',
        count > 0 ? 'success' : 'info',
        { id: 'translations' },
      )
    },
    [pushToast, updateTabById],
  )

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
        if (result && typeof result.then === 'function') {
          result
            .then(() => {
              tryLockLandscapeOrientation({ touchOnly: true })
            })
            .catch(() => {})
        } else {
          tryLockLandscapeOrientation({ touchOnly: true })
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
      setPrefersReducedMotion(event.matches)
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
    if (
      Math.abs(nextValue - pulseEnergyRef.current) >= 0.004 ||
      nextValue === 0
    ) {
      pulseEnergyRef.current = nextValue
      main.style.setProperty('--ambient-pulse', nextValue.toFixed(3))
    }
  }, [])

  const currentSongKey = useMemo(
    () =>
      activeTab.songKey ??
      getSyncOffsetSongKey({
        audioFileName,
        title: lyrics.title,
        artist: lyrics.artist,
      }),
    [activeTab.songKey, audioFileName, lyrics.title, lyrics.artist],
  )

  const handleSyncOffsetChange = useCallback(
    (nextOffset: number) => {
      const clamped = clampSyncOffset(nextOffset)
      updateTabById(activeTabIdRef.current, (tab) => ({
        ...tab,
        syncOffset: clamped,
      }))
      if (currentSongKey) {
        saveSyncOffset(currentSongKey, clamped)
      }
      const formatted =
        Math.abs(clamped) < 0.05
          ? '0.0s'
          : clamped > 0
            ? `+${clamped.toFixed(1)}s`
            : `${clamped.toFixed(1)}s`
      pushToast(`Offset guardado: ${formatted}`, 'info', {
        id: 'sync-offset',
      })
    },
    [currentSongKey, pushToast, updateTabById],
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
    if (recordingEffectMenuOpenRef.current) return
    clearRecordingHideTimer()
    setShowRecordingControls(false)
  }, [clearRecordingHideTimer])

  const revealRecordingControls = useCallback(() => {
    setShowRecordingControls(true)
    clearRecordingHideTimer()
    if (recordingEffectMenuOpenRef.current) return
    recordingHideTimerRef.current = window.setTimeout(() => {
      if (!recordingEffectMenuOpenRef.current) {
        setShowRecordingControls(false)
      }
      recordingHideTimerRef.current = null
    }, RECORDING_CONTROLS_HIDE_DELAY_MS)
  }, [clearRecordingHideTimer])

  const handleRecordingMenuOpenChange = useCallback(
    (menuId: string, isOpen: boolean) => {
      const openMenus = openRecordingMenusRef.current
      if (isOpen) {
        openMenus.add(menuId)
      } else {
        openMenus.delete(menuId)
      }
      const anyOpen = openMenus.size > 0
      setIsRecordingMenuOpen(anyOpen)
      recordingEffectMenuOpenRef.current = anyOpen
      if (anyOpen) {
        clearRecordingHideTimer()
        setShowRecordingControls(true)
      } else {
        revealRecordingControls()
      }
    },
    [clearRecordingHideTimer, revealRecordingControls],
  )

  useEffect(() => {
    if (!isRecordingMode) {
      clearRecordingHideTimer()
      lastPointerPosRef.current = null
    }
    return clearRecordingHideTimer
  }, [isRecordingMode, clearRecordingHideTimer])

  const areRecordingControlsVisible =
    isRecordingMode && (showRecordingControls || isRecordingMenuOpen)

  // Clean up all in-flight fetches and session blob URLs on unmount only
  useEffect(() => {
    const controllers = tabControllersRef.current
    const pendingCovers = pendingCoversRef.current
    return () => {
      cancelAudioFade(false)
      for (const controller of controllers.values()) {
        controller.abort()
      }
      controllers.clear()
      pendingCovers.clear()
      const seenUrls = new Set<string>()
      for (const tab of tabsRef.current) {
        if (tab.audioUrl && !seenUrls.has(tab.audioUrl)) {
          seenUrls.add(tab.audioUrl)
          revokeBlobUrl(tab.audioUrl)
        }
        if (tab.coverUrl && !seenUrls.has(tab.coverUrl)) {
          seenUrls.add(tab.coverUrl)
          revokeBlobUrl(tab.coverUrl)
        }
      }
    }
  }, [cancelAudioFade])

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
    audio.muted = isMuted
    if (pendingFadeInRef.current) {
      audio.volume = 0
      return
    }
    if (fadeRafRef.current === null) {
      audio.volume = volume
    }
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
    if (isDemo || needsAudioReload || !isPlaying) return

    let rafId = 0
    const tick = () => {
      const audio = audioRef.current
      if (audio) {
        const audioTime = audio.currentTime
        const nextIdx = findActiveLineIndex(
          lyrics.lines,
          audioTime + syncOffset,
        )
        if (nextIdx !== lastActiveIndexRef.current) {
          lastActiveIndexRef.current = nextIdx
          setCurrentTime(audioTime)
        }
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [isDemo, needsAudioReload, isPlaying, lyrics.lines, syncOffset])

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
      } else if (audioRef.current && audioUrl) {
        audioRef.current.currentTime = clamped
      }
    },
    [duration, isDemo, isPlaying, audioUrl],
  )

  const seekToLine = useCallback(
    (lineTime: number) => {
      seekTo(Math.max(0, lineTime - syncOffset))
    },
    [seekTo, syncOffset],
  )

  const handlePlay = useCallback((): boolean => {
    if (needsAudioReload) {
      pushToast(
        `Recarga "${audioFileName}" para reproducir esta pestaña.`,
        'warning',
        { id: 'reload-audio', durationMs: 4200 },
      )
      return false
    }

    if (isDemo) {
      setIsPlaying(true)
      return true
    }

    const audio = audioRef.current
    if (!audio) return false

    cancelAudioFade(true)
    void audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false))
    return true
  }, [needsAudioReload, audioFileName, isDemo, pushToast, cancelAudioFade])

  const handlePause = useCallback((): boolean => {
    if (isDemo) {
      setIsPlaying(false)
      return true
    }
    cancelAudioFade(true)
    audioRef.current?.pause()
    setIsPlaying(false)
    return true
  }, [isDemo, cancelAudioFade])

  const togglePlay = useCallback((): boolean => {
    if (isPlaying) {
      return handlePause()
    }
    return handlePlay()
  }, [isPlaying, handlePause, handlePlay])

  const handleVolumeChange = useCallback(
    (nextVolume: number) => {
      cancelAudioFade(false)
      const clamped = Math.max(0, Math.min(1, nextVolume))
      targetVolumeRef.current = clamped
      setVolume(clamped)
      if (clamped > 0) {
        previousVolumeRef.current = clamped
        isMutedRef.current = false
        setIsMuted(false)
        if (audioRef.current) {
          audioRef.current.volume = clamped
          audioRef.current.muted = false
        }
      } else {
        isMutedRef.current = true
        setIsMuted(true)
        if (audioRef.current) {
          audioRef.current.volume = 0
          audioRef.current.muted = true
        }
      }
    },
    [cancelAudioFade],
  )

  const handleToggleMute = useCallback(() => {
    cancelAudioFade(false)
    if (isMuted || volume <= 0) {
      const restored =
        previousVolumeRef.current > 0
          ? previousVolumeRef.current
          : DEFAULT_VOLUME
      targetVolumeRef.current = restored
      isMutedRef.current = false
      setVolume(restored)
      setIsMuted(false)
      if (audioRef.current) {
        audioRef.current.volume = restored
        audioRef.current.muted = false
      }
    } else {
      previousVolumeRef.current = volume
      isMutedRef.current = true
      setIsMuted(true)
      if (audioRef.current) {
        audioRef.current.muted = true
      }
    }
  }, [isMuted, volume, cancelAudioFade])

  const applyParsedLyrics = useCallback(
    (parsed: ParsedLrc) => {
      if (parsed.lines.length === 0) {
        pushToast('La letra no contiene líneas sincronizadas válidas.', 'warning', {
          id: 'lyrics-error',
        })
        return
      }

      const targetId = activeTabIdRef.current
      const targetTab = tabsRef.current.find((tab) => tab.id === targetId)
      const isDemoTab =
        targetTab !== undefined &&
        targetTab.audioUrl === null &&
        targetTab.audioFileName === null
      const nextDuration = isDemoTab
        ? getLyricsDuration(parsed)
        : targetTab?.duration ?? getLyricsDuration(parsed)
      const nextSongKey = targetTab?.audioFileName
        ? targetTab.songKey
        : getSyncOffsetSongKey({
            audioFileName: null,
            title: parsed.title,
            artist: parsed.artist,
          })
      const nextOffset =
        isDemoTab && nextSongKey ? loadSyncOffset(nextSongKey) : targetTab?.syncOffset ?? 0

      updateTabById(targetId, (tab) => ({
        ...tab,
        songKey: tab.audioFileName ? tab.songKey : nextSongKey,
        lyrics: parsed,
        lyricsSource: 'manual',
        syncOffset: isDemoTab ? nextOffset : tab.syncOffset,
        duration: nextDuration,
      }))
      pushToast(`Letra aplicada (${parsed.lines.length} líneas)`, 'success', {
        id: 'lyrics-applied',
      })

      if (isDemoTab) {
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
    [isPlaying, pushToast, updateTabById],
  )

  const applyEmbeddedCoverFallback = useCallback(
    (tabId: string, pending: PendingCoverFetch) => {
      if (pending.controller.signal.aborted) return
      const coverBlob = pending.embeddedCoverBlob
      if (!coverBlob) return

      const latestTab = tabsRef.current.find((tab) => tab.id === tabId)
      if (!latestTab || latestTab.hasManualCover) return

      const embeddedUrl = URL.createObjectURL(coverBlob)
      updateTabById(tabId, (tab) => {
        if (tab.hasManualCover) {
          revokeBlobUrl(embeddedUrl)
          return tab
        }
        revokeBlobUrl(tab.coverUrl)
        return {
          ...tab,
          coverUrl: embeddedUrl,
          hasEmbeddedCover: true,
        }
      })
      pushToast('Portada extraída de ID3', 'success', { id: 'id3-cover' })
    },
    [pushToast, updateTabById],
  )

  const maybeStartCoverFetch = useCallback(
    (tabId: string) => {
      const pending = pendingCoversRef.current.get(tabId)
      if (!pending || pending.started || pending.controller.signal.aborted) return
      if (!pending.id3Done || !pending.metadataLoaded) return

      const cleanupPending = () => {
        pending.embeddedCoverBlob = null
        if (pendingCoversRef.current.get(tabId) === pending) {
          pendingCoversRef.current.delete(tabId)
        }
      }

      const currentTab = tabsRef.current.find((tab) => tab.id === tabId)
      if (!currentTab || currentTab.hasManualCover) {
        pending.started = true
        cleanupPending()
        return
      }

      pending.started = true

      const fetchOptions = {
        signal: pending.controller.signal,
        durationSeconds: pending.durationSeconds,
        rawFileName: pending.rawFileName,
      }

      const runSearch = async (): Promise<string | null> => {
        const primaryUrl = await fetchCoverArt(pending.query, fetchOptions)
        if (primaryUrl || pending.controller.signal.aborted) {
          return primaryUrl
        }
        if (pending.fallbackQuery && pending.fallbackQuery !== pending.query) {
          return fetchCoverArt(pending.fallbackQuery, fetchOptions)
        }
        return null
      }

      void runSearch()
        .catch(() => null)
        .then((artworkUrl) => {
          if (pending.controller.signal.aborted) {
            cleanupPending()
            return
          }
          const latestTab = tabsRef.current.find((tab) => tab.id === tabId)
          if (!latestTab || latestTab.hasManualCover) {
            cleanupPending()
            return
          }
          if (artworkUrl) {
            updateTabById(tabId, (tab) => {
              if (tab.hasManualCover) return tab
              revokeBlobUrl(tab.coverUrl)
              return {
                ...tab,
                coverUrl: artworkUrl,
                hasEmbeddedCover: false,
              }
            })
          } else {
            applyEmbeddedCoverFallback(tabId, pending)
          }
          cleanupPending()
        })
    },
    [applyEmbeddedCoverFallback, updateTabById],
  )

  const handleSelectTab = useCallback(
    (nextTabId: string) => {
      if (nextTabId === activeTabIdRef.current) return
      const targetTab = tabsRef.current.find((tab) => tab.id === nextTabId)
      if (!targetTab) return

      const outgoingId = activeTabIdRef.current
      const outgoingTab = tabsRef.current.find((t) => t.id === outgoingId)
      const audio = audioRef.current
      const isPlayingRealAudio = Boolean(
        audio && outgoingTab?.audioUrl && !audio.paused && isPlaying,
      )

      const finishSwitch = (
        outgoingTime: number,
        shouldFadeInNext: boolean,
      ) => {
        if (audioRef.current) {
          audioRef.current.pause()
          audioRef.current.volume = shouldFadeInNext
            ? 0
            : isMutedRef.current
              ? 0
              : targetVolumeRef.current
        }
        demoClockRef.current = null
        setIsPlaying(false)

        updateTabById(outgoingId, (tab) => ({
          ...tab,
          savedTime: outgoingTime,
        }))

        pendingFadeInRef.current = shouldFadeInNext
        pendingSeekTimeRef.current = targetTab.audioUrl
          ? targetTab.savedTime
          : null
        setActiveTabId(nextTabId)
        setCurrentTime(targetTab.savedTime)
        setDuration(targetTab.duration)
        setBufferedPercent(targetTab.audioUrl ? 0 : 100)
      }

      if (isPlayingRealAudio && audio) {
        cancelAudioFade(false)
        const token = fadeTokenRef.current
        const outgoingStartVolume = isMutedRef.current ? 0 : audio.volume
        const shouldCrossfadeIn = Boolean(
          targetTab.audioUrl && !isMutedRef.current && targetVolumeRef.current > 0,
        )
        const fadeOutDuration = shouldCrossfadeIn
          ? CROSSFADE_OUT_MS
          : FADE_OUT_ONLY_MS

        animateAudioVolume(
          audio,
          outgoingStartVolume,
          0,
          fadeOutDuration,
          token,
          () => {
            const latestOutgoingTime = audioRef.current
              ? audioRef.current.currentTime
              : currentTime
            finishSwitch(latestOutgoingTime, shouldCrossfadeIn)
          },
        )
        return
      }

      cancelAudioFade(true)
      const outgoingTime =
        audio && outgoingTab?.audioUrl ? audio.currentTime : currentTime
      finishSwitch(outgoingTime, false)
    },
    [animateAudioVolume, cancelAudioFade, currentTime, isPlaying, updateTabById],
  )

  const handleCloseTab = useCallback(
    (closingTabId: string) => {
      const prevController = tabControllersRef.current.get(closingTabId)
      if (prevController) {
        prevController.abort()
        tabControllersRef.current.delete(closingTabId)
      }
      pendingCoversRef.current.delete(closingTabId)

      const fallbackKey = getSyncOffsetSongKey({
        audioFileName: null,
        title: demoLyrics.title,
        artist: demoLyrics.artist,
      })
      const fallbackTab = createDemoTab(
        demoLyrics,
        fallbackKey ? loadSyncOffset(fallbackKey) : 0,
        fallbackKey,
      )

      const result = removeSessionTab(
        tabsRef.current,
        activeTabIdRef.current,
        closingTabId,
        fallbackTab,
      )

      if (result.closedTab) {
        const stillUsedUrls = new Set<string>()
        for (const tab of result.tabs) {
          if (tab.audioUrl) stillUsedUrls.add(tab.audioUrl)
          if (tab.coverUrl) stillUsedUrls.add(tab.coverUrl)
        }
        if (
          result.closedTab.audioUrl &&
          !stillUsedUrls.has(result.closedTab.audioUrl)
        ) {
          revokeBlobUrl(result.closedTab.audioUrl)
        }
        if (
          result.closedTab.coverUrl &&
          !stillUsedUrls.has(result.closedTab.coverUrl)
        ) {
          revokeBlobUrl(result.closedTab.coverUrl)
        }
      }

      const closedWasActive = closingTabId === activeTabIdRef.current
      if (closedWasActive) {
        cancelAudioFade(true)
        audioRef.current?.pause()
      }

      setTabs(result.tabs)
      if (closedWasActive) {
        const nextActive =
          result.tabs.find((tab) => tab.id === result.activeTabId) ??
          result.tabs[0]!
        pendingSeekTimeRef.current = nextActive.audioUrl
          ? nextActive.savedTime
          : null
        demoClockRef.current = null
        setIsPlaying(false)
        setActiveTabId(nextActive.id)
        setCurrentTime(nextActive.savedTime)
        setDuration(nextActive.duration)
        setBufferedPercent(nextActive.audioUrl ? 0 : 100)
      }
    },
    [cancelAudioFade],
  )

  const handleAudioFileSelect = useCallback(
    (file: File) => {
      cancelAudioFade(true)
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
      }

      const outgoingId = activeTabIdRef.current
      const outgoingTime =
        audioRef.current &&
        tabsRef.current.find((t) => t.id === outgoingId)?.audioUrl
          ? audioRef.current.currentTime
          : currentTime

      const nextAudioUrl = URL.createObjectURL(file)
      const nextFileName = stripFileExtension(file.name)
      const nextSongKey = getSyncOffsetSongKey({
        audioFileName: nextFileName,
      })

      const existingTab = nextSongKey
        ? tabsRef.current.find((tab) => tab.songKey === nextSongKey)
        : undefined

      const targetTabId = existingTab ? existingTab.id : createTabId('track')

      // Cancel any previous in-flight fetches for the target tab
      const prevController = tabControllersRef.current.get(targetTabId)
      if (prevController) {
        prevController.abort()
      }
      const controller = new AbortController()
      tabControllersRef.current.set(targetTabId, controller)

      const fallbackQuery = cleanTrackQuery(file.name)
      pendingCoversRef.current.set(targetTabId, {
        tabId: targetTabId,
        query: fallbackQuery,
        fallbackQuery,
        rawFileName: file.name,
        controller,
        id3Done: false,
        embeddedCoverBlob: null,
        metadataLoaded: false,
        started: false,
      })

      if (existingTab) {
        revokeBlobUrl(existingTab.audioUrl)
        setTabs((prev) =>
          prev.map((tab) => {
            if (tab.id === outgoingId && outgoingId !== existingTab.id) {
              return { ...tab, savedTime: outgoingTime }
            }
            if (tab.id === existingTab.id) {
              return {
                ...tab,
                audioUrl: nextAudioUrl,
                audioFileName: nextFileName,
                savedTime: 0,
              }
            }
            return tab
          }),
        )
      } else {
        const storedOffset = nextSongKey ? loadSyncOffset(nextSongKey) : 0
        const newTab: SessionTab = {
          id: targetTabId,
          songKey: nextSongKey,
          audioFileName: nextFileName,
          audioUrl: nextAudioUrl,
          coverUrl: null,
          hasManualCover: false,
          hasEmbeddedCover: false,
          lyrics: { title: nextFileName, lines: [] },
          lyricsSource: 'auto',
          translations: [],
          syncOffset: storedOffset,
          savedTime: 0,
          duration: 0,
        }
        setTabs((prev) => [
          ...prev.map((tab) =>
            tab.id === outgoingId ? { ...tab, savedTime: outgoingTime } : tab,
          ),
          newTab,
        ])
      }

      pendingSeekTimeRef.current = 0
      demoClockRef.current = null
      setActiveTabId(targetTabId)
      setIsPlaying(false)
      setCurrentTime(0)
      setDuration(existingTab?.duration ?? 0)
      setBufferedPercent(0)

      // Step 1: Parse local ID3v2 tags (title, artist, album, embedded APIC/PIC cover)
      // to enrich iTunes Search API and LRCLIB queries; keep embedded art only as fallback.
      void extractAudioFileMetadata(file).then((id3) => {
        if (controller.signal.aborted) return

        const pending = pendingCoversRef.current.get(targetTabId)
        const id3Title = id3.title?.trim()
        const id3Artist = id3.artist?.trim()
        const id3Album = id3.album?.trim()
        const id3Query =
          id3Title && id3Artist
            ? `${id3Artist} ${id3Title}`
            : id3Title || fallbackQuery
        const coverBaseQuery =
          id3Title && id3Artist
            ? `${id3Title} ${id3Artist}`
            : id3Title ||
              (id3Artist &&
              !fallbackQuery.toLowerCase().includes(id3Artist.toLowerCase())
                ? `${fallbackQuery} ${id3Artist}`
                : fallbackQuery)
        const coverQuery =
          id3Album &&
          id3Album.toLowerCase() !== id3Title?.toLowerCase() &&
          id3Album.toLowerCase() !== id3Artist?.toLowerCase()
            ? `${coverBaseQuery} ${id3Album}`
            : coverBaseQuery

        if (id3Title || id3Artist || id3Album) {
          updateTabById(targetTabId, (tab) => ({
            ...tab,
            album: id3Album ?? tab.album,
            lyrics:
              tab.lyricsSource === 'manual'
                ? tab.lyrics
                : {
                    ...tab.lyrics,
                    title: id3Title ?? tab.lyrics.title,
                    artist: id3Artist ?? tab.lyrics.artist,
                  },
          }))
        }

        if (pending) {
          pending.id3Done = true
          pending.embeddedCoverBlob = id3.coverBlob ?? null
          if (coverQuery) {
            pending.query = coverQuery
          }
          if (coverBaseQuery) {
            pending.fallbackQuery = coverBaseQuery
          }
          maybeStartCoverFetch(targetTabId)
        }

        // Step 2: Background exact-match lyrics auto-fetch when the tab doesn't have manual .lrc
        const refreshedTab = tabsRef.current.find((tab) => tab.id === targetTabId)
        const shouldFetchLyrics =
          refreshedTab &&
          refreshedTab.lyricsSource !== 'manual' &&
          refreshedTab.lyrics.lines.length === 0

        if (shouldFetchLyrics && id3Query) {
          void searchLrclib(id3Query, {
            signal: controller.signal,
            limit: 8,
          })
            .then((results) => {
              if (controller.signal.aborted) return
              const latest = tabsRef.current.find(
                (tab) => tab.id === targetTabId,
              )
              if (!latest || latest.lyricsSource === 'manual') return

              const match = findBestSyncedMatch(results, id3Query)
              if (!match?.syncedLyrics) return

              const parsed = parseLrc(match.syncedLyrics)
              if (parsed.lines.length === 0) return

              updateTabById(targetTabId, (tab) => {
                if (tab.lyricsSource === 'manual') return tab
                return {
                  ...tab,
                  lyricsSource: 'auto',
                  lyrics: {
                    title: parsed.title ?? id3Title ?? match.trackName,
                    artist: parsed.artist ?? id3Artist ?? match.artistName,
                    lines: parsed.lines,
                  },
                }
              })
            })
            .catch(() => {
              // Silent failure: never block playback or disturb the user.
            })
        }
      })
    },
    [cancelAudioFade, currentTime, maybeStartCoverFetch, updateTabById],
  )

  const handleLrcFileSelect = useCallback(
    async (file: File) => {
      const targetTabId = activeTabIdRef.current
      try {
        const raw = await file.text()
        if (targetTabId !== activeTabIdRef.current) return

        const parsed = parseLrc(raw)
        if (parsed.lines.length === 0) {
          pushToast(
            'El archivo .lrc no contiene líneas sincronizadas válidas.',
            'warning',
            { id: 'lyrics-error' },
          )
          return
        }

        applyParsedLyrics(parsed)
      } catch {
        if (targetTabId !== activeTabIdRef.current) return
        pushToast('No se pudo leer el archivo .lrc.', 'warning', {
          id: 'lyrics-error',
        })
      }
    },
    [applyParsedLyrics, pushToast],
  )

  const handleSelectSearchTrack = useCallback(
    (track: LrclibTrack) => {
      if (!track.syncedLyrics) return
      const parsed = parseLrc(track.syncedLyrics)
      if (parsed.lines.length === 0) {
        pushToast(
          'La letra seleccionada no contiene líneas sincronizadas válidas.',
          'warning',
          { id: 'lyrics-error' },
        )
        return
      }

      applyParsedLyrics({
        title: parsed.title ?? track.trackName,
        artist: parsed.artist ?? track.artistName,
        lines: parsed.lines,
      })
      setIsLyricsSearchOpen(false)
    },
    [applyParsedLyrics, pushToast],
  )

  const handleCoverSelect = useCallback(
    (file: File) => {
      const targetTabId = activeTabIdRef.current
      const nextUrl = URL.createObjectURL(file)
      updateTabById(targetTabId, (tab) => {
        revokeBlobUrl(tab.coverUrl)
        return {
          ...tab,
          coverUrl: nextUrl,
          hasManualCover: true,
        }
      })
      pushToast('Portada actualizada', 'success', { id: 'cover-updated' })
    },
    [pushToast, updateTabById],
  )

  const handleClearCover = useCallback(() => {
    const targetTabId = activeTabIdRef.current
    updateTabById(targetTabId, (tab) => {
      revokeBlobUrl(tab.coverUrl)
      return {
        ...tab,
        coverUrl: null,
        hasManualCover: false,
        hasEmbeddedCover: false,
      }
    })
  }, [updateTabById])

  const handleInvalidCover = useCallback(() => {
    pushToast(
      'Formato de portada no compatible. Usa .jpg, .png o .webp.',
      'warning',
      { id: 'cover-invalid' },
    )
  }, [pushToast])

  const handleExportSession = useCallback(() => {
    try {
      const payload = createSessionBackup({
        tabs: tabsRef.current,
        activeTabId: activeTabIdRef.current,
        preferences: {
          theme,
          editorThemeId: editorTheme.id,
          editorLanguageId,
          cursorStyleId,
          recordingEffectId,
          showTranslation,
        },
      })
      const json = serializeSessionBackup(payload)
      const filename = buildSessionBackupFilename()
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)

      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()

      window.setTimeout(() => URL.revokeObjectURL(url), 1000)

      const count = payload.tabs.length
      pushToast(
        `Sesión exportada (${count} ${count === 1 ? 'pestaña' : 'pestañas'})`,
        'success',
        { id: 'session-export' },
      )
    } catch {
      pushToast('No se pudo exportar la sesión.', 'warning', {
        id: 'session-export',
      })
    }
  }, [
    cursorStyleId,
    editorLanguageId,
    editorTheme.id,
    pushToast,
    recordingEffectId,
    showTranslation,
    theme,
  ])

  const handleImportSessionFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text()
        const result = validateAndParseSessionBackup(text)
        if (!result.ok) {
          pushToast(result.error, 'warning', {
            id: 'session-import',
            durationMs: 4200,
          })
          return
        }

        cancelAudioFade(true)
        if (audioRef.current) {
          audioRef.current.pause()
        }
        demoClockRef.current = null
        setIsPlaying(false)

        for (const controller of tabControllersRef.current.values()) {
          controller.abort()
        }
        tabControllersRef.current.clear()
        pendingCoversRef.current.clear()
        const oldUrls = new Set<string>()
        for (const tab of tabsRef.current) {
          if (tab.audioUrl) oldUrls.add(tab.audioUrl)
          if (tab.coverUrl) oldUrls.add(tab.coverUrl)
        }
        for (const url of oldUrls) {
          revokeBlobUrl(url)
        }

        const { tabs: nextTabs, activeTabId: nextActiveId, preferences } =
          result.data

        const nextActiveTab =
          nextTabs.find((tab) => tab.id === nextActiveId) ?? nextTabs[0]!

        pendingSeekTimeRef.current = null
        setTabs(nextTabs)
        setActiveTabId(nextActiveTab.id)
        setCurrentTime(0)
        setDuration(nextActiveTab.duration)
        setBufferedPercent(100)

        setTheme(preferences.theme)
        setSavedEditorThemeId(preferences.editorThemeId)
        saveEditorThemeId(preferences.editorThemeId)
        setEditorLanguageId(preferences.editorLanguageId)
        saveEditorLanguageId(preferences.editorLanguageId)
        setCursorStyleId(preferences.cursorStyleId)
        saveCursorStyleId(preferences.cursorStyleId)
        setRecordingEffectId(preferences.recordingEffectId)
        saveRecordingEffectId(preferences.recordingEffectId)
        setShowTranslation(preferences.showTranslation)
        saveShowTranslation(preferences.showTranslation)

        pushToast(
          `Sesión importada (${nextTabs.length} ${nextTabs.length === 1 ? 'pestaña' : 'pestañas'})`,
          'success',
          { id: 'session-import' },
        )
      } catch {
        pushToast('No se pudo leer el archivo de sesión.', 'warning', {
          id: 'session-import',
          durationMs: 4200,
        })
      }
    },
    [cancelAudioFade, pushToast, setTheme],
  )

  const shortcutHandlersRef = useRef({
    togglePlay,
    toggleFullscreen,
    seekBy: (delta: number) => seekTo(currentTime + delta),
    isRecordingMode,
    isLyricsSearchOpen,
    isTranslationEditorOpen,
    isPosterOpen,
  })

  useEffect(() => {
    shortcutHandlersRef.current = {
      togglePlay,
      toggleFullscreen,
      seekBy: (delta: number) => seekTo(currentTime + delta),
      isRecordingMode,
      isLyricsSearchOpen,
      isTranslationEditorOpen,
      isPosterOpen,
    }
  }, [
    togglePlay,
    toggleFullscreen,
    seekTo,
    currentTime,
    isRecordingMode,
    isLyricsSearchOpen,
    isTranslationEditorOpen,
    isPosterOpen,
  ])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        shortcutHandlersRef.current.isLyricsSearchOpen ||
        shortcutHandlersRef.current.isTranslationEditorOpen ||
        shortcutHandlersRef.current.isPosterOpen
      ) {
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
        openRecordingMenusRef.current.clear()
        recordingEffectMenuOpenRef.current = false
        setIsRecordingMenuOpen(false)
        setShowRecordingControls(false)
        setIsRecordingMode((prev) => {
          const next = !prev
          if (next) {
            setIsSyncEditorOpen(false)
            setIsTranslationEditorOpen(false)
          }
          return next
        })
        return
      }

      if (
        event.key === 'Escape' &&
        shortcutHandlersRef.current.isRecordingMode
      ) {
        event.preventDefault()
        clearRecordingHideTimer()
        openRecordingMenusRef.current.clear()
        recordingEffectMenuOpenRef.current = false
        setIsRecordingMenuOpen(false)
        setShowRecordingControls(false)
        setIsRecordingMode(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [clearRecordingHideTimer])

  const displayTitle = getTabDisplayTitle(activeTab)
  const searchInitialQuery = useMemo(
    () => buildDefaultSearchQuery(lyrics.title, lyrics.artist, audioFileName),
    [lyrics.title, lyrics.artist, audioFileName],
  )

  const recordingFrameEffectClass =
    recordingEffectId === 'aurora'
      ? 'recording-frame-aurora'
      : recordingEffectId === 'neon-border'
        ? 'recording-frame-neon'
        : recordingEffectId === 'cover-blur'
          ? 'recording-frame-cover-blur'
          : recordingEffectId === 'crt'
            ? 'recording-frame-crt'
            : recordingEffectId === 'minimal'
              ? 'recording-frame-minimal'
              : recordingEffectId === 'particles'
                ? 'recording-frame-particles'
                : 'recording-frame-glow'

  const renderRecordingBackdrop = () => {
    switch (recordingEffectId) {
      case 'particles':
        return (
          <div
            className="absolute inset-0 overflow-hidden"
            style={{
              background: isDark
                ? 'radial-gradient(ellipse 72% 68% at 50% 50%, rgba(var(--ambient-rgb), 0.14), rgba(10, 10, 12, 0) 76%)'
                : 'radial-gradient(ellipse 72% 68% at 50% 50%, rgba(var(--ambient-rgb), 0.12), transparent 76%)',
            }}
          >
            <AmbientParticlesCanvas
              energyRef={pulseEnergyRef}
              accentRgb={ambientRgb}
              isDark={isDark}
              isPlaying={isPlaying}
              prefersReducedMotion={prefersReducedMotion}
              aspectRatio={aspectRatio}
            />
          </div>
        )
      case 'aurora':
        return (
          <div className="absolute inset-0 overflow-hidden">
            <div className="recording-aurora-blob-a absolute -top-24 left-[4%] h-[34rem] w-[34rem] rounded-full sm:h-[42rem] sm:w-[42rem]" />
            <div className="recording-aurora-blob-b absolute right-[2%] -bottom-24 h-[36rem] w-[36rem] rounded-full sm:h-[44rem] sm:w-[44rem]" />
            <div className="recording-aurora-blob-c absolute top-[24%] left-[38%] h-[28rem] w-[28rem] rounded-full sm:h-[34rem] sm:w-[34rem]" />
          </div>
        )
      case 'neon-border':
        return (
          <div
            className="absolute inset-0"
            style={{
              background: isDark
                ? 'radial-gradient(ellipse 64% 58% at 50% 50%, rgba(var(--ambient-rgb), 0.1), transparent 72%)'
                : 'radial-gradient(ellipse 64% 58% at 50% 50%, rgba(var(--ambient-rgb), 0.08), transparent 72%)',
            }}
          />
        )
      case 'cover-blur':
        return coverUrl ? (
          <div className="absolute inset-0 overflow-hidden">
            <img
              src={coverUrl}
              crossOrigin={isExternalHttpUrl(coverUrl) ? 'anonymous' : undefined}
              alt=""
              draggable={false}
              className="h-full w-full scale-125 object-cover blur-3xl saturate-125"
            />
            <div className="absolute inset-0 bg-white/48 dark:bg-black/58" />
          </div>
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(var(--ambient-rgb), 0.28) 0%, rgba(var(--ambient-rgb), 0.1) 46%, transparent 76%)',
            }}
          />
        )
      case 'crt':
        return <div className="recording-crt-backdrop absolute inset-0" />
      case 'minimal':
        return null
      case 'glow':
      default:
        return <div className="recording-backdrop-glow absolute inset-0" />
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <main
        ref={mainRef}
        style={{ '--ambient-rgb': ambientRgb } as CSSProperties}
        className={
          isRecordingMode
            ? 'ld-main-recording relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f1f5f9] p-3 sm:p-6 dark:bg-[#121212]'
            : 'ld-main-workspace relative flex min-h-screen flex-col items-center justify-center overflow-x-clip px-4 py-5 sm:px-6 sm:py-7'
        }
      >
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          {isRecordingMode ? (
            renderRecordingBackdrop()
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
            const targetTabId = activeTabIdRef.current

            if (hasValidDuration) {
              setDuration(nextDuration)
              updateTabById(targetTabId, (tab) => ({
                ...tab,
                duration: nextDuration,
              }))
            }

            if (pendingSeekTimeRef.current !== null) {
              const targetSeek = hasValidDuration
                ? Math.max(0, Math.min(nextDuration, pendingSeekTimeRef.current))
                : Math.max(0, pendingSeekTimeRef.current)
              event.currentTarget.currentTime = targetSeek
              setCurrentTime(targetSeek)
              pendingSeekTimeRef.current = null
            }

            event.currentTarget.muted = isMutedRef.current
            updateBufferedProgress(event.currentTarget)

            if (pendingFadeInRef.current) {
              const audioEl = event.currentTarget
              pendingFadeInRef.current = false
              const token = fadeTokenRef.current
              const targetVol = isMutedRef.current ? 0 : targetVolumeRef.current
              audioEl.volume = 0
              void audioEl
                .play()
                .then(() => {
                  if (fadeTokenRef.current !== token) return
                  setIsPlaying(true)
                  animateAudioVolume(
                    audioEl,
                    0,
                    targetVol,
                    CROSSFADE_IN_MS,
                    token,
                  )
                })
                .catch(() => {
                  if (fadeTokenRef.current !== token) return
                  audioEl.volume = targetVol
                  setIsPlaying(false)
                })
            } else {
              event.currentTarget.volume = isMutedRef.current
                ? 0
                : targetVolumeRef.current
            }

            const pending = pendingCoversRef.current.get(targetTabId)
            if (pending) {
              pending.metadataLoaded = true
              pending.durationSeconds = hasValidDuration
                ? nextDuration
                : undefined
              maybeStartCoverFetch(targetTabId)
            }
          }}
          onError={() => {
            if (pendingFadeInRef.current) {
              cancelAudioFade(true)
              setIsPlaying(false)
            }
            const pending = pendingCoversRef.current.get(activeTabIdRef.current)
            if (pending) {
              pending.metadataLoaded = true
              maybeStartCoverFetch(activeTabIdRef.current)
            }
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
            onMouseMove={(event) => {
              const prev = lastPointerPosRef.current
              if (
                prev &&
                prev.x === event.clientX &&
                prev.y === event.clientY
              ) {
                return
              }
              lastPointerPosRef.current = {
                x: event.clientX,
                y: event.clientY,
              }
              revealRecordingControls()
            }}
            onMouseLeave={() => {
              if (recordingEffectMenuOpenRef.current) return
              lastPointerPosRef.current = null
              hideRecordingControlsNow()
            }}
            className={[
              'ld-recording-shell relative z-10 flex items-center justify-center',
              aspectRatio === '16:9'
                ? 'ld-recording-shell--landscape aspect-video'
                : 'ld-recording-shell--portrait aspect-[9/16]',
            ].join(' ')}
            style={{
              width:
                aspectRatio === '16:9'
                  ? 'min(100%, 74rem, calc((100vh - 3rem) * 16 / 9))'
                  : 'min(100%, 30rem, calc((100vh - 3rem) * 9 / 16))',
            }}
          >
            {recordingEffectId === 'glow' && (
              <div aria-hidden="true" className="recording-glow-halo" />
            )}
            {recordingEffectId === 'neon-border' && (
              <>
                <div aria-hidden="true" className="recording-neon-aura" />
                <div aria-hidden="true" className="recording-neon-ring" />
              </>
            )}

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
                'ld-recording-controls absolute top-[calc(0.75rem+1px)] right-[calc(0.75rem+1px)] z-40 flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md transition-[opacity,transform] duration-300 ease-[var(--ease-out)] sm:top-[calc(1rem+1px)] sm:right-[calc(1rem+1px)] dark:border-[#2b2b2b] dark:bg-[#181818]/95 dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.85)]',
                areRecordingControlsVisible
                  ? 'pointer-events-auto translate-y-0 opacity-100'
                  : 'pointer-events-none -translate-y-1 opacity-0',
              ].join(' ')}
            >
              <div
                role="group"
                aria-label="Relación de aspecto del marco"
                className="relative grid shrink-0 grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-[#121212]"
              >
                <button
                  type="button"
                  onClick={(event) => {
                    lastPointerPosRef.current = {
                      x: event.clientX,
                      y: event.clientY,
                    }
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
                      transition={{
                        type: 'spring',
                        stiffness: 460,
                        damping: 34,
                      }}
                      className="pointer-events-none absolute inset-0 -z-10 rounded-md bg-white shadow-xs dark:bg-[#2a2d2e] dark:shadow-[inset_0_0_0_1px_#3c3c3c]"
                    />
                  )}
                  <Monitor className="h-3 w-3" aria-hidden="true" />
                  <span>16:9</span>
                </button>

                <button
                  type="button"
                  onClick={(event) => {
                    lastPointerPosRef.current = {
                      x: event.clientX,
                      y: event.clientY,
                    }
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
                      transition={{
                        type: 'spring',
                        stiffness: 460,
                        damping: 34,
                      }}
                      className="pointer-events-none absolute inset-0 -z-10 rounded-md bg-white shadow-xs dark:bg-[#2a2d2e] dark:shadow-[inset_0_0_0_1px_#3c3c3c]"
                    />
                  )}
                  <Smartphone className="h-3 w-3" aria-hidden="true" />
                  <span>9:16</span>
                </button>
              </div>

              <span
                className="h-4 w-px shrink-0 bg-slate-200 dark:bg-[#2b2b2b]"
                aria-hidden="true"
              />

              <RecordingEffectSelector
                activeEffectId={recordingEffectId}
                onSelectEffect={handleSelectRecordingEffect}
                onOpenChange={(isOpen) =>
                  handleRecordingMenuOpenChange('effect', isOpen)
                }
              />

              <StylePickerPopover
                title="Estilo de onda"
                ariaLabel="Estilo de onda"
                options={VISUALIZER_STYLES}
                selectedId={visualizerStyleId}
                icon={<AudioLines className="h-3 w-3" />}
                onSelect={handleSelectVisualizerStyle}
                onOpenChange={(isOpen) =>
                  handleRecordingMenuOpenChange('wave', isOpen)
                }
                compact
                hideCompactLabel={aspectRatio === '9:16'}
                align="right"
              />

              <StylePickerPopover
                title="Estilo de barra"
                ariaLabel="Estilo de barra"
                options={SEEKBAR_STYLES}
                selectedId={seekBarStyleId}
                icon={<SlidersHorizontal className="h-3 w-3" />}
                onSelect={handleSelectSeekBarStyle}
                onOpenChange={(isOpen) =>
                  handleRecordingMenuOpenChange('bar', isOpen)
                }
                compact
                hideCompactLabel={aspectRatio === '9:16'}
                align="right"
              />

              <span
                className="h-4 w-px shrink-0 bg-slate-200 dark:bg-[#2b2b2b]"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={(event) => {
                  lastPointerPosRef.current = {
                    x: event.clientX,
                    y: event.clientY,
                  }
                  event.currentTarget.blur()
                  hideRecordingControlsNow()
                  toggleFullscreen()
                }}
                aria-pressed={isFullscreen}
                aria-label={
                  isFullscreen
                    ? 'Salir de pantalla completa'
                    : 'Pantalla completa'
                }
                title={
                  isFullscreen
                    ? 'Salir de pantalla completa (F)'
                    : 'Pantalla completa (F)'
                }
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-100 hover:text-slate-900 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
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
                  openRecordingMenusRef.current.clear()
                  setIsRecordingMenuOpen(false)
                  recordingEffectMenuOpenRef.current = false
                  clearRecordingHideTimer()
                  setShowRecordingControls(false)
                  setIsRecordingMode(false)
                }}
                aria-label="Salir del modo grabación"
                title="Salir del modo grabación (Esc)"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-100 hover:text-slate-900 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div
              key="recording"
              className={[
                'ld-recording-frame animate-recording-enter relative z-10 flex h-full w-full flex-col gap-3 overflow-hidden rounded-[24px] border bg-[#f8fafc] p-4 sm:gap-4 sm:p-5 dark:bg-[#141414]',
                recordingFrameEffectClass,
              ].join(' ')}
              style={{
                backgroundImage:
                  isDark || recordingEffectId === 'minimal'
                    ? 'none'
                    : 'radial-gradient(ellipse 80% 50% at 50% -15%, rgba(var(--ambient-rgb), 0.1), transparent 70%), radial-gradient(ellipse 50% 45% at 85% 95%, rgba(var(--ambient-rgb), 0.06), transparent 65%)',
              }}
            >
              {recordingEffectId === 'crt' && (
                <div
                  aria-hidden="true"
                  className="recording-crt-overlay absolute inset-0 z-30 rounded-[24px]"
                />
              )}

              {aspectRatio === '16:9' ? (
                <div className="ld-recording-split flex min-h-0 flex-1 items-stretch gap-4 sm:gap-5">
                  <aside className="ld-recording-aside studio-surface relative flex w-[34%] max-w-[19.5rem] min-w-[12.5rem] shrink-0 flex-col overflow-hidden rounded-[20px]">
                    <div className="ld-recording-cover-wrap relative z-10 min-h-0 w-full shrink overflow-hidden">
                      <CoverArt
                        coverUrl={coverUrl}
                        title={displayTitle}
                        isPlaying={isPlaying}
                        interactive={false}
                        flush
                        className="ld-recording-cover aspect-square w-full object-cover"
                      />
                    </div>

                    <div className="ld-recording-meta relative z-10 flex shrink-0 grow flex-col justify-start gap-4 px-3.5 pt-5 pb-3.5 sm:px-4 sm:pt-6 sm:pb-4">
                      <div className="min-w-0 shrink-0">
                        <h2 className="ld-recording-title font-youtube text-sm font-bold tracking-[-0.015em] text-slate-950 sm:text-[15px] dark:text-[#e5e5e5]">
                          <MarqueeText text={displayTitle} mode="auto" />
                        </h2>
                        {lyrics.artist && (
                          <p className="ld-recording-artist font-youtube mt-0.5 truncate text-xs font-normal text-slate-500 dark:text-[#8c8c8c]">
                            {lyrics.artist}
                          </p>
                        )}
                      </div>

                      <div className="w-full shrink-0">
                        <SeekBar
                          compact
                          styleId={seekBarStyleId}
                          currentTime={currentTime}
                          duration={duration}
                          bufferedPercent={isDemo ? 100 : bufferedPercent}
                          onSeek={seekTo}
                        />
                      </div>

                      <div className="w-full shrink-0">
                        <VisualizerCanvas
                          audioRef={audioRef}
                          isPlaying={isPlaying}
                          isDemo={isDemo}
                          isDark={isDark}
                          accentRgb={ambientRgb}
                          styleId={visualizerStyleId}
                          onEnergyChange={handleEnergyChange}
                          className="ld-recording-viz h-12"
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
                      editorLanguage={editorLanguage}
                      cursorStyle={cursorStyle}
                      translations={translations}
                      showTranslation={showTranslation}
                      compactChrome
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
                    editorLanguage={editorLanguage}
                    cursorStyle={cursorStyle}
                    translations={translations}
                    showTranslation={showTranslation}
                    compactChrome
                    fillHeight
                  />

                  <div className="shrink-0 space-y-2 px-2 py-1">
                    <SeekBar
                      compact
                      styleId={seekBarStyleId}
                      currentTime={currentTime}
                      duration={duration}
                      bufferedPercent={isDemo ? 100 : bufferedPercent}
                      onSeek={seekTo}
                    />
                    <VisualizerCanvas
                      audioRef={audioRef}
                      isPlaying={isPlaying}
                      isDemo={isDemo}
                      isDark={isDark}
                      accentRgb={ambientRgb}
                      styleId={visualizerStyleId}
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
              'ld-workspace-shell animate-workspace-enter relative z-10 flex w-full flex-col items-stretch gap-3.5 sm:gap-4',
              isSyncEditorOpen ? 'max-w-[96rem]' : 'max-w-[78rem]',
            ].join(' ')}
          >
            <AppHeader
              theme={theme}
              editorTheme={editorTheme}
              onToggleTheme={handleToggleTheme}
              onSelectEditorTheme={handleSelectEditorTheme}
            />

            <div className="ld-workspace-body flex w-full flex-col gap-4 lg:h-[calc(100vh-7.5rem)] lg:min-h-[38rem] lg:max-h-[48rem] lg:flex-row lg:items-stretch">
              <aside
                aria-label="Panel del reproductor"
                className="ld-workspace-aside studio-surface flex w-full shrink-0 flex-col overflow-hidden rounded-[20px] lg:w-[22.5rem] xl:w-[24rem]"
              >
                <div className="ld-workspace-cover-wrap relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden">
                  <CoverArt
                    coverUrl={coverUrl}
                    title={displayTitle}
                    isPlaying={isPlaying}
                    interactive
                    flush
                    onSelectCover={handleCoverSelect}
                    onClearCover={handleClearCover}
                    onInvalidFile={handleInvalidCover}
                    className="ld-workspace-cover aspect-square w-full lg:h-full lg:aspect-auto"
                  />
                </div>

                <div className="ld-workspace-player-info flex shrink-0 flex-col gap-2.5 p-3.5 pt-2.5 sm:px-4 sm:pb-4">
                  <VisualizerCanvas
                    audioRef={audioRef}
                    isPlaying={isPlaying}
                    isDemo={isDemo}
                    isDark={isDark}
                    accentRgb={ambientRgb}
                    styleId={visualizerStyleId}
                    onEnergyChange={handleEnergyChange}
                    className="ld-workspace-viz h-11"
                  />

                  <div className="ld-workspace-track min-w-0 px-0.5">
                    <h1 className="ld-workspace-title font-youtube text-[16px] leading-snug font-bold tracking-[-0.015em] text-slate-950 dark:text-[#e5e5e5]">
                      <MarqueeText
                        text={displayTitle}
                        mode="hover"
                        title={displayTitle}
                      />
                    </h1>
                    <p className="ld-workspace-artist font-youtube mt-0.5 truncate text-xs font-normal text-slate-500 dark:text-[#8c8c8c]">
                      {lyrics.artist ??
                        (needsAudioReload
                          ? 'Recarga el .mp3 para reproducir'
                          : isDemo
                            ? 'Pista demo'
                            : 'Artista desconocido')}
                    </p>
                  </div>

                  <div className="ld-workspace-controls shrink-0">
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
                      visualizerStyleId={visualizerStyleId}
                      seekBarStyleId={seekBarStyleId}
                      onTogglePlay={togglePlay}
                      onSeek={seekTo}
                      onVolumeChange={handleVolumeChange}
                      onToggleMute={handleToggleMute}
                      onAudioFileSelect={handleAudioFileSelect}
                      onLrcFileSelect={(file) => {
                        void handleLrcFileSelect(file)
                      }}
                      onOpenLyricsSearch={() => {
                        setHasOpenedLyricsSearch(true)
                        setIsLyricsSearchOpen(true)
                      }}
                      onModeChange={setMode}
                      onToggleSyncEditor={() => {
                        setHasOpenedSyncEditor(true)
                        setIsSyncEditorOpen((prev) => !prev)
                      }}
                      onSelectVisualizerStyle={handleSelectVisualizerStyle}
                      onSelectSeekBarStyle={handleSelectSeekBarStyle}
                      onEnterRecordingMode={() => {
                        openRecordingMenusRef.current.clear()
                        setIsRecordingMenuOpen(false)
                        recordingEffectMenuOpenRef.current = false
                        clearRecordingHideTimer()
                        setShowRecordingControls(false)
                        setIsSyncEditorOpen(false)
                        setIsLyricsSearchOpen(false)
                        setIsTranslationEditorOpen(false)
                        setIsRecordingMode(true)
                        tryLockLandscapeOrientation({ touchOnly: true })
                      }}
                    />
                  </div>
                </div>
              </aside>

              <div className="ld-workspace-stage flex min-h-[26rem] min-w-0 flex-1 flex-col sm:min-h-[30rem] lg:min-h-0">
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
                  onSelectEditorTheme={handleSelectEditorTheme}
                  editorLanguage={editorLanguage}
                  onSelectLanguage={handleSelectEditorLanguage}
                  cursorStyle={cursorStyle}
                  onSelectCursorStyle={handleSelectCursorStyle}
                  translations={translations}
                  showTranslation={showTranslation}
                  onToggleShowTranslation={handleToggleShowTranslation}
                  onSetShowTranslation={handleSetShowTranslation}
                  onOpenTranslationEditor={() => {
                    setHasOpenedTranslation(true)
                    setIsTranslationEditorOpen(true)
                  }}
                  onPlay={handlePlay}
                  onPause={handlePause}
                  onTogglePlay={togglePlay}
                  onSetSyncOffset={handleSyncOffsetChange}
                  onOpenPoster={() => {
                    setHasOpenedPoster(true)
                    setIsPosterOpen(true)
                  }}
                  onExportSession={handleExportSession}
                  onImportSessionFile={(file) => {
                    void handleImportSessionFile(file)
                  }}
                  tabs={tabs}
                  activeTabId={activeTab.id}
                  onSelectTab={handleSelectTab}
                  onCloseTab={handleCloseTab}
                  fillHeight
                />
              </div>

              {hasOpenedSyncEditor && (
                <Suspense fallback={null}>
                  <SyncEditor
                    isOpen={isSyncEditorOpen}
                    currentTime={currentTime}
                    currentLyrics={lyrics}
                    syncOffset={syncOffset}
                    onSyncOffsetChange={handleSyncOffsetChange}
                    onApplyLyrics={applyParsedLyrics}
                    onClose={() => setIsSyncEditorOpen(false)}
                  />
                </Suspense>
              )}
            </div>
          </div>
        )}

        {hasOpenedLyricsSearch && (
          <Suspense fallback={null}>
            <LyricsSearchPopover
              isOpen={isLyricsSearchOpen}
              initialQuery={searchInitialQuery}
              onSelectTrack={handleSelectSearchTrack}
              onClose={() => setIsLyricsSearchOpen(false)}
            />
          </Suspense>
        )}

        {hasOpenedTranslation && (
          <Suspense fallback={null}>
            <TranslationPopover
              isOpen={isTranslationEditorOpen}
              songKey={activeTab.id}
              songTitle={displayTitle}
              lyricLines={lyrics.lines}
              translations={translations}
              commentPrefix={editorLanguage.commentPrefix}
              showTranslation={showTranslation}
              onToggleShowTranslation={handleToggleShowTranslation}
              onSaveTranslations={handleSaveTranslations}
              onClose={() => setIsTranslationEditorOpen(false)}
            />
          </Suspense>
        )}
        {hasOpenedPoster && (
          <Suspense fallback={null}>
            <PosterModal
              isOpen={isPosterOpen}
              lines={lyrics.lines}
              activeIndex={activeIndex}
              translations={translations}
              showTranslation={showTranslation}
              title={displayTitle}
              artist={lyrics.artist}
              coverUrl={coverUrl}
              ambientRgb={ambientRgb}
              editorTheme={editorTheme}
              editorLanguage={editorLanguage}
              onExported={(filename, usedCoverFallback) => {
                pushToast(
                  usedCoverFallback
                    ? `Poster descargado: ${filename} (portada alternativa por CORS)`
                    : `Poster descargado: ${filename}`,
                  'success',
                  { id: 'poster-export', durationMs: 3600 },
                )
              }}
              onVideoExported={(filename, usedCoverFallback) => {
                pushToast(
                  usedCoverFallback
                    ? `Clip animado descargado: ${filename} (portada alternativa por CORS)`
                    : `Clip animado descargado: ${filename}`,
                  'success',
                  { id: 'poster-video-export', durationMs: 4000 },
                )
              }}
              onError={(message) => {
                pushToast(message, 'warning', { id: 'poster-export' })
              }}
              onClose={() => setIsPosterOpen(false)}
            />
          </Suspense>
        )}

        {!isRecordingMode && (
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        )}

        <RotateDeviceOverlay editorTheme={editorTheme} />
      </main>
    </MotionConfig>
  )
}

export default App
