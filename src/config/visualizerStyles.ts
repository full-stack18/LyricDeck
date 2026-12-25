export type VisualizerStyleId =
  | 'fluid'
  | 'bars'
  | 'mirror'
  | 'reflex'
  | 'neon-double'

export interface VisualizerStyle {
  id: VisualizerStyleId
  name: string
  description: string
}

export const VISUALIZER_STYLE_STORAGE_KEY = 'lyricdeck-visualizer-style'
export const DEFAULT_VISUALIZER_STYLE_ID: VisualizerStyleId = 'fluid'

export const VISUALIZER_STYLES: readonly VisualizerStyle[] = [
  {
    id: 'fluid',
    name: 'Fluida',
    description: 'Onda continua multicapa con reflejo suave',
  },
  {
    id: 'bars',
    name: 'Barras LED',
    description: 'Ecualizador segmentado pro con picos flotantes',
  },
  {
    id: 'mirror',
    name: 'Espejo',
    description: 'Espectro simétrico vertical con gradiente dominante',
  },
  {
    id: 'reflex',
    name: 'Reflex',
    description: 'Barras limpias con reflejo inferior difuminado',
  },
  {
    id: 'neon-double',
    name: 'Doble Neón',
    description: 'Doble onda luminosa con glow multicapa',
  },
] as const

const VISUALIZER_STYLE_MAP = new Map<VisualizerStyleId, VisualizerStyle>(
  VISUALIZER_STYLES.map((style) => [style.id, style]),
)

export function isVisualizerStyleId(
  value: unknown,
): value is VisualizerStyleId {
  return (
    typeof value === 'string' &&
    VISUALIZER_STYLE_MAP.has(value as VisualizerStyleId)
  )
}

export function getVisualizerStyle(
  id: string | null | undefined,
): VisualizerStyle {
  if (isVisualizerStyleId(id)) {
    const match = VISUALIZER_STYLE_MAP.get(id)
    if (match) return match
  }
  return VISUALIZER_STYLE_MAP.get(DEFAULT_VISUALIZER_STYLE_ID)!
}

export function loadVisualizerStyleId(): VisualizerStyleId {
  if (typeof window === 'undefined') return DEFAULT_VISUALIZER_STYLE_ID
  try {
    const saved = window.localStorage.getItem(VISUALIZER_STYLE_STORAGE_KEY)
    if (saved === 'dots') return 'reflex'
    return isVisualizerStyleId(saved) ? saved : DEFAULT_VISUALIZER_STYLE_ID
  } catch {
    return DEFAULT_VISUALIZER_STYLE_ID
  }
}

export function saveVisualizerStyleId(id: VisualizerStyleId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(VISUALIZER_STYLE_STORAGE_KEY, id)
  } catch {
    // Ignore storage access errors
  }
}
