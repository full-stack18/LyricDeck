import { useEffect, useRef, useState, type RefObject } from 'react'
import AudioMotionAnalyzer, { type Options } from 'audiomotion-analyzer'
import type { VisualizerStyleId } from '../config/visualizerStyles'
import {
  DEFAULT_DARK_AMBIENT_RGB,
  DEFAULT_LIGHT_AMBIENT_RGB,
  parseRgbTriplet,
} from '../utils/dominantColor'
import {
  getOrCreateAudioGraph,
  useAudioVisualizer,
} from '../hooks/useAudioVisualizer'

export interface VisualizerCanvasProps {
  audioRef: RefObject<HTMLAudioElement | null>
  isPlaying: boolean
  isDemo: boolean
  isDark?: boolean
  accentRgb?: string
  styleId?: VisualizerStyleId
  onEnergyChange?: (energy: number) => void
  className?: string
}

const AUDIOMOTION_STYLES = new Set<VisualizerStyleId>([
  'bars',
  'mirror',
  'reflex',
])
const GRADIENT_NAME = 'lyricdeck-accent'

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

function registerAccentGradient(
  analyzer: AudioMotionAnalyzer,
  accentRgb: string | undefined,
  isDark: boolean,
) {
  const fallback = isDark ? DEFAULT_DARK_AMBIENT_RGB : DEFAULT_LIGHT_AMBIENT_RGB
  const { r, g, b } = accentRgb
    ? parseRgbTriplet(accentRgb, fallback)
    : fallback

  const deepR = clampChannel(r * (isDark ? 0.62 : 0.85))
  const deepG = clampChannel(g * (isDark ? 0.62 : 0.85))
  const deepB = clampChannel(b * (isDark ? 0.62 : 0.85))
  const tipR = clampChannel(r * 0.38 + 255 * (isDark ? 0.62 : 0.3))
  const tipG = clampChannel(g * 0.38 + 255 * (isDark ? 0.62 : 0.3))
  const tipB = clampChannel(b * 0.38 + 255 * (isDark ? 0.62 : 0.3))

  analyzer.registerGradient(GRADIENT_NAME, {
    colorStops: [
      { pos: 0, color: `rgba(${deepR}, ${deepG}, ${deepB}, 0.72)` },
      { pos: 0.45, color: `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.94)` },
      {
        pos: 0.82,
        color: `rgba(${clampChannel(r * 0.7 + 76)}, ${clampChannel(g * 0.7 + 76)}, ${clampChannel(b * 0.7 + 76)}, 0.98)`,
      },
      { pos: 1, color: `rgba(${tipR}, ${tipG}, ${tipB}, 1)` },
    ],
  })
}

function buildMotionPresetOptions(
  styleId: VisualizerStyleId,
  isDark: boolean,
): Options {
  const common: Options = {
    overlay: true,
    showBgColor: false,
    showScaleX: false,
    showScaleY: false,
    showFPS: false,
    channelLayout: 'single',
    gradient: GRADIENT_NAME,
    minFreq: 38,
    maxFreq: 16000,
    weightingFilter: 'D',
    fftSize: 2048,
    frequencyScale: 'bark',
    lineWidth: 0,
    outlineBars: false,
    lumiBars: false,
    alphaBars: false,
    radial: false,
    ansiBands: false,
    splitGradient: false,
  }

  switch (styleId) {
    case 'bars':
      return {
        ...common,
        mode: 4,
        ledBars: true,
        trueLeds: true,
        roundBars: false,
        barSpace: 0.28,
        showPeaks: true,
        fadePeaks: true,
        peakHoldTime: 560,
        peakFadeTime: 860,
        reflexRatio: 0,
        reflexAlpha: 0,
        mirror: 0,
        smoothing: 0.72,
        gravity: 3.6,
        fillAlpha: 1,
      }
    case 'mirror':
      return {
        ...common,
        mode: 5,
        ledBars: false,
        trueLeds: false,
        roundBars: true,
        barSpace: 0.32,
        showPeaks: false,
        fadePeaks: false,
        reflexRatio: 0.5,
        reflexAlpha: isDark ? 0.94 : 0.88,
        reflexBright: 1,
        reflexFit: true,
        mirror: 1,
        smoothing: 0.76,
        gravity: 3.2,
        fillAlpha: 0.95,
      }
    case 'reflex':
    default:
      return {
        ...common,
        mode: 4,
        ledBars: false,
        trueLeds: false,
        roundBars: true,
        barSpace: 0.34,
        showPeaks: true,
        fadePeaks: true,
        peakHoldTime: 420,
        peakFadeTime: 720,
        reflexRatio: 0.36,
        reflexAlpha: isDark ? 0.44 : 0.34,
        reflexBright: isDark ? 1.12 : 0.92,
        reflexFit: true,
        mirror: 0,
        smoothing: 0.75,
        gravity: 3.5,
        fillAlpha: 0.96,
      }
  }
}

export function VisualizerCanvas({
  audioRef,
  isPlaying,
  isDemo,
  isDark = true,
  accentRgb,
  styleId = 'fluid',
  onEnergyChange,
  className = '',
}: VisualizerCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const motionContainerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const analyzerRef = useRef<AudioMotionAnalyzer | null>(null)
  const accentRgbRef = useRef(accentRgb)
  const styleRef = useRef(styleId)
  const isDarkRef = useRef(isDark)
  const onEnergyChangeRef = useRef(onEnergyChange)
  const [motionFailed, setMotionFailed] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  useEffect(() => {
    accentRgbRef.current = accentRgb
    if (analyzerRef.current) {
      registerAccentGradient(analyzerRef.current, accentRgb, isDarkRef.current)
      analyzerRef.current.gradient = GRADIENT_NAME
    }
  }, [accentRgb])

  useEffect(() => {
    isDarkRef.current = isDark
    if (analyzerRef.current) {
      registerAccentGradient(analyzerRef.current, accentRgbRef.current, isDark)
      analyzerRef.current.gradient = GRADIENT_NAME
    }
  }, [isDark])

  useEffect(() => {
    styleRef.current = styleId
    const analyzer = analyzerRef.current
    if (!analyzer || !AUDIOMOTION_STYLES.has(styleId)) return
    registerAccentGradient(analyzer, accentRgbRef.current, isDarkRef.current)
    analyzer.setOptions(buildMotionPresetOptions(styleId, isDarkRef.current))
    const h = motionContainerRef.current?.clientHeight ?? 48
    if (styleId === 'bars') {
      analyzer.setLedParams({
        maxLeds: h < 34 ? 7 : 11,
        spaceV: h < 34 ? 1.5 : 2,
        spaceH: 2,
      })
    }
  }, [styleId])

  useEffect(() => {
    onEnergyChangeRef.current = onEnergyChange
  }, [onEnergyChange])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) =>
      setPrefersReducedMotion(event.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const shouldUseAudioMotion =
    isPlaying &&
    !isDemo &&
    !prefersReducedMotion &&
    !motionFailed &&
    AUDIOMOTION_STYLES.has(styleId)

  useEffect(() => {
    if (!shouldUseAudioMotion) return
    const container = motionContainerRef.current
    const audio = audioRef.current
    if (!container || !audio) return

    const nodes = getOrCreateAudioGraph(audio)
    if (!nodes) return
    if (nodes.context.state === 'suspended') {
      void nodes.context.resume().catch(() => {})
    }

    let analyzer: AudioMotionAnalyzer | null = null
    let resizeObserver: ResizeObserver | null = null
    let disposed = false
    let lastEnergySample = 0

    try {
      const initialW = Math.max(120, Math.round(container.clientWidth))
      const initialH = Math.max(20, Math.round(container.clientHeight))

      analyzer = new AudioMotionAnalyzer(container, {
        width: initialW,
        height: initialH,
        audioCtx: nodes.context,
        source: nodes.analyser,
        connectSpeakers: false,
        overlay: true,
        showBgColor: false,
        showScaleX: false,
        showScaleY: false,
        showFPS: false,
        start: true,
        onCanvasDraw: (instance) => {
          const c = instance.canvas
          const drawCtx = instance.canvasCtx
          const w = c.width
          const h = c.height
          const activeStyle = styleRef.current

          if (w > 0 && h > 0) {
            const fallback = isDarkRef.current
              ? DEFAULT_DARK_AMBIENT_RGB
              : DEFAULT_LIGHT_AMBIENT_RGB
            const { r, g, b } = accentRgbRef.current
              ? parseRgbTriplet(accentRgbRef.current, fallback)
              : fallback

            if (activeStyle === 'reflex') {
              const splitY = Math.floor(h * 0.64)
              const reflectH = h - splitY
              if (reflectH > 2) {
                drawCtx.save()
                drawCtx.beginPath()
                drawCtx.rect(0, splitY, w, reflectH)
                drawCtx.clip()
                drawCtx.globalCompositeOperation = 'destination-in'
                const mask = drawCtx.createLinearGradient(0, splitY, 0, h)
                mask.addColorStop(0, 'rgba(0, 0, 0, 0.92)')
                mask.addColorStop(0.58, 'rgba(0, 0, 0, 0.34)')
                mask.addColorStop(1, 'rgba(0, 0, 0, 0)')
                drawCtx.fillStyle = mask
                drawCtx.fillRect(0, splitY, w, reflectH)
                drawCtx.restore()

                drawCtx.save()
                const baseGrad = drawCtx.createLinearGradient(0, splitY, w, splitY)
                baseGrad.addColorStop(0, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0)`)
                baseGrad.addColorStop(
                  0.16,
                  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${isDarkRef.current ? 0.24 : 0.22})`,
                )
                baseGrad.addColorStop(
                  0.84,
                  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${isDarkRef.current ? 0.24 : 0.22})`,
                )
                baseGrad.addColorStop(1, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0)`)
                drawCtx.fillStyle = baseGrad
                drawCtx.fillRect(0, splitY, w, Math.max(1, Math.round(instance.pixelRatio)))
                drawCtx.restore()
              }
            } else if (activeStyle === 'mirror') {
              const centerY = Math.round(h * 0.5)
              const line = drawCtx.createLinearGradient(0, centerY, w, centerY)
              line.addColorStop(0, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0)`)
              line.addColorStop(0.2, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.28)`)
              line.addColorStop(0.8, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.28)`)
              line.addColorStop(1, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0)`)
              drawCtx.save()
              drawCtx.fillStyle = line
              drawCtx.fillRect(0, centerY, w, Math.max(1, Math.round(instance.pixelRatio)))
              drawCtx.restore()
            }
          }

          const now = performance.now()
          if (now - lastEnergySample > 32) {
            lastEnergySample = now
            const bass = instance.getEnergy('bass')
            onEnergyChangeRef.current?.(Math.min(1, bass * 1.15))
          }
        },
      })

      registerAccentGradient(analyzer, accentRgbRef.current, isDarkRef.current)
      analyzer.setOptions(buildMotionPresetOptions(styleRef.current, isDarkRef.current))
      if (styleRef.current === 'bars') {
        analyzer.setLedParams({
          maxLeds: initialH < 34 ? 7 : 11,
          spaceV: initialH < 34 ? 1.5 : 2,
          spaceH: 2,
        })
      }

      const canvasEl = analyzer.canvas
      canvasEl.style.display = 'block'
      canvasEl.style.width = '100%'
      canvasEl.style.height = '100%'
      canvasEl.setAttribute('aria-hidden', 'true')

      analyzerRef.current = analyzer

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          const w = Math.round(container.clientWidth)
          const h = Math.round(container.clientHeight)
          if (w > 0 && h > 0 && analyzerRef.current) {
            analyzerRef.current.setCanvasSize(w, h)
            if (styleRef.current === 'bars') {
              analyzerRef.current.setLedParams({
                maxLeds: h < 34 ? 7 : 11,
                spaceV: h < 34 ? 1.5 : 2,
                spaceH: 2,
              })
            }
          }
        })
        resizeObserver.observe(container)
      }
    } catch {
      analyzer?.destroy()
      analyzerRef.current = null
      queueMicrotask(() => {
        if (!disposed) {
          setMotionFailed(true)
        }
      })
    }

    return () => {
      disposed = true
      resizeObserver?.disconnect()
      if (analyzerRef.current) {
        analyzerRef.current.destroy()
        analyzerRef.current = null
      } else {
        analyzer?.destroy()
      }
      container.innerHTML = ''
    }
  }, [shouldUseAudioMotion, audioRef])

  useAudioVisualizer({
    canvasRef,
    audioRef,
    isPlaying,
    isDemo,
    isDark,
    accentRgb,
    style: styleId,
    disabled: shouldUseAudioMotion,
    onEnergyChange,
  })

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className={['relative block h-12 w-full select-none', className]
        .filter(Boolean)
        .join(' ')}
    >
      <div
        ref={motionContainerRef}
        className={
          shouldUseAudioMotion
            ? 'h-full w-full'
            : 'pointer-events-none hidden h-full w-full'
        }
      />
      <canvas
        ref={canvasRef}
        className={
          shouldUseAudioMotion
            ? 'pointer-events-none hidden h-full w-full'
            : 'block h-full w-full'
        }
      />
    </div>
  )
}

export default VisualizerCanvas
