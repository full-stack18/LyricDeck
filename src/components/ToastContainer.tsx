import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'

export type ToastKind = 'info' | 'success' | 'warning'

export interface ToastItem {
  id: string
  kind: ToastKind
  message: string
  durationMs?: number
  /** Bumped when an existing deduped toast is updated so the auto-dismiss timer resets. */
  nonce?: number
}

export interface ToastContainerProps {
  toasts: readonly ToastItem[]
  onDismiss: (id: string) => void
}

const DEFAULT_TOAST_DURATION_MS = 3000
const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]

interface ToastCardProps {
  toast: ToastItem
  onDismiss: (id: string) => void
}

function ToastCard({ toast, onDismiss }: ToastCardProps) {
  const timerRef = useRef<number | null>(null)
  const remainingRef = useRef<number>(toast.durationMs ?? DEFAULT_TOAST_DURATION_MS)
  const startedAtRef = useRef<number>(0)
  const pausedRef = useRef<boolean>(false)

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const startTimer = (ms: number) => {
    clearTimer()
    startedAtRef.current = Date.now()
    remainingRef.current = ms
    timerRef.current = window.setTimeout(() => {
      onDismiss(toast.id)
    }, ms)
  }

  useEffect(() => {
    const duration = toast.durationMs ?? DEFAULT_TOAST_DURATION_MS
    remainingRef.current = duration
    if (!pausedRef.current) {
      startTimer(duration)
    }
    return clearTimer
    // Re-arm timer whenever toast is refreshed via nonce or duration changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast.id, toast.nonce, toast.durationMs])

  const handlePause = () => {
    if (pausedRef.current) return
    pausedRef.current = true
    if (timerRef.current !== null) {
      const elapsed = Date.now() - startedAtRef.current
      remainingRef.current = Math.max(400, remainingRef.current - elapsed)
      clearTimer()
    }
  }

  const handleResume = () => {
    if (!pausedRef.current) return
    pausedRef.current = false
    startTimer(remainingRef.current)
  }

  const Icon =
    toast.kind === 'success'
      ? CheckCircle2
      : toast.kind === 'warning'
        ? AlertTriangle
        : Info

  const iconColorClass =
    toast.kind === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : toast.kind === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-sky-600 dark:text-sky-400'

  const accentBarClass =
    toast.kind === 'success'
      ? 'bg-emerald-500/80 dark:bg-emerald-400/80'
      : toast.kind === 'warning'
        ? 'bg-amber-500/80 dark:bg-amber-400/80'
        : 'bg-sky-500/80 dark:bg-sky-400/80'

  return (
    <motion.div
      layout
      role={toast.kind === 'warning' ? 'alert' : 'status'}
      aria-live={toast.kind === 'warning' ? 'assertive' : 'polite'}
      initial={{ opacity: 0, transform: 'translateY(12px) scale(0.96)' }}
      animate={{ opacity: 1, transform: 'translateY(0px) scale(1)' }}
      exit={{
        opacity: 0,
        transform: 'translateY(6px) scale(0.97)',
        transition: { duration: 0.16, ease: UI_EASE },
      }}
      transition={{ duration: 0.22, ease: UI_EASE }}
      onMouseEnter={handlePause}
      onMouseLeave={handleResume}
      onFocus={handlePause}
      onBlur={handleResume}
      className="pointer-events-auto relative flex w-[min(21.5rem,calc(100vw-2rem))] items-start gap-2.5 overflow-hidden rounded-xl border border-slate-200/95 bg-white/96 py-2.5 pr-2.5 pl-3.5 text-slate-800 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.22),0_2px_8px_-2px_rgba(15,23,42,0.08)] backdrop-blur-md dark:border-[#323232] dark:bg-[#1e1e1e]/96 dark:text-[#e5e5e5] dark:shadow-[0_16px_42px_-12px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.05)]"
    >
      <span
        aria-hidden="true"
        className={`absolute top-0 bottom-0 left-0 w-[3px] ${accentBarClass}`}
      />
      <Icon
        className={`mt-0.5 h-4 w-4 shrink-0 ${iconColorClass}`}
        aria-hidden="true"
      />
      <p className="min-w-0 flex-1 text-[12px] leading-[1.45] font-medium">
        {toast.message}
      </p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Cerrar notificación"
        title="Cerrar"
        className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-[background-color,color,transform] duration-140 ease-[var(--ease-out)] hover:bg-slate-200/75 hover:text-slate-800 active:scale-[0.9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-white/10 dark:hover:text-[#e5e5e5]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </motion.div>
  )
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-label="Notificaciones"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col-reverse items-end gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
        ))}
      </AnimatePresence>
    </div>
  )
}

export default ToastContainer
