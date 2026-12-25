import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Check,
  Copy,
  Languages,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import type { LyricLine } from '../utils/lrcParser'
import {
  countValidTranslations,
  parseTranslationLines,
} from '../utils/translations'

export interface TranslationPopoverProps {
  isOpen: boolean
  songKey?: string
  songTitle: string
  lyricLines: readonly LyricLine[]
  translations: readonly string[]
  commentPrefix: string
  showTranslation: boolean
  onToggleShowTranslation: () => void
  onSaveTranslations: (nextTranslations: string[]) => void
  onClose: () => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]

function stopGlobalPropagation(event: ReactKeyboardEvent<HTMLElement>) {
  event.stopPropagation()
  event.nativeEvent.stopPropagation()
}

interface TranslationDialogProps {
  songTitle: string
  lyricLines: readonly LyricLine[]
  translations: readonly string[]
  commentPrefix: string
  showTranslation: boolean
  onToggleShowTranslation: () => void
  onSaveTranslations: (nextTranslations: string[]) => void
  onClose: () => void
}

function TranslationDialog({
  songTitle,
  lyricLines,
  translations,
  commentPrefix,
  showTranslation,
  onToggleShowTranslation,
  onSaveTranslations,
  onClose,
}: TranslationDialogProps) {
  const [rawText, setRawText] = useState(() => translations.join('\n'))
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      textareaRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [])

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

  const parsedPreview = useMemo(
    () => parseTranslationLines(rawText, lyricLines),
    [rawText, lyricLines],
  )
  const validCount = useMemo(
    () => countValidTranslations(parsedPreview),
    [parsedPreview],
  )

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    try {
      const content = await file.text()
      const parsed = parseTranslationLines(content, lyricLines)
      setRawText(parsed.join('\n'))
      setStatus(`Cargado ${file.name} (${countValidTranslations(parsed)} líneas)`)
    } catch {
      setStatus('No se pudo leer el archivo de traducción.')
    }
  }

  const handleCopyOriginal = async () => {
    const text = lyricLines.map((line) => line.text).join('\n')
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setStatus('Letra original copiada para traducir rápido.')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setStatus('No se pudo acceder al portapapeles.')
    }
  }

  const handleApply = () => {
    onSaveTranslations(parsedPreview)
    if (validCount > 0 && !showTranslation) {
      onToggleShowTranslation()
    }
    onClose()
  }

  const handleClear = () => {
    setRawText('')
    onSaveTranslations([])
    setStatus('Traducción eliminada para esta canción.')
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="translation-dialog-title"
      initial={{ opacity: 0, scale: 0.96, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: -4 }}
      transition={{ duration: 0.18, ease: UI_EASE }}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={stopGlobalPropagation}
      className="ld-translation-dialog flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/98 shadow-[0_28px_70px_-24px_rgba(15,23,42,0.34)] dark:border-[#2f2f2f] dark:bg-[#1b1b1b]/98 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_28px_72px_-20px_rgba(0,0,0,0.9)]"
    >
      <div className="ld-translation-header flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 dark:border-[#2b2b2b]">
        <div className="flex min-w-0 items-center gap-2">
          <Languages
            className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2
              id="translation-dialog-title"
              className="truncate text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-[#e5e5e5]"
            >
              Traducción en paralelo ({commentPrefix})
            </h2>
            <p className="truncate text-[11px] text-slate-500 dark:text-[#8c8c8c]">
              {songTitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar panel de traducción"
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-100 hover:text-slate-900 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="ld-translation-body flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-[#d4d4d4]">
            <input
              type="checkbox"
              checked={showTranslation}
              onChange={onToggleShowTranslation}
              className="h-3.5 w-3.5 accent-sky-600 dark:accent-sky-400"
            />
            <span>Mostrar como comentarios {commentPrefix}</span>
          </label>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                void handleCopyOriginal()
              }}
              disabled={lyricLines.length === 0}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition-[background-color,color,transform] duration-150 hover:bg-slate-100 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#303030] dark:bg-[#141414] dark:text-[#d4d4d4] dark:hover:bg-[#262626]"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              <span>Copiar original</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.lrc,text/plain"
              onChange={(event) => {
                void handleFileChange(event)
              }}
              className="sr-only"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition-[background-color,color,transform] duration-150 hover:bg-slate-100 active:scale-[0.96] dark:border-[#303030] dark:bg-[#141414] dark:text-[#d4d4d4] dark:hover:bg-[#262626]"
            >
              <Upload className="h-3 w-3" aria-hidden="true" />
              <span>Cargar .txt/.lrc</span>
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-1.5">
          <textarea
            ref={textareaRef}
            value={rawText}
            onChange={(event) => setRawText(event.currentTarget.value)}
            onKeyDown={stopGlobalPropagation}
            rows={8}
            placeholder={`Pega una traducción por línea (o contenido .lrc):\n${commentPrefix} Primer verso traducido\n${commentPrefix} Segundo verso traducido`}
            className="ld-translation-textarea lyrics-scroll mono-code min-h-[10rem] w-full flex-1 resize-y rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 transition-[border-color,box-shadow] duration-150 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-[#2b2b2b] dark:bg-[#141414] dark:text-[#d4d4d4] dark:placeholder:text-[#6e6e6e] dark:focus:border-sky-400/60 dark:focus:ring-sky-400/25"
          />

          <div className="flex shrink-0 items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#8c8c8c]">
            <span className="tabular-nums">
              {validCount} / {lyricLines.length} versos traducidos
            </span>
            {status && (
              <span className="truncate font-medium text-sky-700 dark:text-sky-300">
                {status}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="ld-translation-footer flex shrink-0 items-center justify-between gap-2 px-4 pt-2 pb-4">
        <button
          type="button"
          onClick={handleClear}
          disabled={rawText.length === 0 && countValidTranslations(translations) === 0}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-[background-color,color,transform] duration-150 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2f2f2f] dark:bg-[#181818] dark:text-[#9a9a9a] dark:hover:bg-rose-500/12 dark:hover:text-rose-300"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Limpiar</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-[background-color,transform] duration-150 hover:bg-slate-50 active:scale-[0.96] dark:border-[#303030] dark:bg-[#181818] dark:text-[#d4d4d4] dark:hover:bg-[#242424]"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-slate-800 active:scale-[0.96] dark:bg-[#e5e5e5] dark:text-[#121212] dark:hover:bg-white"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Guardar</span>
          </button>
        </div>
      </div>
    </motion.div>
  )
}

export function TranslationPopover(props: TranslationPopoverProps) {
  return (
    <AnimatePresence>
      {props.isOpen && (
        <motion.div
          key="translation-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: UI_EASE }}
          onClick={props.onClose}
          className="ld-translation-backdrop fixed inset-0 z-50 flex items-start justify-center bg-slate-950/35 px-4 pt-[12vh] backdrop-blur-[3px] sm:pt-[14vh] dark:bg-black/62"
        >
          <TranslationDialog
            key={props.songKey ?? props.songTitle}
            songTitle={props.songTitle}
            lyricLines={props.lyricLines}
            translations={props.translations}
            commentPrefix={props.commentPrefix}
            showTranslation={props.showTranslation}
            onToggleShowTranslation={props.onToggleShowTranslation}
            onSaveTranslations={props.onSaveTranslations}
            onClose={props.onClose}
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default TranslationPopover
