import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Palette } from 'lucide-react'
import {
  EDITOR_THEMES,
  type EditorTheme,
  type EditorThemeId,
} from '../config/editorThemes'

export interface EditorThemeSelectorProps {
  activeTheme: EditorTheme
  onSelectTheme: (id: EditorThemeId) => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]

export function EditorThemeSelector({
  activeTheme,
  onSelectTheme,
}: EditorThemeSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)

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
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [isOpen])

  return (
    <div ref={containerRef} className="relative shrink-0">
      <motion.button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.14, ease: UI_EASE }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Tema del editor: ${activeTheme.name}`}
        title={`Tema del editor: ${activeTheme.name}`}
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200/85 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-xs transition-[background-color,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-sky-500/40 hover:bg-sky-50 hover:text-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:shadow-none dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
      >
        <Palette className="h-[15px] w-[15px] shrink-0 text-slate-500 dark:text-[#9a9a9a]" aria-hidden="true" />
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/20"
          style={{ backgroundColor: activeTheme.preview.accent }}
        />
        <span className="hidden max-w-[7.5rem] truncate md:inline">
          {activeTheme.name}
        </span>
        <ChevronDown
          className={[
            'h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ease-[var(--ease-out)] dark:text-[#7a7a7a]',
            isOpen ? 'rotate-180' : 'rotate-0',
          ].join(' ')}
          aria-hidden="true"
        />
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: UI_EASE }}
            style={{ transformOrigin: 'top right' }}
            className="absolute top-full right-0 z-50 mt-2 w-[15.5rem] overflow-hidden rounded-2xl border border-slate-200/90 bg-white/98 p-1.5 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.22),0_4px_12px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md dark:border-[#303030] dark:bg-[#1a1a1a]/98 dark:shadow-[0_22px_48px_-14px_rgba(0,0,0,0.88)]"
          >
            <div className="px-2.5 pt-1.5 pb-1.5 text-[10px] font-semibold tracking-[0.06em] text-slate-400 uppercase dark:text-[#707070]">
              Tema del editor
            </div>

            <ul
              role="listbox"
              aria-label="Seleccionar tema del editor"
              className="lyrics-scroll max-h-[19rem] space-y-0.5 overflow-y-auto pr-0.5"
            >
              {EDITOR_THEMES.map((preset) => {
                const selected = preset.id === activeTheme.id
                return (
                  <li key={preset.id} role="none">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelectTheme(preset.id)
                        setIsOpen(false)
                        triggerRef.current?.focus()
                      }}
                      className={[
                        'group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors duration-120 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
                        selected
                          ? 'bg-sky-500/10 text-slate-950 dark:bg-white/[0.08] dark:text-[#f0f0f0]'
                          : 'text-slate-700 hover:bg-slate-100/90 hover:text-slate-950 dark:text-[#c8c8c8] dark:hover:bg-white/[0.05] dark:hover:text-[#f0f0f0]',
                      ].join(' ')}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-5 w-7 shrink-0 items-center justify-center gap-0.5 rounded-md border border-black/12 shadow-inner dark:border-white/15"
                        style={{ backgroundColor: preset.preview.bg }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: preset.preview.keyword }}
                        />
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: preset.preview.accent }}
                        />
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: preset.preview.string }}
                        />
                      </span>

                      <span className="min-w-0 flex-1 truncate font-medium">
                        {preset.name}
                      </span>

                      <span className="shrink-0 text-[10px] text-slate-400 dark:text-[#6e6e6e]">
                        {preset.tone === 'light' ? 'Claro' : ''}
                      </span>

                      {selected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: preset.preview.accent }}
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

export default EditorThemeSelector
