import { useRef, type ChangeEvent, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  AudioLines,
  Clapperboard,
  Code2,
  FileText,
  Music,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Terminal,
  Timer,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  SEEKBAR_STYLES,
  type SeekBarStyleId,
} from '../config/seekBarStyles'
import {
  VISUALIZER_STYLES,
  type VisualizerStyleId,
} from '../config/visualizerStyles'
import type { LyricsStageMode } from './LyricsStage'
import { SeekBar } from './SeekBar'
import { StylePickerPopover } from './StylePickerPopover'
import { getProgressPercent } from '../utils/time'

export interface ControlBarProps {
  isPlaying: boolean
  currentTime: number
  duration: number
  bufferedPercent?: number
  volume: number
  isMuted: boolean
  mode: LyricsStageMode
  isSyncEditorOpen: boolean
  visualizerStyleId: VisualizerStyleId
  seekBarStyleId: SeekBarStyleId
  embedded?: boolean
  onTogglePlay: () => void
  onSeek: (time: number) => void
  onVolumeChange: (volume: number) => void
  onToggleMute: () => void
  onAudioFileSelect: (file: File) => void
  onLrcFileSelect: (file: File) => void
  onOpenLyricsSearch: () => void
  onModeChange: (mode: LyricsStageMode) => void
  onToggleSyncEditor: () => void
  onSelectVisualizerStyle: (id: VisualizerStyleId) => void
  onSelectSeekBarStyle: (id: SeekBarStyleId) => void
  onEnterRecordingMode: () => void
}

const UI_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]

export function ControlBar({
  isPlaying,
  currentTime,
  duration,
  bufferedPercent = 0,
  volume,
  isMuted,
  mode,
  isSyncEditorOpen,
  visualizerStyleId,
  seekBarStyleId,
  embedded = false,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onAudioFileSelect,
  onLrcFileSelect,
  onOpenLyricsSearch,
  onModeChange,
  onToggleSyncEditor,
  onSelectVisualizerStyle,
  onSelectSeekBarStyle,
  onEnterRecordingMode,
}: ControlBarProps) {
  const audioInputRef = useRef<HTMLInputElement | null>(null)
  const lrcInputRef = useRef<HTMLInputElement | null>(null)

  const effectiveVolume = isMuted ? 0 : volume
  const volumePercent = getProgressPercent(effectiveVolume, 1)

  const handleAudioChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) {
      onAudioFileSelect(file)
    }
  }

  const handleLrcChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) {
      onLrcFileSelect(file)
    }
  }

  const VolumeIcon =
    effectiveVolume <= 0 ? VolumeX : effectiveVolume < 0.5 ? Volume1 : Volume2

  return (
    <section
      aria-label="Controles de reproducción"
      className={
        embedded
          ? 'w-full'
          : 'studio-surface w-full rounded-[20px] px-3.5 py-3.5 sm:px-5 sm:py-4'
      }
    >
      <input
        ref={audioInputRef}
        type="file"
        accept=".mp3,.wav,.ogg,.m4a,audio/*"
        onChange={handleAudioChange}
        className="sr-only"
        tabIndex={-1}
        aria-label="Seleccionar archivo de audio"
      />
      <input
        ref={lrcInputRef}
        type="file"
        accept=".lrc,text/plain"
        onChange={handleLrcChange}
        className="sr-only"
        tabIndex={-1}
        aria-label="Seleccionar archivo de letra LRC"
      />

      <SeekBar
        currentTime={currentTime}
        duration={duration}
        bufferedPercent={bufferedPercent}
        styleId={seekBarStyleId}
        onSeek={onSeek}
      />

      <div className="ld-ctrl-row mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <div className="ld-ctrl-vol flex min-w-0 items-center justify-self-start rounded-xl border border-slate-200/80 bg-slate-50/90 px-1 py-0.5 dark:border-[#2b2b2b] dark:bg-[#141414]">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={effectiveVolume <= 0 ? 'Activar sonido' : 'Silenciar'}
            title={effectiveVolume <= 0 ? 'Activar sonido' : 'Silenciar'}
            className="ld-ctrl-vol-btn inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-200/70 hover:text-slate-900 active:scale-[0.92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:text-[#8c8c8c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
          >
            <VolumeIcon className="h-4 w-4" aria-hidden="true" />
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={effectiveVolume}
            onChange={(event) => onVolumeChange(Number(event.currentTarget.value))}
            aria-label="Volumen"
            aria-valuetext={`${Math.round(effectiveVolume * 100)}%`}
            className="ld-ctrl-vol-slider range-slider range-slider-compact w-12 shrink sm:w-16"
            style={{ '--progress': `${volumePercent}%` } as CSSProperties}
          />
        </div>

        <div className="flex shrink-0 items-center justify-center p-0.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={
              isPlaying ? 'Pausar reproducción' : 'Iniciar reproducción'
            }
            title={isPlaying ? 'Pausar (Espacio)' : 'Reproducir (Espacio)'}
            className="ld-ctrl-play inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-900 text-white shadow-sm transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-slate-800 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#e5e5e5] dark:text-[#121212] dark:hover:bg-white dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-[#181818]"
          >
            <AnimatePresence mode="wait" initial={false}>
              {isPlaying ? (
                <motion.span
                  key="pause"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.14, ease: UI_EASE }}
                  className="inline-flex items-center justify-center"
                >
                  <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                </motion.span>
              ) : (
                <motion.span
                  key="play"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.14, ease: UI_EASE }}
                  className="inline-flex items-center justify-center"
                >
                  <Play
                    className="h-5 w-5 translate-x-[1.5px] fill-current"
                    aria-hidden="true"
                  />
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>

        <div className="flex items-center justify-self-end">
          <button
            type="button"
            onClick={onEnterRecordingMode}
            aria-label="Activar modo grabación"
            title="Modo grabación (R)"
            className="ld-ctrl-rec inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-600/25 bg-sky-500/10 px-2 text-xs font-medium text-sky-800 transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-sky-600/45 hover:bg-sky-500/18 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 sm:px-2.5 dark:border-[#333333] dark:bg-[#1e1e1e] dark:text-[#e5e5e5] dark:hover:border-[#444444] dark:hover:bg-[#2a2d2e] dark:hover:text-white dark:focus-visible:ring-sky-400/75"
          >
            <Clapperboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden min-[380px]:inline">Grabar</span>
          </button>
        </div>
      </div>

      <div className="ld-ctrl-secondary mt-3 space-y-1.5 border-t border-slate-200/75 pt-3 dark:border-[#2b2b2b]">
        <div className="ld-ctrl-actions grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            title="Cargar audio (.mp3, .wav, .ogg, .m4a)"
            className="ld-ctrl-action-btn inline-flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-sky-500/40 hover:bg-sky-50/75 hover:text-sky-800 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
          >
            <Music
              className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400/90"
              aria-hidden="true"
            />
            <span className="truncate">Audio</span>
          </button>

          <button
            type="button"
            onClick={() => lrcInputRef.current?.click()}
            title="Cargar letra sincronizada (.lrc)"
            className="ld-ctrl-action-btn inline-flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-cyan-500/40 hover:bg-cyan-50/75 hover:text-cyan-800 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
          >
            <FileText
              className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400/90"
              aria-hidden="true"
            />
            <span className="truncate">Letra</span>
          </button>

          <button
            type="button"
            onClick={onOpenLyricsSearch}
            title="Buscar letra sincronizada en línea (LRCLIB)"
            className="ld-ctrl-action-btn inline-flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-sky-500/40 hover:bg-sky-50/75 hover:text-sky-800 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5] dark:focus-visible:ring-sky-400/75"
          >
            <Search
              className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-[#9a9a9a]"
              aria-hidden="true"
            />
            <span className="truncate">Buscar letra</span>
          </button>

          <button
            type="button"
            onClick={onToggleSyncEditor}
            aria-pressed={isSyncEditorOpen}
            title="Abrir o cerrar editor de sincronización .lrc"
            className={[
              'ld-ctrl-action-btn inline-flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/55 dark:focus-visible:ring-sky-400/75',
              isSyncEditorOpen
                ? 'border-sky-500/50 bg-sky-500/12 text-sky-800 dark:border-sky-400/50 dark:bg-sky-500/15 dark:text-[#e5e5e5]'
                : 'border-slate-200/90 bg-slate-50 text-slate-700 hover:border-sky-500/40 hover:bg-sky-50/75 hover:text-sky-800 dark:border-[#2b2b2b] dark:bg-[#1e1e1e] dark:text-[#d4d4d4] dark:hover:border-[#3c3c3c] dark:hover:bg-[#2a2d2e] dark:hover:text-[#e5e5e5]',
            ].join(' ')}
          >
            <Timer
              className={
                isSyncEditorOpen
                  ? 'h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-300'
                  : 'h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400/90'
              }
              aria-hidden="true"
            />
            <span className="truncate">Sincronizar</span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Modo de visualización de letras"
          className="ld-ctrl-modes relative grid w-full grid-cols-2 rounded-xl border border-slate-200/90 bg-slate-100 p-0.5 dark:border-[#2b2b2b] dark:bg-[#141414]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ide'}
            onClick={() => onModeChange('ide')}
            className={[
              'ld-ctrl-mode-btn relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
              mode === 'ide'
                ? 'text-sky-800 dark:text-[#e5e5e5]'
                : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
            ].join(' ')}
          >
            {mode === 'ide' && (
              <motion.span
                layoutId="stage-mode-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="pointer-events-none absolute inset-0 -z-10 rounded-[9px] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.12),inset_0_0_0_1px_rgba(14,165,233,0.22)] dark:bg-[#2a2d2e] dark:shadow-[inset_0_0_0_1px_#3c3c3c]"
              />
            )}
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>IDE</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'terminal'}
            onClick={() => onModeChange('terminal')}
            className={[
              'ld-ctrl-mode-btn relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 dark:focus-visible:ring-sky-400/75',
              mode === 'terminal'
                ? 'text-sky-800 dark:text-[#e5e5e5]'
                : 'text-slate-500 hover:text-slate-800 dark:text-[#8c8c8c] dark:hover:text-[#d4d4d4]',
            ].join(' ')}
          >
            {mode === 'terminal' && (
              <motion.span
                layoutId="stage-mode-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="pointer-events-none absolute inset-0 -z-10 rounded-[9px] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.12),inset_0_0_0_1px_rgba(14,165,233,0.22)] dark:bg-[#2a2d2e] dark:shadow-[inset_0_0_0_1px_#3c3c3c]"
              />
            )}
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Terminal</span>
          </button>
        </div>

        <div className="ld-ctrl-styles grid grid-cols-2 gap-1.5">
          <StylePickerPopover
            title="Estilo de onda"
            ariaLabel="Estilo de onda"
            options={VISUALIZER_STYLES}
            selectedId={visualizerStyleId}
            icon={<AudioLines className="h-3 w-3" />}
            onSelect={onSelectVisualizerStyle}
            align="left"
          />
          <StylePickerPopover
            title="Estilo de barra"
            ariaLabel="Estilo de barra"
            options={SEEKBAR_STYLES}
            selectedId={seekBarStyleId}
            icon={<SlidersHorizontal className="h-3 w-3" />}
            onSelect={onSelectSeekBarStyle}
            align="right"
          />
        </div>
      </div>
    </section>
  )
}

export default ControlBar
