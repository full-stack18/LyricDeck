import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { SeekBarStyleId } from '../config/seekBarStyles'
import { formatTime, getProgressPercent } from '../utils/time'

export interface SeekBarProps {
  currentTime: number
  duration: number
  bufferedPercent?: number
  disabled?: boolean
  styleId?: SeekBarStyleId
  compact?: boolean
  onSeek: (time: number) => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]
const SEGMENT_COUNT = 30
const COMPACT_SEGMENT_COUNT = 24
const SEGMENT_INDICES = Array.from({ length: SEGMENT_COUNT }, (_, i) => i)
const COMPACT_SEGMENT_INDICES = Array.from({ length: COMPACT_SEGMENT_COUNT }, (_, i) => i)

export function SeekBar({
  currentTime,
  duration,
  bufferedPercent = 0,
  disabled = false,
  styleId = 'classic',
  compact = false,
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

  const renderTrackVisual = () => {
    if (styleId === 'segmented') {
      const indices = compact ? COMPACT_SEGMENT_INDICES : SEGMENT_INDICES
      const count = indices.length
      const segSize = 100 / count
      return (
        <div className="relative flex w-full items-center gap-[2.5px]">
          {indices.map((index) => {
            const segStart = index * segSize
            const fillRatio = Math.max(
              0,
              Math.min(1, (displayPercent - segStart) / segSize),
            )
            const hoverRatio =
              showExpanded && hoverPercent !== null && !isDragging
                ? Math.max(0, Math.min(1, (hoverPercent - segStart) / segSize))
                : 0
            const isActiveEdge = fillRatio > 0 && fillRatio < 1
            return (
              <span
                key={index}
                className="relative flex-1 origin-center overflow-hidden rounded-full bg-slate-300/65 transition-[transform,background-color] duration-150 ease-[var(--ease-out)] dark:bg-white/[0.13]"
                style={{
                  height: compact ? '4px' : '5px',
                  transform: isActiveEdge && showExpanded
                    ? 'scaleY(1.48)'
                    : showExpanded
                      ? 'scaleY(1.26)'
                      : 'scaleY(1)',
                }}
              >
                {hoverRatio > 0 && fillRatio < 1 && (
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
                    style={{
                      width: `${hoverRatio * 100}%`,
                      backgroundColor: 'rgba(var(--ambient-rgb), 0.34)',
                    }}
                  />
                )}
                {fillRatio > 0 && (
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 rounded-full transition-[box-shadow] duration-150 ease-[var(--ease-out)]"
                    style={{
                      width: `${fillRatio * 100}%`,
                      background:
                        'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(var(--ambient-rgb), 0) 45%), rgb(var(--ambient-rgb))',
                      boxShadow:
                        fillRatio > 0.2
                          ? showExpanded
                            ? '0 0 8px rgba(var(--ambient-rgb), 0.62)'
                            : '0 0 5px rgba(var(--ambient-rgb), 0.38)'
                          : undefined,
                    }}
                  />
                )}
              </span>
            )
          })}
        </div>
      )
    }

    if (styleId === 'thin') {
      return (
        <div
          className="relative w-full origin-center rounded-full bg-slate-300/75 transition-transform duration-150 ease-[var(--ease-out)] dark:bg-white/[0.16]"
          style={{
            height: compact ? '2px' : '2.5px',
            transform: showExpanded ? 'scaleY(1.6)' : 'scaleY(1)',
          }}
        >
          {clampedBuffer > 0 && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-slate-400/35 dark:bg-white/20"
              style={{ width: `${clampedBuffer}%` }}
            />
          )}
          {showExpanded && hoverPercent !== null && !isDragging && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${hoverPercent}%`,
                backgroundColor: 'rgba(var(--ambient-rgb), 0.26)',
              }}
            />
          )}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full transition-[box-shadow] duration-150 ease-[var(--ease-out)]"
            style={{
              width: `${displayPercent}%`,
              backgroundColor: 'rgb(var(--ambient-rgb))',
              boxShadow: showExpanded
                ? '0 0 8px rgba(var(--ambient-rgb), 0.45)'
                : undefined,
            }}
          />
        </div>
      )
    }

    if (styleId === 'gradient-glow') {
      return (
        <div
          className="relative w-full origin-center rounded-full bg-slate-200/95 transition-transform duration-150 ease-[var(--ease-out)] dark:bg-[#2a2a2a]"
          style={{
            height: compact ? '4px' : '5px',
            transform: showExpanded ? 'scaleY(1.38)' : 'scaleY(1)',
          }}
        >
          {clampedBuffer > 0 && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${clampedBuffer}%`,
                backgroundColor: 'rgba(var(--ambient-rgb), 0.16)',
              }}
            />
          )}
          {showExpanded && hoverPercent !== null && !isDragging && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${hoverPercent}%`,
                backgroundColor: 'rgba(var(--ambient-rgb), 0.22)',
              }}
            />
          )}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full transition-[box-shadow] duration-150 ease-[var(--ease-out)]"
            style={{
              width: `${displayPercent}%`,
              background:
                'linear-gradient(90deg, rgba(var(--ambient-rgb), 0.58) 0%, rgb(var(--ambient-rgb)) 68%, rgba(255, 255, 255, 0.92) 100%)',
              boxShadow: showExpanded
                ? '0 0 12px rgba(var(--ambient-rgb), 0.62), 0 0 24px rgba(var(--ambient-rgb), 0.34)'
                : '0 0 9px rgba(var(--ambient-rgb), 0.42), 0 0 16px rgba(var(--ambient-rgb), 0.2)',
            }}
          />
        </div>
      )
    }

    if (styleId === 'neon') {
      return (
        <div
          className="relative w-full origin-center rounded-full bg-slate-300/60 transition-transform duration-150 ease-[var(--ease-out)] dark:bg-white/[0.11]"
          style={{
            height: compact ? '2.5px' : '3px',
            transform: showExpanded ? 'scaleY(1.52)' : 'scaleY(1)',
          }}
        >
          {showExpanded && hoverPercent !== null && !isDragging && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${hoverPercent}%`,
                backgroundColor: 'rgba(var(--ambient-rgb), 0.26)',
              }}
            />
          )}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full transition-[box-shadow] duration-150 ease-[var(--ease-out)]"
            style={{
              width: `${displayPercent}%`,
              backgroundColor: 'rgb(var(--ambient-rgb))',
              boxShadow: showExpanded
                ? '0 0 7px rgba(var(--ambient-rgb), 1), 0 0 16px rgba(var(--ambient-rgb), 0.72), 0 0 26px rgba(var(--ambient-rgb), 0.38)'
                : '0 0 5px rgba(var(--ambient-rgb), 0.9), 0 0 12px rgba(var(--ambient-rgb), 0.56)',
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] -translate-y-1/2 rounded-full bg-white/85"
            />
          </div>
        </div>
      )
    }

    // Default: classic (calibrated with dominant ambient accent)
    return (
      <div
        className="relative w-full origin-center rounded-full bg-slate-200/95 transition-transform duration-150 ease-[var(--ease-out)] dark:bg-[#323232]"
        style={{
          height: compact ? '3.5px' : '4px',
          transform: showExpanded ? 'scaleY(1.55)' : 'scaleY(1)',
        }}
      >
        {clampedBuffer > 0 && (
          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
            style={{
              width: `${clampedBuffer}%`,
              backgroundColor: 'rgba(var(--ambient-rgb), 0.2)',
            }}
          />
        )}

        {showExpanded && hoverPercent !== null && !isDragging && (
          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
            style={{
              width: `${hoverPercent}%`,
              backgroundColor: 'rgba(var(--ambient-rgb), 0.24)',
            }}
          />
        )}

        <div
          className="pointer-events-none absolute inset-y-0 left-0 rounded-full transition-[box-shadow] duration-150 ease-[var(--ease-out)]"
          style={{
            width: `${displayPercent}%`,
            background:
              'linear-gradient(90deg, rgba(var(--ambient-rgb), 0.78) 0%, rgb(var(--ambient-rgb)) 100%)',
            boxShadow: showExpanded
              ? '0 0 12px rgba(var(--ambient-rgb), 0.52)'
              : '0 0 8px rgba(var(--ambient-rgb), 0.32)',
          }}
        />
      </div>
    )
  }

  const renderThumb = () => {
    if (styleId === 'segmented') {
      return (
        <motion.span
          aria-hidden="true"
          animate={{
            scale: isDragging ? 1.18 : showExpanded ? 1.04 : 0.85,
            opacity: isDisabled ? 0 : showExpanded ? 1 : compact ? 0 : 0.78,
          }}
          transition={{ duration: 0.14, ease: UI_EASE }}
          className="relative block h-3.5 w-[4px] rounded-full bg-white shadow-[0_0_9px_rgba(var(--ambient-rgb),0.85),0_0_0_1px_rgba(var(--ambient-rgb),0.82)]"
        />
      )
    }

    if (styleId === 'thin') {
      return (
        <motion.span
          aria-hidden="true"
          animate={{
            scale: isDragging ? 1.18 : showExpanded ? 1 : 0.2,
            opacity: isDisabled ? 0 : showExpanded ? 1 : 0,
          }}
          transition={{ duration: 0.13, ease: UI_EASE }}
          className="relative block h-2.5 w-2.5 rounded-full border-[1.5px] border-white shadow-[0_0_0_1px_rgba(var(--ambient-rgb),0.6),0_0_10px_rgba(var(--ambient-rgb),0.55),0_2px_6px_rgba(0,0,0,0.28)]"
          style={{ backgroundColor: 'rgb(var(--ambient-rgb))' }}
        />
      )
    }

    if (styleId === 'gradient-glow') {
      return (
        <motion.span
          aria-hidden="true"
          animate={{
            scale: isDragging ? 1.24 : showExpanded ? 1.08 : compact ? 0.72 : 0.82,
            opacity: isDisabled ? 0 : showExpanded ? 1 : 0.94,
          }}
          transition={{ duration: 0.14, ease: UI_EASE }}
          className="relative flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white/95 bg-white shadow-[0_0_14px_rgba(var(--ambient-rgb),0.78),0_2px_7px_rgba(0,0,0,0.34)]"
        >
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'rgb(var(--ambient-rgb))' }}
          />
        </motion.span>
      )
    }

    if (styleId === 'neon') {
      return (
        <motion.span
          aria-hidden="true"
          animate={{
            scale: isDragging ? 1.28 : showExpanded ? 1.12 : compact ? 0.72 : 0.88,
            opacity: isDisabled ? 0 : 1,
          }}
          transition={{ duration: 0.14, ease: UI_EASE }}
          className="relative block h-3 w-3 rounded-full bg-white"
          style={{
            boxShadow:
              '0 0 0 2px rgb(var(--ambient-rgb)), 0 0 11px rgba(var(--ambient-rgb), 0.98), 0 0 20px rgba(var(--ambient-rgb), 0.68)',
          }}
        />
      )
    }

    return (
      <motion.span
        aria-hidden="true"
        animate={{
          scale: isDragging ? 1.22 : showExpanded ? 1.08 : compact ? 0.66 : 0.78,
          opacity: isDisabled ? 0 : showExpanded ? 1 : 0.92,
        }}
        transition={{ duration: 0.14, ease: UI_EASE }}
        className="relative block h-3.5 w-3.5 rounded-full border-2 border-white bg-white shadow-[0_0_0_1px_rgba(var(--ambient-rgb),0.55),0_2px_8px_rgba(15,23,42,0.28)] dark:border-[#1a1a1a] dark:bg-[#f2f2f2] dark:shadow-[0_0_0_1px_rgba(var(--ambient-rgb),0.6),0_2px_10px_rgba(0,0,0,0.68)]"
      />
    )
  }

  const slider = (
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
        compact
          ? 'group relative flex h-4 w-full min-w-0 touch-none select-none items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75'
          : 'ld-seekbar-track group relative flex h-7 min-w-0 flex-1 touch-none select-none items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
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
            className="ld-seek-tooltip pointer-events-none absolute -top-7 z-30 -translate-x-1/2"
          >
            <motion.div
              initial={{ opacity: 0, y: 4, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 2, scale: 0.95 }}
              transition={{ duration: 0.13, ease: UI_EASE }}
              style={{
                transformOrigin: 'bottom center',
                borderColor: 'rgba(var(--ambient-rgb), 0.34)',
                boxShadow:
                  '0 8px 20px -8px rgba(0, 0, 0, 0.45), 0 0 12px -4px rgba(var(--ambient-rgb), 0.28)',
              }}
              className="relative rounded-md border bg-white/95 px-2 py-0.5 font-mono text-[10.5px] leading-snug font-semibold tabular-nums text-slate-900 backdrop-blur-md dark:bg-[#191919]/95 dark:text-[#f2f2f2]"
            >
              {formatTime(tooltipTime)}
              <span
                aria-hidden="true"
                className="absolute -bottom-[3.5px] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rotate-45 border-r border-b bg-white/95 dark:bg-[#191919]/95"
                style={{ borderColor: 'rgba(var(--ambient-rgb), 0.34)' }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {showExpanded && hoverPercent !== null && !isDragging && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 z-10 h-2.5 w-[1.5px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            left: `${hoverPercent}%`,
            backgroundColor: 'rgba(var(--ambient-rgb), 0.6)',
          }}
        />
      )}

      {renderTrackVisual()}

      <div
        className="pointer-events-none absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${displayPercent}%` }}
      >
        {isDragging && (
          <span
            aria-hidden="true"
            className="seek-thumb-pulse-ring absolute -inset-1.5 rounded-full"
            style={{
              backgroundColor: 'rgba(var(--ambient-rgb), 0.42)',
            }}
          />
        )}
        {renderThumb()}
      </div>
    </div>
  )

  if (compact) {
    return (
      <div className="ld-seekbar-compact w-full shrink-0 space-y-1 px-0.5">
        {slider}
        <div className="mono-code flex items-center justify-between text-[10.5px] leading-none font-medium tabular-nums text-slate-600 dark:text-[#a4a4a4]">
          <span className="text-slate-800 dark:text-[#e2e2e2]">
            {formatTime(isDragging ? tooltipTime : currentTime)}
          </span>
          <span>{formatTime(safeDuration)}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="ld-seekbar flex w-full items-center gap-2.5 px-0.5 sm:gap-3">
      <span className="ld-seekbar-time mono-code w-10 shrink-0 text-left text-[11px] font-medium tabular-nums text-slate-800 sm:w-11 sm:text-[11.5px] dark:text-[#e5e5e5]">
        {formatTime(isDragging ? tooltipTime : currentTime)}
      </span>

      {slider}

      <span className="ld-seekbar-time mono-code w-10 shrink-0 text-right text-[11px] font-medium tabular-nums text-slate-500 sm:w-11 sm:text-[11.5px] dark:text-[#9a9a9a]">
        {formatTime(safeDuration)}
      </span>
    </div>
  )
}

export default SeekBar
