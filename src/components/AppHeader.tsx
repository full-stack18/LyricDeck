import { AnimatePresence, motion } from 'motion/react'
import { Moon, Sun } from 'lucide-react'
import type { EditorTheme, EditorThemeId } from '../config/editorThemes'
import type { ThemeMode } from '../hooks/useTheme'
import { EditorThemeSelector } from './EditorThemeSelector'

export interface AppHeaderProps {
  theme: ThemeMode
  editorTheme: EditorTheme
  onToggleTheme: () => void
  onSelectEditorTheme: (id: EditorThemeId) => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]

export function AppHeader({
  theme,
  editorTheme,
  onToggleTheme,
  onSelectEditorTheme,
}: AppHeaderProps) {
  const isDark = theme === 'dark'

  return (
    <header className="ld-app-header studio-surface sticky top-3 z-30 w-full rounded-2xl px-3.5 py-2.5 sm:px-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <motion.div
            whileHover={{ scale: 1.04 }}
            transition={{ duration: 0.18, ease: UI_EASE }}
            className="ld-app-header-logo flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white/90 p-1 shadow-[0_2px_10px_-4px_rgba(14,165,233,0.28)] dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:shadow-none"
          >
            <img
              src="/logo-lyricdeck.png"
              alt="Logo de LyricDeck"
              className="h-8 w-8 object-contain select-none"
              draggable={false}
            />
          </motion.div>

          <span className="ld-app-header-brand mono-code text-[15px] leading-none font-semibold tracking-[-0.025em] text-slate-900 sm:text-[16px] dark:text-[#e5e5e5]">
            LyricDeck
          </span>
        </div>

        <div className="ld-app-header-actions flex shrink-0 items-center gap-2 sm:gap-3">
          <EditorThemeSelector
            activeTheme={editorTheme}
            onSelectTheme={onSelectEditorTheme}
          />

          <motion.button
            type="button"
            onClick={onToggleTheme}
            whileTap={{ scale: 0.92 }}
            whileHover={{ scale: 1.04 }}
            transition={{ duration: 0.14, ease: UI_EASE }}
            aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={isDark ? 'Modo claro' : 'Modo oscuro'}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200/85 bg-white text-slate-600 shadow-xs transition-[background-color,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-sky-500/40 hover:bg-sky-50 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:shadow-none dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
          >
            <AnimatePresence mode="wait" initial={false}>
              {isDark ? (
                <motion.span
                  key="sun"
                  initial={{ opacity: 0, rotate: -35, scale: 0.78, filter: 'blur(2px)' }}
                  animate={{ opacity: 1, rotate: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, rotate: 35, scale: 0.78, filter: 'blur(2px)' }}
                  transition={{ duration: 0.18, ease: UI_EASE }}
                  className="inline-flex items-center justify-center"
                >
                  <Sun className="h-[17px] w-[17px]" aria-hidden="true" />
                </motion.span>
              ) : (
                <motion.span
                  key="moon"
                  initial={{ opacity: 0, rotate: 35, scale: 0.78, filter: 'blur(2px)' }}
                  animate={{ opacity: 1, rotate: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, rotate: -35, scale: 0.78, filter: 'blur(2px)' }}
                  transition={{ duration: 0.18, ease: UI_EASE }}
                  className="inline-flex items-center justify-center"
                >
                  <Moon className="h-[17px] w-[17px]" aria-hidden="true" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      </div>
    </header>
  )
}

export default AppHeader
