import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Sparkles } from 'lucide-react'
import {
  RECORDING_EFFECTS,
  type RecordingEffectId,
} from '../config/recordingEffects'

export interface RecordingEffectSelectorProps {
  activeEffectId: RecordingEffectId
  onSelectEffect: (id: RecordingEffectId) => void
  onOpenChange?: (isOpen: boolean) => void
  onAfterSelect?: () => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]

export function RecordingEffectSelector({
  activeEffectId,
  onSelectEffect,
  onOpenChange,
  onAfterSelect,
}: RecordingEffectSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)

  const activeEffect =
    RECORDING_EFFECTS.find((effect) => effect.id === activeEffectId) ??
    RECORDING_EFFECTS[0]!

  const setOpen = (next: boolean) => {
    setIsOpen(next)
    onOpenChange?.(next)
  }

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        setIsOpen(false)
        onOpenChange?.(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setIsOpen(false)
        onOpenChange?.(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [isOpen, onOpenChange])

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Efecto del marco: ${activeEffect.name}`}
        title={`Efecto del marco: ${activeEffect.name}`}
        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-slate-100 px-2 text-[11px] font-medium text-slate-700 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-200/80 hover:text-slate-950 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:bg-[#121212] dark:text-[#d4d4d4] dark:hover:bg-[#2a2d2e] dark:hover:text-white dark:focus-visible:ring-sky-400/75"
      >
        <Sparkles
          className="h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400"
          aria-hidden="true"
        />
        <span className="ld-recording-effect-label max-w-[5.75rem] truncate">{activeEffect.name}</span>
        <ChevronDown
          className={[
            'h-3 w-3 shrink-0 text-slate-400 transition-transform duration-150 ease-[var(--ease-out)] dark:text-[#7a7a7a]',
            isOpen ? 'rotate-180' : 'rotate-0',
          ].join(' ')}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -5, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.15, ease: UI_EASE }}
            style={{ transformOrigin: 'top right' }}
            className="ld-recording-effect-menu lyrics-scroll absolute top-full right-0 z-50 mt-2 w-[14rem] min-w-[200px] max-w-[92vw] max-h-[70dvh] overflow-y-auto overscroll-contain rounded-xl border border-slate-200/90 bg-white/98 p-1 shadow-[0_18px_38px_-14px_rgba(15,23,42,0.24)] backdrop-blur-md dark:border-[#303030] dark:bg-[#1a1a1a]/98 dark:shadow-[0_22px_48px_-14px_rgba(0,0,0,0.88)]"
          >
            <div className="px-2 pt-1 pb-1 text-[10px] font-semibold tracking-[0.06em] text-slate-400 uppercase dark:text-[#707070]">
              Efecto del marco
            </div>
            <ul
              role="listbox"
              aria-label="Seleccionar efecto del marco de grabación"
              className="space-y-0.5"
            >
              {RECORDING_EFFECTS.map((effect) => {
                const selected = effect.id === activeEffectId
                return (
                  <li key={effect.id} role="none">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelectEffect(effect.id)
                        setOpen(false)
                        triggerRef.current?.blur()
                        onAfterSelect?.()
                      }}
                      className={[
                        'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors duration-120 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
                        selected
                          ? 'bg-sky-500/10 text-slate-950 dark:bg-white/[0.08] dark:text-[#f0f0f0]'
                          : 'text-slate-700 hover:bg-slate-100/90 hover:text-slate-950 dark:text-[#c8c8c8] dark:hover:bg-white/[0.05] dark:hover:text-[#f0f0f0]',
                      ].join(' ')}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {effect.name}
                        </span>
                      </span>
                      {selected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default RecordingEffectSelector
