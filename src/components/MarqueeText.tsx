import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

type MarqueePhase = 'start' | 'scrolling' | 'end' | 'returning'

interface MarqueeState {
  key: string
  phase: MarqueePhase
}

export interface MarqueeTextProps {
  text: string
  className?: string
  /** 'auto' loops automatically (recording mode); 'hover' scrolls on pointer hover (normal view). */
  mode?: 'auto' | 'hover'
  /** Forward scroll speed in pixels per second. Defaults to 30. */
  speed?: number
  /** Pause before starting forward scroll in auto mode (ms). Defaults to 2500. */
  startPauseMs?: number
  /** Pause at the end before returning in auto mode (ms). Defaults to 2000. */
  endPauseMs?: number
  /** Optional native title tooltip override. Defaults to `text` in hover mode. */
  title?: string
}

const DEFAULT_SPEED_PX_PER_SEC = 30
const DEFAULT_START_PAUSE_MS = 2500
const DEFAULT_END_PAUSE_MS = 2000
const OVERFLOW_THRESHOLD_PX = 1
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {}
  }
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY)
  mediaQuery.addEventListener('change', onStoreChange)
  return () => mediaQuery.removeEventListener('change', onStoreChange)
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

function getReducedMotionServerSnapshot(): boolean {
  return false
}

export function MarqueeText({
  text,
  className,
  mode = 'hover',
  speed = DEFAULT_SPEED_PX_PER_SEC,
  startPauseMs = DEFAULT_START_PAUSE_MS,
  endPauseMs = DEFAULT_END_PAUSE_MS,
  title,
}: MarqueeTextProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null)
  const textRef = useRef<HTMLSpanElement | null>(null)
  const hoverTimerRef = useRef<number | undefined>(undefined)

  const [overflowDistance, setOverflowDistance] = useState(0)
  const [marqueeState, setMarqueeState] = useState<MarqueeState>({
    key: '',
    phase: 'start',
  })

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  )

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== undefined) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = undefined
    }
  }, [])

  useEffect(() => {
    const container = containerRef.current
    const textEl = textRef.current
    if (!container || !textEl) return

    let active = true

    const measure = () => {
      if (!active) return
      const contentWidth = Math.max(container.scrollWidth, textEl.scrollWidth)
      const rawOverflow = contentWidth - container.clientWidth
      const nextDistance =
        rawOverflow > OVERFLOW_THRESHOLD_PX ? Math.ceil(rawOverflow) : 0
      setOverflowDistance((prev) => (prev === nextDistance ? prev : nextDistance))
    }

    measure()

    let observer: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      observer.observe(container)
      observer.observe(textEl)
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(measure)
    }

    return () => {
      active = false
      observer?.disconnect()
    }
  }, [text])

  const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : DEFAULT_SPEED_PX_PER_SEC
  const isOverflowing = overflowDistance > 0
  const canAnimate = isOverflowing && !prefersReducedMotion
  const stateKey = `${mode}:${text}:${overflowDistance}:${canAnimate ? 1 : 0}`

  const scrollDurationMs = Math.max(
    800,
    Math.round((overflowDistance / safeSpeed) * 1000),
  )
  const autoReturnDurationMs = Math.min(
    1800,
    Math.max(650, Math.round(overflowDistance * 7)),
  )
  const hoverReturnDurationMs = Math.min(
    750,
    Math.max(360, Math.round(overflowDistance * 3.5)),
  )

  useEffect(() => {
    return () => clearHoverTimer()
  }, [clearHoverTimer, stateKey])

  useEffect(() => {
    if (mode !== 'auto' || !canAnimate) return

    let cancelled = false
    let timerId: number | undefined

    const scheduleCycle = () => {
      if (cancelled) return

      timerId = window.setTimeout(() => {
        if (cancelled) return
        setMarqueeState({ key: stateKey, phase: 'scrolling' })

        timerId = window.setTimeout(() => {
          if (cancelled) return
          setMarqueeState({ key: stateKey, phase: 'end' })

          timerId = window.setTimeout(() => {
            if (cancelled) return
            setMarqueeState({ key: stateKey, phase: 'returning' })

            timerId = window.setTimeout(() => {
              if (cancelled) return
              setMarqueeState({ key: stateKey, phase: 'start' })
              scheduleCycle()
            }, autoReturnDurationMs)
          }, endPauseMs)
        }, scrollDurationMs)
      }, startPauseMs)
    }

    scheduleCycle()

    return () => {
      cancelled = true
      if (timerId !== undefined) {
        window.clearTimeout(timerId)
      }
    }
  }, [
    mode,
    canAnimate,
    stateKey,
    startPauseMs,
    endPauseMs,
    scrollDurationMs,
    autoReturnDurationMs,
  ])

  const effectivePhase: MarqueePhase =
    canAnimate && marqueeState.key === stateKey ? marqueeState.phase : 'start'

  const handleMouseEnter = () => {
    if (mode !== 'hover' || !canAnimate) return
    clearHoverTimer()
    setMarqueeState({ key: stateKey, phase: 'scrolling' })
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = undefined
      setMarqueeState({ key: stateKey, phase: 'end' })
    }, scrollDurationMs)
  }

  const handleMouseLeave = () => {
    if (mode !== 'hover' || !canAnimate) return
    clearHoverTimer()
    if (effectivePhase === 'start') return
    setMarqueeState({ key: stateKey, phase: 'returning' })
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = undefined
      setMarqueeState({ key: stateKey, phase: 'start' })
    }, hoverReturnDurationMs)
  }

  const translateX =
    effectivePhase === 'scrolling' || effectivePhase === 'end'
      ? -overflowDistance
      : 0

  let transitionStyle = 'none'
  if (canAnimate) {
    if (effectivePhase === 'scrolling') {
      transitionStyle = `transform ${scrollDurationMs}ms linear`
    } else if (effectivePhase === 'returning') {
      const returnDuration =
        mode === 'auto' ? autoReturnDurationMs : hoverReturnDurationMs
      transitionStyle = `transform ${returnDuration}ms cubic-bezier(0.25, 0.1, 0.25, 1)`
    }
  }

  const maskClass = !isOverflowing
    ? ''
    : effectivePhase === 'end'
      ? 'marquee-mask marquee-mask-left'
      : effectivePhase === 'scrolling' || effectivePhase === 'returning'
        ? 'marquee-mask marquee-mask-both'
        : 'marquee-mask marquee-mask-right'

  const resolvedTitle = title ?? (mode === 'hover' ? text : undefined)

  return (
    <span
      ref={containerRef}
      title={resolvedTitle}
      onMouseEnter={mode === 'hover' ? handleMouseEnter : undefined}
      onMouseLeave={mode === 'hover' ? handleMouseLeave : undefined}
      className={[
        'block w-full overflow-hidden whitespace-nowrap',
        maskClass,
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        ref={textRef}
        className="block w-max whitespace-nowrap"
        style={{
          transform: canAnimate ? `translate3d(${translateX}px, 0, 0)` : 'none',
          transition: transitionStyle,
          willChange: canAnimate ? 'transform' : undefined,
        }}
      >
        {text}
      </span>
    </span>
  )
}

export default MarqueeText
