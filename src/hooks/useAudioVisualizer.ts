import { useEffect, useRef, type RefObject } from 'react'
import {
  DEFAULT_DARK_AMBIENT_RGB,
  DEFAULT_LIGHT_AMBIENT_RGB,
  parseRgbTriplet,
  type RgbColor,
} from '../utils/dominantColor'

interface AudioGraphNodes {
  context: AudioContext
  source: MediaElementAudioSourceNode
  analyser: AnalyserNode
  timeData: Uint8Array<ArrayBuffer>
  freqData: Uint8Array<ArrayBuffer>
}

const audioGraphCache = new WeakMap<HTMLAudioElement, AudioGraphNodes>()
const WAVE_POINTS = 64

function getOrCreateAudioGraph(audio: HTMLAudioElement): AudioGraphNodes | null {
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
  onEnergyChange?: (energy: number) => void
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
    // Smooth cosine/sine taper so both edges melt gracefully into the baseline.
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

export function useAudioVisualizer({
  canvasRef,
  audioRef,
  isPlaying,
  isDemo,
  isDark = true,
  accentRgb,
  onEnergyChange,
}: UseAudioVisualizerOptions) {
  const primaryWaveRef = useRef<number[]>(new Array<number>(WAVE_POINTS).fill(0))
  const midWaveRef = useRef<number[]>(new Array<number>(WAVE_POINTS).fill(0))
  const backWaveRef = useRef<number[]>(new Array<number>(WAVE_POINTS).fill(0))
  const energyRef = useRef(0)
  const colorRef = useRef<RgbColor>(
    isDark ? { ...DEFAULT_DARK_AMBIENT_RGB } : { ...DEFAULT_LIGHT_AMBIENT_RGB },
  )
  const accentRgbRef = useRef(accentRgb)
  const onEnergyChangeRef = useRef(onEnergyChange)

  useEffect(() => {
    accentRgbRef.current = accentRgb
  }, [accentRgb])

  useEffect(() => {
    onEnergyChangeRef.current = onEnergyChange
  }, [onEnergyChange])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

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

    const drawFrame = (
      primary: readonly number[],
      mid: readonly number[],
      back: readonly number[],
      activeBlend: number,
      phase: number,
      color: RgbColor,
    ) => {
      if (cssWidth <= 0 || cssHeight <= 0) return

      ctx.clearRect(0, 0, cssWidth, cssHeight)

      const centerY = cssHeight / 2
      const maxAmplitude = Math.max(6, centerY - 4)
      const r = Math.round(color.r)
      const g = Math.round(color.g)
      const b = Math.round(color.b)

      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      // Delicate center baseline fading seamlessly at both sides.
      const baselineAlpha = isDark ? 0.14 + activeBlend * 0.08 : 0.18 + activeBlend * 0.08
      ctx.strokeStyle = createHorizontalFadeStroke(ctx, cssWidth, r, g, b, baselineAlpha)
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, centerY)
      ctx.lineTo(cssWidth, centerY)
      ctx.stroke()

      // Back atmospheric layer.
      buildSmoothWavePath(
        ctx,
        back,
        cssWidth,
        centerY,
        maxAmplitude,
        phase * 0.65 + 1.4,
        1.05,
        true,
      )
      ctx.fillStyle = createVerticalFillGradient(
        ctx,
        centerY,
        maxAmplitude,
        r,
        g,
        b,
        isDark ? 0.075 + activeBlend * 0.065 : 0.065 + activeBlend * 0.06,
      )
      ctx.fill()

      buildSmoothWavePath(
        ctx,
        back,
        cssWidth,
        centerY,
        maxAmplitude,
        phase * 0.65 + 1.4,
        1.05,
        false,
      )
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.16 + activeBlend * 0.12 : 0.18 + activeBlend * 0.14,
      )
      ctx.lineWidth = 1
      ctx.stroke()

      // Mid harmonic layer.
      buildSmoothWavePath(
        ctx,
        mid,
        cssWidth,
        centerY,
        maxAmplitude,
        -phase * 0.9 + 0.5,
        0.95,
        true,
      )
      ctx.fillStyle = createVerticalFillGradient(
        ctx,
        centerY,
        maxAmplitude * 0.92,
        r,
        g,
        b,
        isDark ? 0.095 + activeBlend * 0.09 : 0.085 + activeBlend * 0.08,
      )
      ctx.fill()

      buildSmoothWavePath(
        ctx,
        mid,
        cssWidth,
        centerY,
        maxAmplitude,
        -phase * 0.9 + 0.5,
        0.95,
        false,
      )
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.28 + activeBlend * 0.22 : 0.26 + activeBlend * 0.22,
      )
      ctx.lineWidth = 1.2
      ctx.stroke()

      // Front primary continuous Bézier waveform.
      buildSmoothWavePath(
        ctx,
        primary,
        cssWidth,
        centerY,
        maxAmplitude,
        0,
        1,
        true,
      )
      ctx.fillStyle = createVerticalFillGradient(
        ctx,
        centerY,
        maxAmplitude,
        r,
        g,
        b,
        isDark ? 0.12 + activeBlend * 0.11 : 0.1 + activeBlend * 0.1,
      )
      ctx.fill()

      buildSmoothWavePath(
        ctx,
        primary,
        cssWidth,
        centerY,
        maxAmplitude,
        0,
        1,
        false,
      )
      ctx.strokeStyle = createHorizontalFadeStroke(
        ctx,
        cssWidth,
        r,
        g,
        b,
        isDark ? 0.52 + activeBlend * 0.42 : 0.54 + activeBlend * 0.36,
      )
      ctx.lineWidth = 1.7
      ctx.stroke()

      ctx.restore()
    }

    const drawReducedMotionState = () => {
      const targetColor = readTargetAccentColor(canvas, accentRgbRef.current, fallbackColor)
      colorRef.current = { ...targetColor }

      const staticPrimary = new Array<number>(WAVE_POINTS)
      const staticMid = new Array<number>(WAVE_POINTS)
      const staticBack = new Array<number>(WAVE_POINTS)
      const amp = isPlaying ? 0.44 : 0.12

      for (let i = 0; i < WAVE_POINTS; i++) {
        const norm = i / (WAVE_POINTS - 1)
        staticPrimary[i] = Math.sin(norm * Math.PI * 4) * amp
        staticMid[i] = Math.sin(norm * Math.PI * 3 + 0.9) * (amp * 0.72)
        staticBack[i] = Math.cos(norm * Math.PI * 2.5 - 0.6) * (amp * 0.52)
      }

      drawFrame(staticPrimary, staticMid, staticBack, isPlaying ? 0.75 : 0.25, 0, targetColor)
      onEnergyChangeRef.current?.(isPlaying ? 0.3 : 0)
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

      // Poll CSS var at most ~6 times/sec if no explicit accentRgb prop is passed.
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

        // Sub-bass & bass energy (roughly lower ~10% of spectrum) for subtle ambient pulse.
        const bassBins = Math.max(4, Math.floor(nodes.freqData.length * 0.1))
        for (let b = 0; b < bassBins; b++) {
          bassEnergy += nodes.freqData[b] / 255
        }
        bassEnergy /= bassBins

        const timeLen = nodes.timeData.length
        const primaryDamp = 1 - Math.exp(-18 * dt)
        const midDamp = 1 - Math.exp(-10 * dt)
        const backDamp = 1 - Math.exp(-6.2 * dt)

        for (let i = 0; i < WAVE_POINTS; i++) {
          const norm = i / (WAVE_POINTS - 1)
          const srcIdx = Math.min(timeLen - 1, Math.floor(norm * (timeLen - 1)))
          const rawSample = (nodes.timeData[srcIdx] - 128) / 128
          // Blend actual waveform displacement with a gentle musical carrier when track is quiet.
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
      } else if (isPlaying) {
        const primaryDamp = 1 - Math.exp(-11 * dt)
        const midDamp = 1 - Math.exp(-8 * dt)
        const backDamp = 1 - Math.exp(-5.5 * dt)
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
      }

      const avgEnergy = totalEnergy / WAVE_POINTS
      const targetEnergy =
        !isDemo && nodes ? Math.max(avgEnergy * 0.7, bassEnergy * 0.92) : avgEnergy
      const smoothEnergy =
        energyRef.current + (targetEnergy - energyRef.current) * (1 - Math.exp(-8 * dt))
      energyRef.current = smoothEnergy
      onEnergyChangeRef.current?.(isPlaying ? Math.min(1, smoothEnergy * 1.45) : 0)

      drawFrame(primary, mid, back, activeBlend, t, colorRef.current)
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
      stopLoop()
      resizeObserver.disconnect()
      reducedMotionQuery.removeEventListener('change', handleMotionChange)
    }
  }, [canvasRef, audioRef, isPlaying, isDemo, isDark])
}
