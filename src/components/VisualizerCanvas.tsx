import { useRef, type RefObject } from 'react'
import { useAudioVisualizer } from '../hooks/useAudioVisualizer'

export interface VisualizerCanvasProps {
  audioRef: RefObject<HTMLAudioElement | null>
  isPlaying: boolean
  isDemo: boolean
  isDark?: boolean
  accentRgb?: string
  onEnergyChange?: (energy: number) => void
  className?: string
}

export function VisualizerCanvas({
  audioRef,
  isPlaying,
  isDemo,
  isDark = true,
  accentRgb,
  onEnergyChange,
  className = '',
}: VisualizerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useAudioVisualizer({
    canvasRef,
    audioRef,
    isPlaying,
    isDemo,
    isDark,
    accentRgb,
    onEnergyChange,
  })

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={['block h-12 w-full select-none', className]
        .filter(Boolean)
        .join(' ')}
    />
  )
}

export default VisualizerCanvas
