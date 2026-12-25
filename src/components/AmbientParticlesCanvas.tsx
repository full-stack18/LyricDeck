import { useEffect, useRef, type RefObject } from 'react'
import {
  DEFAULT_DARK_AMBIENT_RGB,
  DEFAULT_LIGHT_AMBIENT_RGB,
  parseRgbTriplet,
  type RgbColor,
} from '../utils/dominantColor'

export interface AmbientParticlesCanvasProps {
  energyRef: RefObject<number>
  accentRgb: string
  isDark: boolean
  isPlaying: boolean
  prefersReducedMotion: boolean
  aspectRatio?: '16:9' | '9:16'
}

type ParticleLayer = 'bokeh' | 'mid' | 'micro'

interface Particle {
  layer: ParticleLayer
  baseX: number
  y: number
  radius: number
  vx: number
  vy: number
  swayAmp: number
  swayFreq: number
  swayPhase: number
  alpha: number
  twinklePhase: number
  twinkleSpeed: number
  twinkleSecondaryFreq: number
}

const WHITE_CORE_TARGET: RgbColor = { r: 244, g: 249, b: 255 }
const BOKEH_COUNT = 14
const MID_COUNT = 26
const MICRO_COUNT = 36

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function mixRgb(a: RgbColor, b: RgbColor, amount: number): RgbColor {
  const t = Math.max(0, Math.min(1, amount))
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  }
}

function stratifiedCoord(
  index: number,
  total: number,
  jitter: number,
  rand: () => number,
): number {
  const band = (index + 0.5) / total
  const value = band + (rand() - 0.5) * jitter
  return Math.max(0.03, Math.min(0.97, value))
}

function createLayerParticles(
  layer: ParticleLayer,
  count: number,
  rand: () => number,
): Particle[] {
  const result: Particle[] = []

  for (let i = 0; i < count; i++) {
    // Stratified horizontal placement avoids empty gaps or harsh clustering
    const baseX = stratifiedCoord(i, count, 0.72 / Math.max(1, count / 4), rand)
    const y = (i * 0.61803398875 + rand() * 0.24) % 1

    if (layer === 'bokeh') {
      result.push({
        layer,
        baseX,
        y,
        radius: 0.036 + rand() * 0.052, // fraction of min(width, height)
        vx: (rand() - 0.5) * 0.0022,
        vy: -(0.004 + rand() * 0.0048),
        swayAmp: 0.008 + rand() * 0.014,
        swayFreq: 0.18 + rand() * 0.22,
        swayPhase: rand() * Math.PI * 2,
        alpha: 0.055 + rand() * 0.06,
        twinklePhase: rand() * Math.PI * 2,
        twinkleSpeed: 0.22 + rand() * 0.28,
        twinkleSecondaryFreq: 0.09 + rand() * 0.14,
      })
    } else if (layer === 'mid') {
      result.push({
        layer,
        baseX,
        y,
        radius: 2.5 + rand() * 3.4,
        vx: (rand() - 0.5) * 0.004,
        vy: -(0.0095 + rand() * 0.0105),
        swayAmp: 0.011 + rand() * 0.017,
        swayFreq: 0.42 + rand() * 0.42,
        swayPhase: rand() * Math.PI * 2,
        alpha: 0.17 + rand() * 0.21,
        twinklePhase: rand() * Math.PI * 2,
        twinkleSpeed: 0.58 + rand() * 0.72,
        twinkleSecondaryFreq: 0.24 + rand() * 0.34,
      })
    } else {
      result.push({
        layer,
        baseX,
        y,
        radius: 0.8 + rand() * 1.15,
        vx: (rand() - 0.5) * 0.0055,
        vy: -(0.018 + rand() * 0.018),
        swayAmp: 0.007 + rand() * 0.014,
        swayFreq: 0.72 + rand() * 0.65,
        swayPhase: rand() * Math.PI * 2,
        alpha: 0.18 + rand() * 0.28,
        twinklePhase: rand() * Math.PI * 2,
        twinkleSpeed: 0.9 + rand() * 1.15,
        twinkleSecondaryFreq: 0.41 + rand() * 0.48,
      })
    }
  }

  return result
}

function createParticles(): Particle[] {
  const rand = createSeededRandom(0x1a7e5c2b)
  // Order back-to-front: soft bokeh -> mid orbs -> crisp micro motes
  return [
    ...createLayerParticles('bokeh', BOKEH_COUNT, rand),
    ...createLayerParticles('mid', MID_COUNT, rand),
    ...createLayerParticles('micro', MICRO_COUNT, rand),
  ]
}

function getFrameHalfExtents(
  width: number,
  height: number,
  aspectRatio: '16:9' | '9:16',
): { hx: number; hy: number } {
  const availW = Math.max(1, width - 48)
  const availH = Math.max(1, height - 48)

  if (aspectRatio === '9:16') {
    const frameW = Math.min(availW, 30 * 16, (availH * 9) / 16)
    const frameH = (frameW * 16) / 9
    return { hx: frameW * 0.5, hy: frameH * 0.5 }
  }

  const frameW = Math.min(availW, 74 * 16, (availH * 16) / 9)
  const frameH = (frameW * 9) / 16
  return { hx: frameW * 0.5, hy: frameH * 0.5 }
}

export function AmbientParticlesCanvas({
  energyRef,
  accentRgb,
  isDark,
  isPlaying,
  prefersReducedMotion,
  aspectRatio = '16:9',
}: AmbientParticlesCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const accentRgbRef = useRef(accentRgb)
  const isPlayingRef = useRef(isPlaying)
  const aspectRatioRef = useRef(aspectRatio)
  const colorRef = useRef<RgbColor>(
    isDark ? { ...DEFAULT_DARK_AMBIENT_RGB } : { ...DEFAULT_LIGHT_AMBIENT_RGB },
  )
  const staticDrawRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    accentRgbRef.current = accentRgb
    if (prefersReducedMotion) {
      staticDrawRef.current?.()
    }
  }, [accentRgb, prefersReducedMotion])

  useEffect(() => {
    isPlayingRef.current = isPlaying
  }, [isPlaying])

  useEffect(() => {
    aspectRatioRef.current = aspectRatio
    if (prefersReducedMotion) {
      staticDrawRef.current?.()
    }
  }, [aspectRatio, prefersReducedMotion])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const fallback = isDark ? DEFAULT_DARK_AMBIENT_RGB : DEFAULT_LIGHT_AMBIENT_RGB
    const particles = createParticles()
    let width = 0
    let height = 0
    let rafId: number | null = null
    let lastTimestamp = performance.now()
    let smoothedBass = 0
    let elapsedSeconds = 0

    const drawScene = (
      timeSec: number,
      bass: number,
      baseColor: RgbColor,
    ) => {
      if (width <= 0 || height <= 0) return
      ctx.clearRect(0, 0, width, height)

      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const { hx, hy } = getFrameHalfExtents(width, height, aspectRatioRef.current)
      const frameReach = Math.max(110, minDim * 0.34)

      const ambient = {
        r: Math.round(baseColor.r),
        g: Math.round(baseColor.g),
        b: Math.round(baseColor.b),
      }
      const bokehCore = mixRgb(
        baseColor,
        WHITE_CORE_TARGET,
        isDark ? 0.24 : 0.1,
      )
      const midCore = mixRgb(baseColor, WHITE_CORE_TARGET, isDark ? 0.58 : 0.26)
      const microCore = mixRgb(
        baseColor,
        WHITE_CORE_TARGET,
        isDark ? 0.76 : 0.36,
      )

      // Subtle luminous atmosphere behind the framed window
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      const haloRx = Math.max(hx * 1.48, minDim * 0.42)
      const haloRy = Math.max(hy * 1.45, minDim * 0.4)
      ctx.translate(cx, cy)
      ctx.scale(1, haloRy / haloRx)
      const atmAlpha = (isDark ? 0.085 : 0.065) + bass * (isDark ? 0.055 : 0.035)
      const atmGradient = ctx.createRadialGradient(0, 0, haloRx * 0.15, 0, 0, haloRx)
      atmGradient.addColorStop(
        0,
        `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, ${atmAlpha})`,
      )
      atmGradient.addColorStop(
        0.58,
        `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, ${atmAlpha * 0.36})`,
      )
      atmGradient.addColorStop(
        1,
        `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, 0)`,
      )
      ctx.fillStyle = atmGradient
      ctx.beginPath()
      ctx.arc(0, 0, haloRx, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      // Additive optical bloom in dark mode; clean layered alpha in light mode
      ctx.save()
      ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over'
      const themeAlphaFactor = isDark ? 1 : 0.74

      for (const p of particles) {
        const sway =
          Math.sin(timeSec * p.swayFreq + p.swayPhase) * p.swayAmp +
          Math.sin(timeSec * p.swayFreq * 0.47 + p.swayPhase * 1.7) *
            (p.swayAmp * 0.32)
        const px = (p.baseX + sway) * width
        const py = p.y * height

        const dx = Math.max(0, Math.abs(px - cx) - hx)
        const dy = Math.max(0, Math.abs(py - cy) - hy)
        const outsideDist = Math.hypot(dx, dy)
        const nearFrame = Math.exp(-Math.pow(outsideDist / frameReach, 1.45))

        // Organic individual twinkle using two incommensurate harmonics
        const wavePrimary = Math.sin(timeSec * p.twinkleSpeed + p.twinklePhase)
        const waveSecondary = Math.sin(
          timeSec * p.twinkleSecondaryFreq + p.twinklePhase * 1.37,
        )
        const twinkle = 0.62 + wavePrimary * 0.26 + waveSecondary * 0.12

        const audioBoost = bass * (0.3 + 0.7 * nearFrame)

        if (p.layer === 'bokeh') {
          const baseRadius = Math.max(22, Math.min(82, p.radius * minDim))
          const radius = baseRadius * (1 + audioBoost * 0.16)
          const alpha = Math.min(
            isDark ? 0.19 : 0.14,
            p.alpha * twinkle * themeAlphaFactor * (0.9 + audioBoost * 0.42),
          )

          const gradient = ctx.createRadialGradient(px, py, 0, px, py, radius)
          gradient.addColorStop(
            0,
            `rgba(${bokehCore.r}, ${bokehCore.g}, ${bokehCore.b}, ${alpha})`,
          )
          gradient.addColorStop(
            0.44,
            `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, ${alpha * 0.72})`,
          )
          gradient.addColorStop(
            0.78,
            `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, ${alpha * 0.22})`,
          )
          gradient.addColorStop(
            1,
            `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, 0)`,
          )

          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.arc(px, py, radius, 0, Math.PI * 2)
          ctx.fill()
          continue
        }

        if (p.layer === 'mid') {
          const coreRadius = p.radius * (1 + audioBoost * 0.26)
          const haloRadius = coreRadius * (4.4 + audioBoost * 0.85)
          const alpha = Math.min(
            isDark ? 0.82 : 0.64,
            p.alpha * twinkle * themeAlphaFactor * (0.85 + audioBoost * 0.52),
          )

          const gradient = ctx.createRadialGradient(
            px,
            py,
            0,
            px,
            py,
            haloRadius,
          )
          gradient.addColorStop(
            0,
            `rgba(${midCore.r}, ${midCore.g}, ${midCore.b}, ${Math.min(0.95, alpha * 1.18)})`,
          )
          gradient.addColorStop(
            0.16,
            `rgba(${midCore.r}, ${midCore.g}, ${midCore.b}, ${alpha * 0.78})`,
          )
          gradient.addColorStop(
            0.38,
            `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, ${alpha * 0.34})`,
          )
          gradient.addColorStop(
            0.72,
            `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, ${alpha * 0.08})`,
          )
          gradient.addColorStop(
            1,
            `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, 0)`,
          )

          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.arc(px, py, haloRadius, 0, Math.PI * 2)
          ctx.fill()
          continue
        }

        // Foreground crisp micro-particles
        const coreRadius = p.radius * (1 + audioBoost * 0.22)
        const haloRadius = coreRadius * (3.1 + audioBoost * 0.6)
        const alpha = Math.min(
          isDark ? 0.88 : 0.7,
          p.alpha * twinkle * themeAlphaFactor * (0.82 + audioBoost * 0.48),
        )

        const gradient = ctx.createRadialGradient(px, py, 0, px, py, haloRadius)
        gradient.addColorStop(
          0,
          `rgba(${microCore.r}, ${microCore.g}, ${microCore.b}, ${Math.min(0.98, alpha * 1.25)})`,
        )
        gradient.addColorStop(
          0.26,
          `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, ${alpha * 0.52})`,
        )
        gradient.addColorStop(
          1,
          `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, 0)`,
        )

        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.arc(px, py, haloRadius, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.restore()

      // Clean edge vignette mask so particles softly dissolve at frame borders
      ctx.save()
      ctx.globalCompositeOperation = 'destination-in'
      const maskRx = width * 0.54
      const maskRy = height * 0.54
      ctx.translate(cx, cy)
      ctx.scale(1, maskRy / maskRx)
      const mask = ctx.createRadialGradient(0, 0, maskRx * 0.42, 0, 0, maskRx)
      mask.addColorStop(0, 'rgba(0, 0, 0, 1)')
      mask.addColorStop(0.68, 'rgba(0, 0, 0, 0.88)')
      mask.addColorStop(0.88, 'rgba(0, 0, 0, 0.34)')
      mask.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = mask
      ctx.fillRect(-maskRx, -maskRx, maskRx * 2, maskRx * 2)
      ctx.restore()
    }

    const drawStaticFrame = () => {
      const target = parseRgbTriplet(accentRgbRef.current, fallback)
      colorRef.current = { ...target }
      drawScene(3.2, 0, colorRef.current)
    }

    staticDrawRef.current = drawStaticFrame

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      if (prefersReducedMotion) {
        drawStaticFrame()
      }
    }

    resize()

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)

    if (prefersReducedMotion) {
      drawStaticFrame()
      return () => {
        staticDrawRef.current = null
        resizeObserver.disconnect()
      }
    }

    const tick = (timestamp: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (timestamp - lastTimestamp) / 1000))
      lastTimestamp = timestamp
      elapsedSeconds += dt

      const targetColor = parseRgbTriplet(accentRgbRef.current, fallback)
      const colorSmooth = 1 - Math.exp(-4.5 * dt)
      colorRef.current.r += (targetColor.r - colorRef.current.r) * colorSmooth
      colorRef.current.g += (targetColor.g - colorRef.current.g) * colorSmooth
      colorRef.current.b += (targetColor.b - colorRef.current.b) * colorSmooth

      const rawBass = isPlayingRef.current
        ? Math.max(0, Math.min(1, energyRef.current))
        : 0
      // Soft attack and slower release keep audio reactivity cinematic, never jittery
      const bassRate = rawBass > smoothedBass ? 5.2 : 2.5
      const bassSmooth = 1 - Math.exp(-bassRate * dt)
      smoothedBass += (rawBass - smoothedBass) * bassSmooth

      const driftFactor = isPlayingRef.current
        ? 1 + smoothedBass * 0.55
        : 0.38

      for (const p of particles) {
        const layerSpeed =
          p.layer === 'bokeh' ? 0.55 : p.layer === 'mid' ? 0.95 : 1.25
        p.baseX += p.vx * dt * driftFactor * layerSpeed
        p.y += p.vy * dt * driftFactor * layerSpeed

        if (p.y < -0.14) {
          p.y = 1.14
          p.baseX = 0.04 + Math.random() * 0.92
        }
        if (p.baseX < -0.08) p.baseX = 1.08
        else if (p.baseX > 1.08) p.baseX = -0.08
      }

      drawScene(elapsedSeconds, smoothedBass, colorRef.current)
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      staticDrawRef.current = null
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      resizeObserver.disconnect()
    }
  }, [energyRef, isDark, prefersReducedMotion])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
    />
  )
}

export default AmbientParticlesCanvas
