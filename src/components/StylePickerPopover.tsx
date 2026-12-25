import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export interface StylePickerOption<T extends string> {
  id: T
  name: string
  description: string
}

export interface StylePickerPopoverProps<T extends string> {
  title: string
  ariaLabel: string
  options: readonly StylePickerOption<T>[]
  selectedId: T
  icon: ReactNode
  onSelect: (id: T) => void
  onOpenChange?: (isOpen: boolean) => void
  compact?: boolean
  hideCompactLabel?: boolean
  align?: 'left' | 'right'
  className?: string
}

interface PopoverPosition {
  left: number
  top?: number
  bottom?: number
  maxHeight: number
}

export function StylePickerPopover<T extends string>({
  title,
  ariaLabel,
  options,
  selectedId,
  icon,
  onSelect,
  onOpenChange,
  compact = false,
  hideCompactLabel = false,
  align = 'right',
  className = '',
}: StylePickerPopoverProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [popoverPos, setPopoverPos] = useState<PopoverPosition | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)

  const selectedOption =
    options.find((option) => option.id === selectedId) ?? options[0]!

  const closePopover = useCallback(() => {
    setIsOpen(false)
    setPopoverPos(null)
    onOpenChange?.(false)
  }, [onOpenChange])

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight

    if (rect.right < 0 || rect.left > vw || rect.bottom < 0 || rect.top > vh) {
      closePopover()
      return
    }

    const edgeGap = 8
    const triggerGap = 6
    const menuWidth = popoverRef.current?.offsetWidth || 208
    const menuHeight = popoverRef.current?.offsetHeight || 240

    const rawLeft = align === 'right' ? rect.right - menuWidth : rect.left
    const maxLeft = Math.max(edgeGap, vw - menuWidth - edgeGap)
    const left = Math.min(Math.max(edgeGap, rawLeft), maxLeft)

    const spaceBelow = Math.max(0, vh - rect.bottom - triggerGap - edgeGap)
    const spaceAbove = Math.max(0, rect.top - triggerGap - edgeGap)
    const capHeight = Math.max(132, Math.round(vh * 0.6))

    if (compact) {
      if (spaceBelow >= Math.min(menuHeight, 150) || spaceBelow >= spaceAbove) {
        setPopoverPos({
          left,
          top: Math.max(edgeGap, rect.bottom + triggerGap),
          maxHeight: Math.max(100, Math.min(capHeight, spaceBelow)),
        })
      } else {
        setPopoverPos({
          left,
          bottom: Math.max(edgeGap, vh - rect.top + triggerGap),
          maxHeight: Math.max(100, Math.min(capHeight, spaceAbove)),
        })
      }
      return
    }

    if (spaceAbove >= Math.min(menuHeight, 160) || spaceAbove > spaceBelow) {
      setPopoverPos({
        left,
        bottom: Math.max(edgeGap, vh - rect.top + triggerGap),
        maxHeight: Math.max(100, Math.min(capHeight, spaceAbove)),
      })
    } else {
      setPopoverPos({
        left,
        top: Math.max(edgeGap, rect.bottom + triggerGap),
        maxHeight: Math.max(100, Math.min(capHeight, spaceBelow)),
      })
    }
  }, [align, closePopover, compact])

  useLayoutEffect(() => {
    if (!isOpen) return
    updatePopoverPosition()
  }, [isOpen, updatePopoverPosition])

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (triggerRef.current?.contains(target)) return
      if (popoverRef.current?.contains(target)) return
      closePopover()
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closePopover()
        triggerRef.current?.focus()
      }
    }

    const handleViewportChange = () => {
      updatePopoverPosition()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleViewportChange, true)
    }
  }, [closePopover, isOpen, updatePopoverPosition])

  const openUpward = popoverPos?.top === undefined

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (isOpen) {
            closePopover()
          } else {
            setIsOpen(true)
            onOpenChange?.(true)
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${ariaLabel}: ${selectedOption.name}`}
        title={`${ariaLabel}: ${selectedOption.name}`}
        className={[
          compact
            ? 'inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-slate-100 px-2 text-[11px] font-medium text-slate-700 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-200/80 hover:text-slate-950 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:bg-[#121212] dark:text-[#d4d4d4] dark:hover:bg-[#2a2d2e] dark:hover:text-white dark:focus-visible:ring-sky-400/75'
            : 'ld-ctrl-style-btn inline-flex h-7 w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/90 px-2 text-[11px] font-medium text-slate-600 transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-sky-500/35 hover:bg-sky-50/70 hover:text-sky-800 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-[#292929] dark:bg-[#171717] dark:text-[#b4b4b4] dark:hover:border-[#3c3c3c] dark:hover:bg-[#242628] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true">
            {icon}
          </span>
          <span
            className={
              compact
                ? hideCompactLabel
                  ? 'sr-only'
                  : 'hidden max-w-[4.75rem] truncate sm:inline'
                : 'truncate'
            }
          >
            {selectedOption.name}
          </span>
        </span>
        <ChevronDown
          className={[
            'h-3 w-3 shrink-0 text-slate-400 transition-transform duration-150 ease-[var(--ease-out)] dark:text-[#7a7a7a]',
            isOpen ? 'rotate-180' : 'rotate-0',
          ].join(' ')}
          aria-hidden="true"
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              left: popoverPos?.left ?? 0,
              top: popoverPos?.top,
              bottom: popoverPos?.bottom,
              maxHeight: popoverPos?.maxHeight ?? '60dvh',
              visibility: popoverPos ? 'visible' : 'hidden',
              transformOrigin: openUpward
                ? align === 'right'
                  ? 'bottom right'
                  : 'bottom left'
                : align === 'right'
                  ? 'top right'
                  : 'top left',
            }}
            className="lyrics-scroll fixed z-[90] w-[13.75rem] min-w-[196px] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-slate-200/90 bg-white/98 p-1 shadow-[0_18px_38px_-14px_rgba(15,23,42,0.24)] backdrop-blur-md dark:border-[#303030] dark:bg-[#1a1a1a]/98 dark:shadow-[0_22px_48px_-14px_rgba(0,0,0,0.88)]"
          >
            <div className="px-2 pt-1 pb-1 text-[10px] font-semibold tracking-[0.06em] text-slate-400 uppercase dark:text-[#707070]">
              {title}
            </div>
            <ul role="listbox" aria-label={ariaLabel} className="space-y-0.5">
              {options.map((option) => {
                const selected = option.id === selectedId
                return (
                  <li key={option.id} role="none">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelect(option.id)
                        closePopover()
                        if (!compact) {
                          triggerRef.current?.focus()
                        } else {
                          triggerRef.current?.blur()
                        }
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
                          {option.name}
                        </span>
                        <span className="block truncate text-[10px] text-slate-400 dark:text-[#7c7c7c]">
                          {option.description}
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
          </div>,
          document.body,
        )}
    </>
  )
}

export default StylePickerPopover
