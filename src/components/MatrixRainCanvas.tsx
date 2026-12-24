import { useEffect, useRef } from 'react'

export interface MatrixRainCanvasProps {
  prefersReducedMotion: boolean
}

const MATRIX_GLYPHS = 'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF'
const COLUMN_WIDTH = 18
const FONT_SIZE = 13
const FRAME_INTERVAL_MS = 65

export function MatrixRainCanvas({ prefersReducedMotion }: MatrixRainCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (prefersReducedMotion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let drops: number[] = []
    let speeds: number[] = []
    let rafId: number | null = null
    let lastTick = 0

    const initDrops = (nextWidth: number) => {
      const columns = Math.max(1, Math.floor(nextWidth / COLUMN_WIDTH))
      drops = Array.from({ length: columns }, () => Math.random() * -32)
      speeds = Array.from({ length: columns }, () => 0.45 + Math.random() * 0.65)
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      initDrops(width)
    }

    resize()

    const draw = (timestamp: number) => {
      rafId = window.requestAnimationFrame(draw)
      if (width <= 0 || height <= 0) return
      if (timestamp - lastTick < FRAME_INTERVAL_MS) return
      lastTick = timestamp

      // Gentle fade trail tuned to keep the #050a05 canvas clean and text readable
      ctx.fillStyle = 'rgba(5, 10, 5, 0.14)'
      ctx.fillRect(0, 0, width, height)

      ctx.font = `500 ${FONT_SIZE}px "JetBrains Mono", ui-monospace, monospace`
      ctx.textBaseline = 'top'

      for (let i = 0; i < drops.length; i++) {
        const y = drops[i] * FONT_SIZE
        const x = i * COLUMN_WIDTH + 3

        if (y >= -FONT_SIZE && y <= height) {
          const glyph =
            MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)] ?? '0'
          const isHead = Math.random() > 0.72
          ctx.fillStyle = isHead
            ? 'rgba(0, 255, 65, 0.34)'
            : 'rgba(0, 200, 50, 0.22)'
          ctx.fillText(glyph, x, y)
        }

        if (y > height + FONT_SIZE * 2 && Math.random() > 0.96) {
          drops[i] = Math.random() * -14
          speeds[i] = 0.45 + Math.random() * 0.65
        } else {
          drops[i] += speeds[i]
        }
      }
    }

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    rafId = window.requestAnimationFrame(draw)

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      resizeObserver.disconnect()
    }
  }, [prefersReducedMotion])

  if (prefersReducedMotion) {
    return null
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full opacity-[0.28] select-none"
    />
  )
}

export default MatrixRainCanvas
