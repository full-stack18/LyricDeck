import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { formatTime, getProgressPercent } from '../utils/time'

export interface SeekBarProps {
  currentTime: number
  duration: number
  bufferedPercent?: number
  disabled?: boolean
  onSeek: (time: number) => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]

export function SeekBar({
  currentTime,
  duration,
  bufferedPercent = 0,
  disabled = false,
  onSeek,
}: SeekBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [isHovered, setIsHovered] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [hoverPercent, setHoverPercent] = useState<number | null>(null)
  const [dragPercent, setDragPercent] = useState<number | null>(null)

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0
  const isDisabled = disabled || safeDuration <= 0
  const actualPercent = getProgressPercent(currentTime, safeDuration)
  const displayPercent = isDragging && dragPercent !== null ? dragPercent : actualPercent
  const clampedBuffer = Math.max(0, Math.min(100, bufferedPercent))

  const getPercentFromClientX = useCallback((clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 0
    return Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100))
  }, [])

  const seekFromPercent = useCallback(
    (percent: number) => {
      if (isDisabled) return
      onSeek((percent / 100) * safeDuration)
    },
    [isDisabled, onSeek, safeDuration],
  )

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (isDisabled) return
    if (event.button !== 0 && event.pointerType === 'mouse') return

    event.currentTarget.setPointerCapture(event.pointerId)
    const percent = getPercentFromClientX(event.clientX)
    setIsDragging(true)
    setDragPercent(percent)
    setHoverPercent(percent)
    seekFromPercent(percent)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (isDisabled) return
    const percent = getPercentFromClientX(event.clientX)
    setHoverPercent(percent)
    if (isDragging) {
      setDragPercent(percent)
      seekFromPercent(percent)
    }
  }

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setIsDragging(false)
    setDragPercent(null)
  }

  const handlePointerLeave = () => {
    setIsHovered(false)
    if (!isDragging) {
      setHoverPercent(null)
    }
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (isDisabled) return

    const step = event.shiftKey ? 10 : 2
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      onSeek(Math.max(0, currentTime - step))
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      onSeek(Math.min(safeDuration, currentTime + step))
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      event.stopPropagation()
      onSeek(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      event.stopPropagation()
      onSeek(safeDuration)
    }
  }

  const showExpanded = (isHovered || isDragging) && !isDisabled
  const tooltipPercent = isDragging
    ? displayPercent
    : hoverPercent !== null
      ? hoverPercent
      : null
  const tooltipTime =
    tooltipPercent !== null ? (tooltipPercent / 100) * safeDuration : 0

  return (
    <div className="ld-seekbar flex w-full items-center gap-2.5 sm:gap-3">
      <span className="ld-seekbar-time mono-code w-11 shrink-0 text-right text-[11px] font-medium tabular-nums text-slate-700 sm:text-xs dark:text-[#d4d4d4]">
        {formatTime(isDragging ? tooltipTime : currentTime)}
      </span>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={isDisabled ? -1 : 0}
        aria-label="Progreso de reproducción"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration * 10) / 10}
        aria-valuenow={Math.round(Math.min(currentTime, safeDuration) * 10) / 10}
        aria-valuetext={`${formatTime(currentTime)} de ${formatTime(safeDuration)}`}
        aria-disabled={isDisabled}
        onPointerEnter={() => setIsHovered(true)}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className={[
          'ld-seekbar-track group relative flex h-7 min-w-0 flex-1 touch-none select-none items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
          isDisabled
            ? 'cursor-not-allowed opacity-45'
            : isDragging
              ? 'cursor-grabbing'
              : 'cursor-pointer',
        ].join(' ')}
      >
        <AnimatePresence>
          {showExpanded && tooltipPercent !== null && (
            <div
              key="seek-tooltip-pos"
              style={{
                left: `clamp(24px, ${tooltipPercent}%, calc(100% - 24px))`,
              }}
              className="pointer-events-none absolute -top-7 z-20 -translate-x-1/2"
            >
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 2, scale: 0.95 }}
                transition={{ duration: 0.13, ease: UI_EASE }}
                style={{ transformOrigin: 'bottom center' }}
                className="rounded-md border border-slate-200/90 bg-white px-2 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-slate-900 shadow-[0_6px_18px_-6px_rgba(15,23,42,0.22)] dark:border-[#333333] dark:bg-[#1e1e1e] dark:text-[#e5e5e5] dark:shadow-[0_8px_22px_-8px_rgba(0,0,0,0.75)]"
              >
                {formatTime(tooltipTime)}
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <div
          className="relative w-full origin-center rounded-full bg-slate-200/95 transition-transform duration-150 ease-[var(--ease-out)] dark:bg-[#333333]"
          style={{
            height: '4px',
            transform: showExpanded ? 'scaleY(1.6)' : 'scaleY(1)',
          }}
        >
          {clampedBuffer > 0 && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-sky-500/20 dark:bg-sky-300/20"
              style={{ width: `${clampedBuffer}%` }}
            />
          )}

          {showExpanded && hoverPercent !== null && !isDragging && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-sky-500/18 dark:bg-sky-300/16"
              style={{ width: `${hoverPercent}%` }}
            />
          )}

          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-sky-600 to-cyan-500 shadow-[0_0_12px_rgba(8,145,178,0.35)] dark:from-sky-400 dark:to-cyan-400 dark:shadow-[0_0_14px_rgba(56,189,248,0.58)]"
            style={{ width: `${displayPercent}%` }}
          />
        </div>

        <div
          className="pointer-events-none absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${displayPercent}%` }}
        >
          {isDragging && (
            <span
              aria-hidden="true"
              className="seek-thumb-pulse-ring absolute -inset-1.5 rounded-full bg-sky-500/45 dark:bg-sky-400/50"
            />
          )}
          <motion.span
            aria-hidden="true"
            animate={{
              scale: isDragging ? 1.24 : showExpanded ? 1.08 : 0.72,
              opacity: isDisabled ? 0 : showExpanded ? 1 : 0.9,
            }}
            transition={{ duration: 0.14, ease: UI_EASE }}
            className="relative block h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-600 shadow-[0_0_0_1px_rgba(2,132,199,0.45),0_2px_8px_rgba(15,23,42,0.28)] dark:border-[#1e1e1e] dark:bg-[#e5e5e5] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.25),0_2px_8px_rgba(0,0,0,0.65)]"
          />
        </div>
      </div>

      <span className="ld-seekbar-time mono-code w-11 shrink-0 text-[11px] tabular-nums text-slate-500 sm:text-xs dark:text-[#8c8c8c]">
        {formatTime(safeDuration)}
      </span>
    </div>
  )
}

export default SeekBar
