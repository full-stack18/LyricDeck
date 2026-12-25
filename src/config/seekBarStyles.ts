export type SeekBarStyleId =
  | 'classic'
  | 'thin'
  | 'gradient-glow'
  | 'segmented'
  | 'neon'

export interface SeekBarStyle {
  id: SeekBarStyleId
  name: string
  description: string
}

export const SEEKBAR_STYLE_STORAGE_KEY = 'lyricdeck-seekbar-style'
export const DEFAULT_SEEKBAR_STYLE_ID: SeekBarStyleId = 'classic'

export const SEEKBAR_STYLES: readonly SeekBarStyle[] = [
  {
    id: 'classic',
    name: 'Clásica',
    description: 'Barra degradada con tooltip de tiempo',
  },
  {
    id: 'thin',
    name: 'Línea fina',
    description: 'Minimalista con punto al pasar el cursor',
  },
  {
    id: 'gradient-glow',
    name: 'Gradiente Glow',
    description: 'Relleno dominante con resplandor suave',
  },
  {
    id: 'segmented',
    name: 'Segmentada',
    description: 'Píldoras finas que se iluminan progresivamente',
  },
  {
    id: 'neon',
    name: 'Neón',
    description: 'Riel fino luminoso con thumb brillante',
  },
] as const

const SEEKBAR_STYLE_MAP = new Map<SeekBarStyleId, SeekBarStyle>(
  SEEKBAR_STYLES.map((style) => [style.id, style]),
)

export function isSeekBarStyleId(value: unknown): value is SeekBarStyleId {
  return (
    typeof value === 'string' && SEEKBAR_STYLE_MAP.has(value as SeekBarStyleId)
  )
}

export function getSeekBarStyle(id: string | null | undefined): SeekBarStyle {
  if (isSeekBarStyleId(id)) {
    const match = SEEKBAR_STYLE_MAP.get(id)
    if (match) return match
  }
  return SEEKBAR_STYLE_MAP.get(DEFAULT_SEEKBAR_STYLE_ID)!
}

export function loadSeekBarStyleId(): SeekBarStyleId {
  if (typeof window === 'undefined') return DEFAULT_SEEKBAR_STYLE_ID
  try {
    const saved = window.localStorage.getItem(SEEKBAR_STYLE_STORAGE_KEY)
    return isSeekBarStyleId(saved) ? saved : DEFAULT_SEEKBAR_STYLE_ID
  } catch {
    return DEFAULT_SEEKBAR_STYLE_ID
  }
}

export function saveSeekBarStyleId(id: SeekBarStyleId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SEEKBAR_STYLE_STORAGE_KEY, id)
  } catch {
    // Ignore storage access errors
  }
}
