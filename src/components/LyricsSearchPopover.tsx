import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, Loader2, Music2, Search, X } from 'lucide-react'
import { normalizeSearchQuery, searchLrclib, type LrclibTrack } from '../utils/lrclib'
import { formatTime } from '../utils/time'

export interface LyricsSearchPopoverProps {
  isOpen: boolean
  initialQuery: string
  onSelectTrack: (track: LrclibTrack) => void
  onClose: () => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]

interface LyricsSearchDialogProps {
  initialQuery: string
  onSelectTrack: (track: LrclibTrack) => void
  onClose: () => void
}

function LyricsSearchDialog({
  initialQuery,
  onSelectTrack,
  onClose,
}: LyricsSearchDialogProps) {
  const trimmedInitial = normalizeSearchQuery(initialQuery)
  const [query, setQuery] = useState(trimmedInitial)
  const [results, setResults] = useState<LrclibTrack[]>([])
  const [isLoading, setIsLoading] = useState(trimmedInitial.length > 0)
  const [hasSearched, setHasSearched] = useState(trimmedInitial.length > 0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  const cancelPendingSearch = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
  }, [])

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const trimmed = normalizeSearchQuery(rawQuery)
      if (trimmed !== rawQuery.trim()) {
        setQuery(trimmed)
      }
      cancelPendingSearch()

      if (!trimmed) {
        setResults([])
        setHasSearched(false)
        setErrorMessage(null)
        setIsLoading(false)
        return
      }

      const controller = new AbortController()
      abortControllerRef.current = controller
      setIsLoading(true)
      setErrorMessage(null)
      setHasSearched(true)

      try {
        const tracks = await searchLrclib(trimmed, {
          signal: controller.signal,
          limit: 5,
        })
        if (controller.signal.aborted) return
        setResults(tracks)
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof DOMException && error.name === 'AbortError') return
        setResults([])
        setErrorMessage('No se pudo conectar con LRCLIB. Intenta nuevamente.')
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    },
    [cancelPendingSearch],
  )

  useEffect(() => {
    const focusFrame = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })

    let controller: AbortController | null = null
    if (trimmedInitial) {
      controller = new AbortController()
      abortControllerRef.current = controller

      void searchLrclib(trimmedInitial, {
        signal: controller.signal,
        limit: 5,
      })
        .then((tracks) => {
          if (controller?.signal.aborted) return
          setResults(tracks)
        })
        .catch((error: unknown) => {
          if (controller?.signal.aborted) return
          if (error instanceof DOMException && error.name === 'AbortError') return
          setResults([])
          setErrorMessage('No se pudo conectar con LRCLIB. Intenta nuevamente.')
        })
        .finally(() => {
          if (!controller?.signal.aborted) {
            setIsLoading(false)
          }
        })
    }

    return () => {
      window.cancelAnimationFrame(focusFrame)
      controller?.abort()
      cancelPendingSearch()
    }
  }, [trimmedInitial, cancelPendingSearch])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [onClose])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void runSearch(query)
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lrclib-search-title"
      initial={{ opacity: 0, scale: 0.96, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: -4 }}
      transition={{ duration: 0.18, ease: UI_EASE }}
      onClick={(event) => event.stopPropagation()}
      className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/90 bg-white/98 shadow-[0_28px_70px_-24px_rgba(15,23,42,0.34)] dark:border-[#2f2f2f] dark:bg-[#1b1b1b]/98 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_28px_72px_-20px_rgba(0,0,0,0.9)]"
    >
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-[#2b2b2b]">
        <div className="flex items-center gap-2">
          <Search
            className="h-4 w-4 text-slate-500 dark:text-[#8c8c8c]"
            aria-hidden="true"
          />
          <h2
            id="lrclib-search-title"
            className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-[#e5e5e5]"
          >
            Buscar letra
          </h2>
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-[#252525] dark:text-[#8c8c8c]">
            LRCLIB
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar búsqueda de letras"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-100 hover:text-slate-900 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-b border-slate-200/80 px-3.5 py-3 dark:border-[#2b2b2b]"
      >
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder="Artista o título de la canción..."
          aria-label="Buscar por título o artista"
          className="min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 transition-[border-color,background-color] duration-150 focus:border-sky-500/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-[#303030] dark:bg-[#141414] dark:text-[#e5e5e5] dark:placeholder:text-[#6e6e6e] dark:focus:border-[#4b4b4b] dark:focus:bg-[#121212] dark:focus:ring-white/10"
        />
        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-[background-color,transform,opacity] duration-150 ease-[var(--ease-out)] hover:bg-slate-800 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:bg-[#e5e5e5] dark:text-[#121212] dark:hover:bg-white"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Buscar</span>
        </button>
      </form>

      <div className="max-h-[20rem] overflow-y-auto p-2 lyrics-scroll">
        {isLoading ? (
          <div className="space-y-1.5 p-1" aria-label="Buscando resultados">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="flex animate-pulse items-center justify-between gap-3 rounded-xl px-3 py-2.5"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="h-3.5 w-2/3 rounded bg-slate-200/80 dark:bg-[#2a2a2a]" />
                  <div className="h-2.5 w-1/2 rounded bg-slate-100 dark:bg-[#222222]" />
                </div>
                <div className="h-5 w-20 rounded-md bg-slate-100 dark:bg-[#242424]" />
              </div>
            ))}
          </div>
        ) : errorMessage ? (
          <div className="px-4 py-7 text-center text-xs text-amber-700 dark:text-amber-300/90">
            {errorMessage}
          </div>
        ) : results.length > 0 ? (
          <ul role="listbox" aria-label="Resultados de letras" className="space-y-1">
            {results.map((track) => {
              const hasSynced = Boolean(
                track.syncedLyrics && track.syncedLyrics.trim().length > 0,
              )

              return (
                <li key={track.id} role="option" aria-selected={false}>
                  <button
                    type="button"
                    disabled={!hasSynced}
                    onClick={() => {
                      if (hasSynced) {
                        onSelectTrack(track)
                      }
                    }}
                    title={
                      hasSynced
                        ? 'Aplicar letra sincronizada'
                        : 'Solo texto plano (sin marcas de tiempo .lrc)'
                    }
                    className={[
                      'group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-[background-color,transform,opacity] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60',
                      hasSynced
                        ? 'cursor-pointer hover:bg-slate-100 active:scale-[0.99] dark:hover:bg-[#262626]'
                        : 'cursor-not-allowed opacity-55',
                    ].join(' ')}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={[
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                          hasSynced
                            ? 'border-slate-200/80 bg-slate-50 text-slate-600 group-hover:border-slate-300 dark:border-[#303030] dark:bg-[#141414] dark:text-[#b0b0b0]'
                            : 'border-slate-200/60 bg-slate-50/70 text-slate-400 dark:border-[#282828] dark:bg-[#141414] dark:text-[#666666]',
                        ].join(' ')}
                      >
                        <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>

                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-slate-900 dark:text-[#e5e5e5]">
                          {track.trackName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-[#8c8c8c]">
                          {track.artistName}
                          {track.duration && track.duration > 0
                            ? ` · ${formatTime(track.duration)}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      className={[
                        'inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium',
                        hasSynced
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/12 dark:text-emerald-300'
                          : 'border-slate-200/80 bg-slate-100 text-slate-500 dark:border-[#2e2e2e] dark:bg-[#222222] dark:text-[#7a7a7a]',
                      ].join(' ')}
                    >
                      {hasSynced && (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{hasSynced ? 'Sincronizada' : 'Solo texto'}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : hasSearched ? (
          <div className="px-4 py-8 text-center">
            <p className="text-xs font-medium text-slate-700 dark:text-[#c7c7c7]">
              Sin resultados para «{query.trim()}»
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-[#7a7a7a]">
              Prueba incluyendo el artista o simplificando el título.
            </p>
          </div>
        ) : (
          <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-[#7a7a7a]">
            Escribe un título o artista para buscar letras sincronizadas.
          </div>
        )}
      </div>
    </motion.div>
  )
}

export function LyricsSearchPopover({
  isOpen,
  initialQuery,
  onSelectTrack,
  onClose,
}: LyricsSearchPopoverProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="lrclib-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: UI_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/35 px-4 pt-[12vh] backdrop-blur-[3px] sm:pt-[14vh] dark:bg-black/62"
        >
          <LyricsSearchDialog
            key={initialQuery}
            initialQuery={initialQuery}
            onSelectTrack={onSelectTrack}
            onClose={onClose}
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default LyricsSearchPopover
