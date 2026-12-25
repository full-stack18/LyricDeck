import { useEffect, useRef, type RefObject } from 'react'
import {
  DEFAULT_VISUALIZER_STYLE_ID,
  type VisualizerStyleId,
} from '../config/visualizerStyles'
import {
  DEFAULT_DARK_AMBIENT_RGB,
  DEFAULT_LIGHT_AMBIENT_RGB,
  parseRgbTriplet,
  type RgbColor,
} from '../utils/dominantColor'

export interface AudioGraphNodes {
  context: AudioContext
  source: MediaElementAudioSourceNode
  analyser: AnalyserNode
  timeData: Uint8Array<ArrayBuffer>
  freqData: Uint8Array<ArrayBuffer>
}

const audioGraphCache = new WeakMap<HTMLAudioElement, AudioGraphNodes>()
const WAVE_POINTS = 64
const BAR_COUNT = 26
const MIRROR_BAR_COUNT = 34

export function getOrCreateAudioGraph(
  audio: HTMLAudioElement,
): AudioGraphNodes | null {
  const existing = audioGraphCache.get(audio)
  if (existing) return existing

  const AudioCtx =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext

  if (!AudioCtx) return null

  const context = new AudioCtx()
  const source = context.createMediaElementSource(audio)
  const analyser = context.createAnalyser()
  analyser.fftSize = 256
  analyser.smoothingTimeConstant = 0.84

  source.connect(analyser)
  analyser.connect(context.destination)

  const timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize))
  const freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
  const nodes: AudioGraphNodes = { context, source, analyser, timeData, freqData }
  audioGraphCache.set(audio, nodes)
  return nodes
}

export interface UseAudioVisualizerOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  audioRef: RefObject<HTMLAudioElement | null>
  isPlaying: boolean
  isDemo: boolean
  isDark?: boolean
  accentRgb?: string
  style?: VisualizerStyleId
  disabled?: boolean
  onEnergyChange?: (energy: number) => void
}

function drawRoundedBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function buildSmoothWavePath(
  ctx: CanvasRenderingContext2D,
  samples: readonly number[],
  width: number,
  centerY: number,
  amplitude: number,
  phaseOffset: number,
  scaleFactor: number,
  closeToBaseline: boolean,
) {
  const count = samples.length
  if (count < 2) return

  const stepX = width / (count - 1)
  const getPointY = (index: number) => {
    const norm = index / (count - 1)
    const edgeWindow = Math.pow(Math.sin(norm * Math.PI), 1.35)
    const sample = samples[index] ?? 0
    const waveOffset = Math.sin(norm * Math.PI * 2 + phaseOffset) * 0.08 * scaleFactor
    return centerY + (sample * scaleFactor + waveOffset) * edgeWindow * amplitude
  }

  ctx.beginPath()

  if (closeToBaseline) {
    ctx.moveTo(0, centerY)
    ctx.lineTo(0, getPointY(0))
  } else {
    ctx.moveTo(0, getPointY(0))
  }

  let prevX = 0
  let prevY = getPointY(0)

  for (let i = 1; i < count - 1; i++) {
    const x = i * stepX
    const y = getPointY(i)
    const midX = (prevX + x) * 0.5
    const midY = (prevY + y) * 0.5
    ctx.quadraticCurveTo(prevX, prevY, midX, midY)
    prevX = x
    prevY = y
  }

  const lastX = width
  const lastY = getPointY(count - 1)
  ctx.quadraticCurveTo(prevX, prevY, lastX, lastY)

  if (closeToBaseline) {
    ctx.lineTo(width, centerY)
    ctx.closePath()
  }
}

function createHorizontalFadeStroke(
  ctx: CanvasRenderingContext2D,
  width: number,
  r: number,
  g: number,
  b: number,
  peakAlpha: number,
): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, 0, width, 0)
  gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`)
  gradient.addColorStop(0.16, `rgba(${r}, ${g}, ${b}, ${peakAlpha})`)
  gradient.addColorStop(0.84, `rgba(${r}, ${g}, ${b}, ${peakAlpha})`)
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
  return gradient
}

function createVerticalFillGradient(
  ctx: CanvasRenderingContext2D,
  centerY: number,
  amplitude: number,
  r: number,
  g: number,
  b: number,
  topAlpha: number,
): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, centerY - amplitude, 0, centerY + amplitude)
  gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${topAlpha})`)
  gradient.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${topAlpha * 0.25})`)
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${topAlpha})`)
  return gradient
}

function readTargetAccentColor(
  canvas: HTMLCanvasElement,
  accentRgb: string | undefined,
  fallback: RgbColor,
): RgbColor {
  if (accentRgb) {
    return parseRgbTriplet(accentRgb, fallback)
  }
  const cssVar = getComputedStyle(canvas).getPropertyValue('--ambient-rgb').trim()
  return cssVar ? parseRgbTriplet(cssVar, fallback) : fallback
}

function sampleSpectrum(
  bars: number[],
  index: number,
  total: number,
): number {
  const norm = total <= 1 ? 0 : index / (total - 1)
  const srcPos = norm * (bars.length - 1)
  const lo = Math.floor(srcPos)
  const hi = Math.min(bars.length - 1, lo + 1)
  const frac = srcPos - lo
  return (bars[lo] ?? 0) * (1 - frac) + (bars[hi] ?? 0) * frac
}

export function useAudioVisualizer({
  canvasRef,
  audioRef,
  isPlaying,
  isDemo,
  isDark = true,
  accentRgb,
  style = DEFAULT_VISUALIZER_STYLE_ID,
  disabled = false,
  onEnergyChange,
}: UseAudioVisualizerOptions) {
  const primaryWaveRef = useRef<number[]>(new Array<number>(WAVE_POINTS).fill(0))
  const midWaveRef = useRef<number[]>(new Array<number>(WAVE_POINTS).fill(0))
  const backWaveRef = useRef<number[]>(new Array<number>(WAVE_POINTS).fill(0))
  const barsRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0))
  const peaksRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0))
  const energyRef = useRef(0)
  const colorRef = useRef<RgbColor>(
    isDark ? { ...DEFAULT_DARK_AMBIENT_RGB } : { ...DEFAULT_LIGHT_AMBIENT_RGB },
  )
  const accentRgbRef = useRef(accentRgb)
  const styleRef = useRef<VisualizerStyleId>(style)
  const onEnergyChangeRef = useRef(onEnergyChange)
  const redrawReducedRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    accentRgbRef.current = accentRgb
  }, [accentRgb])

  useEffect(() => {
    styleRef.current = style
    redrawReducedRef.current?.()
  }, [style])

  useEffect(() => {
    onEnergyChangeRef.current = onEnergyChange
  }, [onEnergyChange])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    if (disabled) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      return
    }

    const fallbackColor = isDark ? DEFAULT_DARK_AMBIENT_RGB : DEFAULT_LIGHT_AMBIENT_RGB
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let prefersReducedMotion = reducedMotionQuery.matches

    let cssWidth = 0
    let cssHeight = 0

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cssWidth = rect.width
      cssHeight = rect.height
      canvas.width = Math.max(1, Math.round(rect.width * dpr))
      canvas.height = Math.max(1, Math.round(rect.height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resizeCanvas()

    const drawFluidWave = (
      primary: readonly number[],
      mid: readonly number[],
      back: readonly number[],
      activeBlend: number,
      phase: number,
      r: number,
      g: number,
      b: number,
    ) => {
      const centerY = cssHeight * 0.44
      const maxAmplitude = Math.max(5, centerY - 3)

      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      // Soft vertical mirror reflection beneath baseline
      ctx.save()
      ctx.translate(0, centerY * 2)
      ctx.scale(1, -0.56)
      buildSmoothWavePath(ctx, primary, cssWidth, centerY, maxAmplitude, 0, 0.92, true)
      const reflectGrad = ctx.createLinearGradient(0, centerY - maxAmplitude, 0, centerY)
      reflectGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${isDark ? 0.01 : 0.01})`)
      reflectGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${isDark ? 0.16 + activeBlend * 0.14 : 0.12 + activeBlend * 0.1})`)
      ctx.fillStyle = reflectGrad
      ctx.fill()
      buildSmoothWavePath(ctx, primary, cssWidth, centerY, maxAmplitude, 0, 0.92, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.14 + activeBlend * 0.14 : 0.12 + activeBlend * 0.1,
      )
      ctx.lineWidth = 1.25
      ctx.stroke()
      ctx.restore()

      const baselineAlpha = isDark ? 0.16 + activeBlend * 0.1 : 0.2 + activeBlend * 0.08
      ctx.strokeStyle = createHorizontalFadeStroke(ctx, cssWidth, r, g, b, baselineAlpha)
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, centerY)
      ctx.lineTo(cssWidth, centerY)
      ctx.stroke()

      buildSmoothWavePath(ctx, back, cssWidth, centerY, maxAmplitude, phase * 0.65 + 1.4, 1.05, true)
      ctx.fillStyle = createVerticalFillGradient(
        ctx,
        centerY,
        maxAmplitude,
        r,
        g,
        b,
        isDark ? 0.08 + activeBlend * 0.07 : 0.065 + activeBlend * 0.06,
      )
      ctx.fill()

      buildSmoothWavePath(ctx, back, cssWidth, centerY, maxAmplitude, phase * 0.65 + 1.4, 1.05, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.18 + activeBlend * 0.14 : 0.18 + activeBlend * 0.14,
      )
      ctx.lineWidth = 1
      ctx.stroke()

      buildSmoothWavePath(ctx, mid, cssWidth, centerY, maxAmplitude, -phase * 0.9 + 0.5, 0.95, true)
      ctx.fillStyle = createVerticalFillGradient(
        ctx,
        centerY,
        maxAmplitude * 0.92,
        r,
        g,
        b,
        isDark ? 0.1 + activeBlend * 0.1 : 0.085 + activeBlend * 0.08,
      )
      ctx.fill()

      buildSmoothWavePath(ctx, mid, cssWidth, centerY, maxAmplitude, -phase * 0.9 + 0.5, 0.95, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.3 + activeBlend * 0.24 : 0.26 + activeBlend * 0.22,
      )
      ctx.lineWidth = 1.25
      ctx.stroke()

      buildSmoothWavePath(ctx, primary, cssWidth, centerY, maxAmplitude, 0, 1, true)
      ctx.fillStyle = createVerticalFillGradient(
        ctx,
        centerY,
        maxAmplitude,
        r,
        g,
        b,
        isDark ? 0.14 + activeBlend * 0.12 : 0.11 + activeBlend * 0.1,
      )
      ctx.fill()

      // Soft ambient halo beneath primary crest
      buildSmoothWavePath(ctx, primary, cssWidth, centerY, maxAmplitude, 0, 1, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.2 + activeBlend * 0.22 : 0.14 + activeBlend * 0.16,
      )
      ctx.lineWidth = 4.6
      ctx.stroke()

      const coreR = Math.min(255, Math.round(r * 0.55 + 255 * 0.45))
      const coreG = Math.min(255, Math.round(g * 0.55 + 255 * 0.45))
      const coreB = Math.min(255, Math.round(b * 0.55 + 255 * 0.45))
      buildSmoothWavePath(ctx, primary, cssWidth, centerY, maxAmplitude, 0, 1, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        isDark ? coreR : r,
        isDark ? coreG : g,
        isDark ? coreB : b,
        isDark ? 0.68 + activeBlend * 0.3 : 0.62 + activeBlend * 0.32,
      )
      ctx.lineWidth = 1.75
      ctx.stroke()

      ctx.restore()
    }

    const drawLedBars = (
      bars: readonly number[],
      peaks: readonly number[],
      activeBlend: number,
      r: number,
      g: number,
      b: number,
    ) => {
      const count = bars.length
      const padX = 2
      const bottomY = cssHeight - 2
      const maxH = Math.max(8, cssHeight - 6)
      const usableW = Math.max(10, cssWidth - padX * 2)
      const slotW = usableW / count
      const barW = Math.max(2.5, Math.min(10, slotW * 0.68))
      const segCount = cssHeight < 34 ? 6 : 9
      const segGap = cssHeight < 34 ? 1.5 : 2
      const segH = Math.max(1.8, (maxH - segGap * (segCount - 1)) / segCount)

      const coreR = Math.min(255, Math.round(r * 0.42 + 255 * 0.58))
      const coreG = Math.min(255, Math.round(g * 0.42 + 255 * 0.58))
      const coreB = Math.min(255, Math.round(b * 0.42 + 255 * 0.58))
      const deepR = Math.max(0, Math.round(r * 0.72))
      const deepG = Math.max(0, Math.round(g * 0.72))
      const deepB = Math.max(0, Math.round(b * 0.72))

      ctx.save()
      for (let i = 0; i < count; i++) {
        const val = Math.max(0.06, Math.min(1, bars[i] ?? 0))
        const lit = Math.max(1, Math.round(val * segCount))
        const x = padX + i * slotW + (slotW - barW) * 0.5

        // Subtle unlit LED track for pro hardware look
        for (let s = 0; s < segCount; s++) {
          const y = bottomY - (s + 1) * segH - s * segGap
          if (s < lit) {
            const ratio = s / Math.max(1, segCount - 1)
            const lr = Math.round(deepR + (ratio > 0.72 ? coreR - deepR : r - deepR) * Math.min(1, ratio * 1.15))
            const lg = Math.round(deepG + (ratio > 0.72 ? coreG - deepG : g - deepG) * Math.min(1, ratio * 1.15))
            const lb = Math.round(deepB + (ratio > 0.72 ? coreB - deepB : b - deepB) * Math.min(1, ratio * 1.15))
            ctx.fillStyle = `rgba(${lr}, ${lg}, ${lb}, ${isDark ? 0.58 + activeBlend * 0.4 : 0.62 + activeBlend * 0.34})`
          } else {
            ctx.fillStyle = isDark
              ? `rgba(${r}, ${g}, ${b}, 0.08)`
              : 'rgba(15, 23, 42, 0.07)'
          }
          drawRoundedBar(ctx, x, y, barW, segH, 1)
          ctx.fill()
        }

        // Floating peak LED cap
        const peakVal = Math.max(val, Math.min(1, peaks[i] ?? 0))
        const peakIdx = Math.min(segCount - 1, Math.max(0, Math.round(peakVal * segCount) - 1))
        const peakY = bottomY - (peakIdx + 1) * segH - peakIdx * segGap
        ctx.fillStyle = `rgba(${isDark ? coreR : r}, ${isDark ? coreG : g}, ${isDark ? coreB : b}, ${isDark ? 0.6 + activeBlend * 0.38 : 0.65 + activeBlend * 0.32})`
        drawRoundedBar(ctx, x, peakY, barW, segH, 1)
        ctx.fill()
      }

      ctx.restore()
    }

    const drawMirrorBars = (
      bars: number[],
      activeBlend: number,
      r: number,
      g: number,
      b: number,
    ) => {
      const centerY = cssHeight / 2
      const maxHalfH = Math.max(4, centerY - 3)
      const padX = 2
      const usableW = Math.max(10, cssWidth - padX * 2)
      const slotW = usableW / MIRROR_BAR_COUNT
      const barW = Math.max(1.8, Math.min(6, slotW * 0.58))

      ctx.save()
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.16 + activeBlend * 0.1 : 0.18 + activeBlend * 0.08,
      )
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, centerY)
      ctx.lineTo(cssWidth, centerY)
      ctx.stroke()

      const coreR = Math.min(255, Math.round(r * 0.55 + 255 * 0.45))
      const coreG = Math.min(255, Math.round(g * 0.55 + 255 * 0.45))
      const coreB = Math.min(255, Math.round(b * 0.55 + 255 * 0.45))

      for (let i = 0; i < MIRROR_BAR_COUNT; i++) {
        const norm = i / (MIRROR_BAR_COUNT - 1)
        // Mirror spectrum around the center so bass pulses symmetrically in the middle
        const symNorm = 1 - Math.abs(norm * 2 - 1)
        const freqSample = sampleSpectrum(
          bars,
          Math.round((1 - symNorm) * (bars.length - 1)),
          bars.length,
        )
        const taper = 0.25 + 0.75 * Math.pow(Math.sin(norm * Math.PI), 0.7)
        const halfH = Math.max(2, Math.min(maxHalfH, (0.06 + freqSample * 0.94) * taper * maxHalfH))
        const x = padX + i * slotW + (slotW - barW) * 0.5
        const alpha = (isDark ? 0.34 + activeBlend * 0.54 : 0.36 + activeBlend * 0.48) * (0.45 + 0.55 * taper)

        const grad = ctx.createLinearGradient(0, centerY - halfH, 0, centerY + halfH)
        grad.addColorStop(0, `rgba(${coreR}, ${coreG}, ${coreB}, ${alpha})`)
        grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${Math.min(1, alpha * 1.08)})`)
        grad.addColorStop(1, `rgba(${coreR}, ${coreG}, ${coreB}, ${alpha})`)
        ctx.fillStyle = grad

        drawRoundedBar(ctx, x, centerY - halfH, barW, halfH * 2, barW / 2)
        ctx.fill()
      }

      ctx.restore()
    }

    const drawReflexBars = (
      bars: readonly number[],
      peaks: readonly number[],
      activeBlend: number,
      r: number,
      g: number,
      b: number,
    ) => {
      const count = bars.length
      const padX = 2
      const baselineY = Math.round(cssHeight * 0.64)
      const maxBarH = Math.max(6, baselineY - 3)
      const maxReflectH = Math.max(4, cssHeight - baselineY - 2)
      const usableW = Math.max(10, cssWidth - padX * 2)
      const slotW = usableW / count
      const barW = Math.max(2, Math.min(8, slotW * 0.6))
      const coreR = Math.min(255, Math.round(r * 0.52 + 255 * 0.48))
      const coreG = Math.min(255, Math.round(g * 0.52 + 255 * 0.48))
      const coreB = Math.min(255, Math.round(b * 0.52 + 255 * 0.48))

      ctx.save()
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.18 + activeBlend * 0.12 : 0.2 + activeBlend * 0.1,
      )
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, baselineY + 0.5)
      ctx.lineTo(cssWidth, baselineY + 0.5)
      ctx.stroke()

      const barGrad = ctx.createLinearGradient(0, baselineY - maxBarH, 0, baselineY)
      barGrad.addColorStop(
        0,
        `rgba(${isDark ? coreR : r}, ${isDark ? coreG : g}, ${isDark ? coreB : b}, ${isDark ? 0.78 + activeBlend * 0.2 : 0.76 + activeBlend * 0.2})`,
      )
      barGrad.addColorStop(
        1,
        `rgba(${r}, ${g}, ${b}, ${isDark ? 0.36 + activeBlend * 0.36 : 0.34 + activeBlend * 0.32})`,
      )

      const reflectGrad = ctx.createLinearGradient(0, baselineY, 0, baselineY + maxReflectH)
      reflectGrad.addColorStop(
        0,
        `rgba(${r}, ${g}, ${b}, ${isDark ? 0.32 + activeBlend * 0.22 : 0.24 + activeBlend * 0.16})`,
      )
      reflectGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)

      for (let i = 0; i < count; i++) {
        const val = Math.max(0.05, Math.min(1, bars[i] ?? 0))
        const h = Math.max(2.5, val * maxBarH)
        const rH = Math.max(2, val * maxReflectH)
        const x = padX + i * slotW + (slotW - barW) * 0.5

        ctx.fillStyle = barGrad
        drawRoundedBar(ctx, x, baselineY - h, barW, h, barW * 0.48)
        ctx.fill()

        ctx.fillStyle = reflectGrad
        drawRoundedBar(ctx, x, baselineY + 1.5, barW, rH, barW * 0.4)
        ctx.fill()

        const peakVal = Math.max(val, Math.min(1, peaks[i] ?? 0))
        const peakY = baselineY - Math.max(3, peakVal * maxBarH) - 2
        if (peakY >= 1) {
          ctx.fillStyle = `rgba(${isDark ? coreR : r}, ${isDark ? coreG : g}, ${isDark ? coreB : b}, ${isDark ? 0.4 + activeBlend * 0.5 : 0.36 + activeBlend * 0.42})`
          drawRoundedBar(ctx, x, peakY, barW, 1.5, 0.75)
          ctx.fill()
        }
      }
      ctx.restore()
    }

    const drawNeonDoubleWave = (
      primary: readonly number[],
      mid: readonly number[],
      activeBlend: number,
      phase: number,
      r: number,
      g: number,
      b: number,
    ) => {
      const centerY = cssHeight / 2
      const maxAmplitude = Math.max(6, centerY - 5)
      const secR = Math.min(255, Math.round(b * 0.42 + r * 0.35 + 78))
      const secG = Math.min(255, Math.round(r * 0.24 + g * 0.6 + 68))
      const secB = Math.min(255, Math.round(g * 0.3 + b * 0.58 + 92))
      const coreR = Math.min(255, Math.round(r * 0.35 + 255 * 0.65))
      const coreG = Math.min(255, Math.round(g * 0.35 + 255 * 0.65))
      const coreB = Math.min(255, Math.round(b * 0.35 + 255 * 0.65))

      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      // Secondary luminous stroke (underlay glow + crisp ribbon)
      buildSmoothWavePath(ctx, mid, cssWidth, centerY, maxAmplitude, -phase * 0.85 + 1.15, -0.92, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        secR,
        secG,
        secB,
        isDark ? 0.22 + activeBlend * 0.26 : 0.16 + activeBlend * 0.2,
      )
      ctx.lineWidth = 6.5
      ctx.stroke()

      buildSmoothWavePath(ctx, mid, cssWidth, centerY, maxAmplitude, -phase * 0.85 + 1.15, -0.92, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        secR,
        secG,
        secB,
        isDark ? 0.58 + activeBlend * 0.36 : 0.52 + activeBlend * 0.32,
      )
      ctx.lineWidth = 1.65
      ctx.stroke()

      // Primary neon stroke (wide soft halo + bright dominant + sharp white core)
      buildSmoothWavePath(ctx, primary, cssWidth, centerY, maxAmplitude, phase * 0.3, 1.0, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.26 + activeBlend * 0.3 : 0.2 + activeBlend * 0.24,
      )
      ctx.lineWidth = 8
      ctx.stroke()

      buildSmoothWavePath(ctx, primary, cssWidth, centerY, maxAmplitude, phase * 0.3, 1.0, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.68 + activeBlend * 0.3 : 0.64 + activeBlend * 0.3,
      )
      ctx.lineWidth = 2.4
      ctx.stroke()

      buildSmoothWavePath(ctx, primary, cssWidth, centerY, maxAmplitude, phase * 0.3, 1.0, false)
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        coreR,
        coreG,
        coreB,
        isDark ? 0.45 + activeBlend * 0.48 : 0.32 + activeBlend * 0.36,
      )
      ctx.lineWidth = 0.95
      ctx.stroke()

      ctx.restore()
    }

    const drawFrame = (
      primary: readonly number[],
      mid: readonly number[],
      back: readonly number[],
      bars: number[],
      peaks: readonly number[],
      activeBlend: number,
      phase: number,
      color: RgbColor,
    ) => {
      if (cssWidth <= 0 || cssHeight <= 0) return

      ctx.clearRect(0, 0, cssWidth, cssHeight)

      const r = Math.round(color.r)
      const g = Math.round(color.g)
      const b = Math.round(color.b)

      switch (styleRef.current) {
        case 'bars':
          drawLedBars(bars, peaks, activeBlend, r, g, b)
          return
        case 'mirror':
          drawMirrorBars(bars, activeBlend, r, g, b)
          return
        case 'reflex':
          drawReflexBars(bars, peaks, activeBlend, r, g, b)
          return
        case 'neon-double':
          drawNeonDoubleWave(primary, mid, activeBlend, phase, r, g, b)
          return
        case 'fluid':
        default:
          drawFluidWave(primary, mid, back, activeBlend, phase, r, g, b)
      }
    }

    const drawReducedMotionState = () => {
      const targetColor = readTargetAccentColor(canvas, accentRgbRef.current, fallbackColor)
      colorRef.current = { ...targetColor }

      const staticPrimary = new Array<number>(WAVE_POINTS)
      const staticMid = new Array<number>(WAVE_POINTS)
      const staticBack = new Array<number>(WAVE_POINTS)
      const staticBars = new Array<number>(BAR_COUNT)
      const staticPeaks = new Array<number>(BAR_COUNT)
      const amp = isPlaying ? 0.44 : 0.12

      for (let i = 0; i < WAVE_POINTS; i++) {
        const norm = i / (WAVE_POINTS - 1)
        staticPrimary[i] = Math.sin(norm * Math.PI * 4) * amp
        staticMid[i] = Math.sin(norm * Math.PI * 3 + 0.9) * (amp * 0.72)
        staticBack[i] = Math.cos(norm * Math.PI * 2.5 - 0.6) * (amp * 0.52)
      }

      for (let i = 0; i < BAR_COUNT; i++) {
        const norm = i / (BAR_COUNT - 1)
        const base =
          Math.sin(norm * Math.PI) * 0.55 +
          Math.abs(Math.sin(norm * Math.PI * 3.4 + 0.4)) * 0.3
        const bar = Math.min(0.92, base * (isPlaying ? 0.85 : 0.25))
        staticBars[i] = bar
        staticPeaks[i] = Math.min(1, bar + (isPlaying ? 0.08 : 0))
      }

      drawFrame(
        staticPrimary,
        staticMid,
        staticBack,
        staticBars,
        staticPeaks,
        isPlaying ? 0.75 : 0.25,
        0,
        targetColor,
      )
      onEnergyChangeRef.current?.(isPlaying ? 0.3 : 0)
    }

    redrawReducedRef.current = () => {
      if (prefersReducedMotion) {
        drawReducedMotionState()
      }
    }

    let rafId: number | null = null
    let nodes: AudioGraphNodes | null = null

    if (!isDemo && isPlaying && audioRef.current) {
      nodes = getOrCreateAudioGraph(audioRef.current)
      if (nodes && nodes.context.state === 'suspended') {
        void nodes.context.resume().catch(() => {})
      }
    }

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
    }

    let lastTimestamp = performance.now()
    let activeBlend = isPlaying ? 1 : 0.22
    let lastColorSampleMs = 0
    let targetColor = readTargetAccentColor(canvas, accentRgbRef.current, fallbackColor)

    const renderLoop = (timestamp: number) => {
      if (prefersReducedMotion) {
        drawReducedMotionState()
        stopLoop()
        return
      }

      const dt = Math.min(0.05, Math.max(0.004, (timestamp - lastTimestamp) / 1000))
      lastTimestamp = timestamp

      if (timestamp - lastColorSampleMs > 160) {
        lastColorSampleMs = timestamp
        targetColor = readTargetAccentColor(canvas, accentRgbRef.current, fallbackColor)
      }

      const colorSmooth = 1 - Math.exp(-5.5 * dt)
      colorRef.current.r += (targetColor.r - colorRef.current.r) * colorSmooth
      colorRef.current.g += (targetColor.g - colorRef.current.g) * colorSmooth
      colorRef.current.b += (targetColor.b - colorRef.current.b) * colorSmooth

      const blendSmooth = 1 - Math.exp(-(isPlaying ? 6.5 : 3.2) * dt)
      activeBlend += ((isPlaying ? 1 : 0) - activeBlend) * blendSmooth

      const primary = primaryWaveRef.current
      const mid = midWaveRef.current
      const back = backWaveRef.current
      const bars = barsRef.current
      const peaks = peaksRef.current
      const t = timestamp * 0.0022

      let totalEnergy = 0
      let bassEnergy = 0

      if (isPlaying && !isDemo && nodes) {
        nodes.analyser.getByteTimeDomainData(nodes.timeData)
        nodes.analyser.getByteFrequencyData(nodes.freqData)

        let lowMidEnergy = 0
        const energyBins = Math.max(8, Math.floor(nodes.freqData.length * 0.45))
        for (let b = 0; b < energyBins; b++) {
          lowMidEnergy += nodes.freqData[b] / 255
        }
        lowMidEnergy /= energyBins

        const bassBins = Math.max(4, Math.floor(nodes.freqData.length * 0.1))
        for (let b = 0; b < bassBins; b++) {
          bassEnergy += nodes.freqData[b] / 255
        }
        bassEnergy /= bassBins

        const timeLen = nodes.timeData.length
        const primaryDamp = 1 - Math.exp(-18 * dt)
        const midDamp = 1 - Math.exp(-10 * dt)
        const backDamp = 1 - Math.exp(-6.2 * dt)
        const barRise = 1 - Math.exp(-22 * dt)
        const barFall = 1 - Math.exp(-10 * dt)

        for (let i = 0; i < WAVE_POINTS; i++) {
          const norm = i / (WAVE_POINTS - 1)
          const srcIdx = Math.min(timeLen - 1, Math.floor(norm * (timeLen - 1)))
          const rawSample = (nodes.timeData[srcIdx] - 128) / 128
          const shaped = Math.max(-0.98, Math.min(0.98, rawSample * 1.95))
          const carrier =
            Math.sin(t * 2.1 + norm * Math.PI * 3.5) * (0.04 + lowMidEnergy * 0.16)
          const targetPrimary = shaped * (0.72 + lowMidEnergy * 0.42) + carrier

          const targetMid =
            Math.sin(t * 1.65 - norm * Math.PI * 4.2) * (0.1 + lowMidEnergy * 0.42) +
            shaped * 0.34
          const targetBack =
            Math.cos(t * 1.15 + norm * Math.PI * 2.8) * (0.08 + lowMidEnergy * 0.34) -
            shaped * 0.22

          primary[i] += (targetPrimary - primary[i]) * primaryDamp
          mid[i] += (targetMid - mid[i]) * midDamp
          back[i] += (targetBack - back[i]) * backDamp

          totalEnergy += Math.abs(primary[i])
        }

        // Map lower ~72% of FFT spectrum (most musical energy) onto BAR_COUNT bins
        const usableBins = Math.max(BAR_COUNT, Math.floor(nodes.freqData.length * 0.72))
        for (let i = 0; i < BAR_COUNT; i++) {
          const start = Math.floor((i / BAR_COUNT) * usableBins)
          const end = Math.max(start + 1, Math.floor(((i + 1) / BAR_COUNT) * usableBins))
          let sum = 0
          for (let bin = start; bin < end; bin++) {
            sum += nodes.freqData[bin] / 255
          }
          const avg = sum / (end - start)
          // Slight tilt boosts quieter highs so right-side EQ bars stay lively
          const tilt = 0.88 + (i / BAR_COUNT) * 0.38
          const targetBar = Math.min(1, avg * tilt)
          const damp = targetBar > bars[i] ? barRise : barFall
          bars[i] += (targetBar - bars[i]) * damp
          if (bars[i] >= peaks[i]) {
            peaks[i] = bars[i]
          } else {
            peaks[i] = Math.max(bars[i], peaks[i] - dt * 0.58)
          }
        }
      } else if (isPlaying) {
        const primaryDamp = 1 - Math.exp(-11 * dt)
        const midDamp = 1 - Math.exp(-8 * dt)
        const backDamp = 1 - Math.exp(-5.5 * dt)
        const barDamp = 1 - Math.exp(-12 * dt)
        const breath = 0.72 + Math.sin(t * 1.35) * 0.22

        for (let i = 0; i < WAVE_POINTS; i++) {
          const norm = i / (WAVE_POINTS - 1)
          const targetPrimary =
            (Math.sin(t * 2.4 + norm * Math.PI * 4.6) * 0.42 +
              Math.sin(t * 1.5 - norm * Math.PI * 2.8) * 0.32 +
              Math.cos(t * 3.1 + norm * Math.PI * 6.2) * 0.14) *
            breath

          const targetMid =
            (Math.sin(t * 1.8 - norm * Math.PI * 3.8 + 0.8) * 0.38 +
              Math.cos(t * 2.2 + norm * Math.PI * 2.4) * 0.24) *
            breath

          const targetBack =
            (Math.cos(t * 1.2 + norm * Math.PI * 2.6 - 0.5) * 0.34 +
              Math.sin(t * 1.9 + norm * Math.PI * 4.1) * 0.16) *
            breath

          primary[i] += (targetPrimary - primary[i]) * primaryDamp
          mid[i] += (targetMid - mid[i]) * midDamp
          back[i] += (targetBack - back[i]) * backDamp

          totalEnergy += Math.abs(primary[i])
        }

        for (let i = 0; i < BAR_COUNT; i++) {
          const norm = i / (BAR_COUNT - 1)
          const env = 0.45 + 0.55 * Math.sin(norm * Math.PI)
          const wave =
            0.46 +
            Math.sin(t * 3.1 + i * 0.58) * 0.28 +
            Math.cos(t * 1.9 - i * 0.37) * 0.18 +
            Math.sin(t * 4.4 + i * 1.12) * 0.12
          const targetBar = Math.max(0.08, Math.min(0.95, wave * env * breath))
          bars[i] += (targetBar - bars[i]) * barDamp
          if (bars[i] >= peaks[i]) {
            peaks[i] = bars[i]
          } else {
            peaks[i] = Math.max(bars[i], peaks[i] - dt * 0.42)
          }
        }
      } else {
        const idleDamp = 1 - Math.exp(-4.5 * dt)
        for (let i = 0; i < WAVE_POINTS; i++) {
          const norm = i / (WAVE_POINTS - 1)
          const targetPrimary = Math.sin(timestamp * 0.00095 + norm * Math.PI * 3.2) * 0.1
          const targetMid = Math.cos(timestamp * 0.00072 - norm * Math.PI * 2.4) * 0.075
          const targetBack = Math.sin(timestamp * 0.00058 + norm * Math.PI * 1.8 + 1) * 0.055

          primary[i] += (targetPrimary - primary[i]) * idleDamp
          mid[i] += (targetMid - mid[i]) * idleDamp
          back[i] += (targetBack - back[i]) * idleDamp

          totalEnergy += Math.abs(primary[i])
        }

        for (let i = 0; i < BAR_COUNT; i++) {
          const norm = i / (BAR_COUNT - 1)
          const targetBar =
            0.07 + Math.abs(Math.sin(timestamp * 0.001 + norm * Math.PI * 2.6)) * 0.11
          bars[i] += (targetBar - bars[i]) * idleDamp
          peaks[i] = Math.max(bars[i], peaks[i] - dt * 0.5)
        }
      }

      const avgEnergy = totalEnergy / WAVE_POINTS
      const targetEnergy =
        !isDemo && nodes ? Math.max(avgEnergy * 0.7, bassEnergy * 0.92) : avgEnergy
      const smoothEnergy =
        energyRef.current + (targetEnergy - energyRef.current) * (1 - Math.exp(-8 * dt))
      energyRef.current = smoothEnergy
      onEnergyChangeRef.current?.(isPlaying ? Math.min(1, smoothEnergy * 1.45) : 0)

      drawFrame(primary, mid, back, bars, peaks, activeBlend, t, colorRef.current)
      rafId = window.requestAnimationFrame(renderLoop)
    }

    const start = () => {
      stopLoop()
      if (prefersReducedMotion) {
        drawReducedMotionState()
        return
      }
      lastTimestamp = performance.now()
      rafId = window.requestAnimationFrame(renderLoop)
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      prefersReducedMotion = event.matches
      start()
    }

    reducedMotionQuery.addEventListener('change', handleMotionChange)

    const resizeObserver = new ResizeObserver(() => {
      resizeCanvas()
      if (prefersReducedMotion) {
        drawReducedMotionState()
      }
    })
    resizeObserver.observe(canvas)

    start()

    return () => {
      redrawReducedRef.current = null
      stopLoop()
      resizeObserver.disconnect()
      reducedMotionQuery.removeEventListener('change', handleMotionChange)
    }
  }, [canvasRef, audioRef, isPlaying, isDemo, isDark, disabled])
}
