import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react'
import { ImagePlus, X } from 'lucide-react'
import { isExternalHttpUrl } from '../utils/dominantColor'

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const ACCEPTED_EXTENSION_REGEX = /\.(jpe?g|png|webp)$/i

function isSupportedImageFile(file: File): boolean {
  if (ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return true
  }
  return ACCEPTED_EXTENSION_REGEX.test(file.name)
}

export interface CoverArtProps {
  coverUrl: string | null
  title: string
  isPlaying: boolean
  interactive?: boolean
  flush?: boolean
  onSelectCover?: (file: File) => void
  onClearCover?: () => void
  onInvalidFile?: () => void
  className?: string
  logoSize?: 'default' | 'compact'
}

export function CoverArt({
  coverUrl,
  title,
  isPlaying,
  interactive = true,
  flush = false,
  onSelectCover,
  onClearCover,
  onInvalidFile,
  className = '',
  logoSize = 'default',
}: CoverArtProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  const effectiveCoverUrl = coverUrl && coverUrl !== failedUrl ? coverUrl : null
  const useAnonymousCors = effectiveCoverUrl
    ? isExternalHttpUrl(effectiveCoverUrl)
    : false

  const handleFile = (file: File | undefined) => {
    if (!file || !onSelectCover) return
    if (!isSupportedImageFile(file)) {
      onInvalidFile?.()
      return
    }
    onSelectCover(file)
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    handleFile(file)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!interactive || !onSelectCover) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    if (!isDragOver) {
      setIsDragOver(true)
    }
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!interactive) return
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return
    }
    setIsDragOver(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!interactive || !onSelectCover) return
    event.preventDefault()
    setIsDragOver(false)
    handleFile(event.dataTransfer.files?.[0])
  }

  const badgeClasses =
    logoSize === 'compact'
      ? 'h-14 w-14 rounded-2xl p-2'
      : 'h-24 w-24 rounded-[26px] p-3.5 sm:h-28 sm:w-28 sm:p-4'

  const imgClasses =
    logoSize === 'compact' ? 'h-10 w-10' : 'h-full w-full'

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={[
        'group/cover relative overflow-hidden bg-[#181818] transition-[box-shadow] duration-200 ease-[var(--ease-out)]',
        flush
          ? ''
          : 'rounded-[18px] shadow-[0_14px_34px_-18px_rgba(15,23,42,0.34)] dark:shadow-[0_20px_48px_-20px_rgba(0,0,0,0.82)]',
        interactive && isDragOver
          ? flush
            ? 'ring-2 ring-inset ring-sky-500 dark:ring-sky-400'
            : 'ring-2 ring-sky-500 ring-offset-2 ring-offset-white dark:ring-sky-400 dark:ring-offset-[#181818]'
          : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {interactive && (
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleChange}
          className="sr-only"
          tabIndex={-1}
          aria-label="Seleccionar imagen de portada"
        />
      )}

      {effectiveCoverUrl ? (
        <>
          <img
            src={effectiveCoverUrl}
            crossOrigin={useAnonymousCors ? 'anonymous' : undefined}
            alt={`Portada de ${title}`}
            onError={() => setFailedUrl(effectiveCoverUrl)}
            className="h-full w-full object-cover select-none transition-transform duration-500 ease-[var(--ease-out)] group-hover/cover:scale-[1.02]"
            draggable={false}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-white/5"
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#0c1a2e] via-[#0e2a47] to-[#083344] dark:from-[#07111f] dark:via-[#0c213a] dark:to-[#072a38]"
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-85"
            style={{
              backgroundImage:
                'radial-gradient(circle at 22% 18%, rgba(56, 189, 248, 0.32), transparent 52%), radial-gradient(circle at 82% 84%, rgba(6, 182, 212, 0.28), transparent 55%)',
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.09]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(224,242,254,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(224,242,254,0.6) 1px, transparent 1px)',
              backgroundSize: '26px 26px',
            }}
          />
          <div
            className={[
              'ld-cover-ring pointer-events-none absolute rounded-full border border-sky-300/18 transition-transform duration-700 ease-[var(--ease-out)]',
              logoSize === 'compact' ? 'h-24 w-24' : 'h-44 w-44 sm:h-52 sm:w-52',
              isPlaying ? 'scale-105 border-sky-300/28' : 'scale-100',
            ].join(' ')}
          />
          <div
            className={[
              'ld-cover-badge relative z-10 flex items-center justify-center bg-white/95 shadow-[0_18px_40px_-14px_rgba(14,165,233,0.55),inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-white/80 transition-transform duration-300 ease-[var(--ease-out)]',
              badgeClasses,
              isPlaying ? 'scale-[1.03]' : 'scale-100',
            ].join(' ')}
          >
            <img
              src="/logo-lyricdeck.png"
              alt={`Portada predeterminada de ${title}`}
              className={`${imgClasses} object-contain select-none`}
              draggable={false}
            />
          </div>
        </div>
      )}

      {interactive && isDragOver && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 bg-black/70 text-[#e5e5e5] backdrop-blur-[2px]">
          <ImagePlus className="h-6 w-6" aria-hidden="true" />
          <span className="text-xs font-medium">Suelta la portada aquí</span>
        </div>
      )}

      {interactive && onSelectCover && (
        <div className="ld-cover-actions absolute right-2.5 bottom-2.5 z-10 flex items-center gap-1.5 opacity-95 transition-opacity duration-150 sm:opacity-0 sm:group-hover/cover:opacity-100 sm:focus-within:opacity-100">
          {effectiveCoverUrl && onClearCover && (
            <button
              type="button"
              onClick={onClearCover}
              aria-label="Restablecer portada predeterminada"
              title="Quitar portada"
              className="ld-cover-clear-btn inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-black/68 text-[#e5e5e5] shadow-lg backdrop-blur-md transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-black/88 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            aria-label={effectiveCoverUrl ? 'Cambiar imagen de portada' : 'Cargar imagen de portada'}
            title="Cargar portada (.jpg, .png, .webp)"
            className="ld-cover-action-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-black/68 px-2.5 py-1.5 text-[11px] font-medium text-[#e5e5e5] shadow-lg backdrop-blur-md transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-black/88 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <ImagePlus className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            <span className="ld-cover-action-label">Portada</span>
          </button>
        </div>
      )}
    </div>
  )
}

export default CoverArt
