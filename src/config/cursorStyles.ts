export type CursorStyleId = 'block' | 'line' | 'underline' | 'neon'

export interface CursorStyle {
  id: CursorStyleId
  name: string
  glyph: string
  description: string
  className: string
}

export const CURSOR_STYLE_STORAGE_KEY = 'lyricdeck-cursor-style'
export const DEFAULT_CURSOR_STYLE_ID: CursorStyleId = 'block'

export const CURSOR_STYLES: readonly CursorStyle[] = [
  {
    id: 'block',
    name: 'Bloque',
    glyph: '█',
    description: 'Bloque clásico de terminal',
    className: 'terminal-cursor terminal-cursor--block',
  },
  {
    id: 'line',
    name: 'Línea fina',
    glyph: '|',
    description: 'Barra vertical delgada estilo editor',
    className: 'terminal-cursor terminal-cursor--line',
  },
  {
    id: 'underline',
    name: 'Subrayado',
    glyph: '_',
    description: 'Guion bajo retro parpadeante',
    className: 'terminal-cursor terminal-cursor--underline',
  },
  {
    id: 'neon',
    name: 'Neón',
    glyph: '▌',
    description: 'Cursor luminoso con estela suave',
    className: 'terminal-cursor terminal-cursor--neon',
  },
] as const

const CURSOR_STYLE_MAP = new Map<CursorStyleId, CursorStyle>(
  CURSOR_STYLES.map((style) => [style.id, style]),
)

export function isCursorStyleId(value: unknown): value is CursorStyleId {
  return (
    typeof value === 'string' && CURSOR_STYLE_MAP.has(value as CursorStyleId)
  )
}

export function getCursorStyle(id: string | null | undefined): CursorStyle {
  if (isCursorStyleId(id)) {
    const match = CURSOR_STYLE_MAP.get(id)
    if (match) return match
  }
  return CURSOR_STYLE_MAP.get(DEFAULT_CURSOR_STYLE_ID)!
}

export function loadCursorStyleId(): CursorStyleId {
  if (typeof window === 'undefined') return DEFAULT_CURSOR_STYLE_ID
  try {
    const saved = window.localStorage.getItem(CURSOR_STYLE_STORAGE_KEY)
    return isCursorStyleId(saved) ? saved : DEFAULT_CURSOR_STYLE_ID
  } catch {
    return DEFAULT_CURSOR_STYLE_ID
  }
}

export function saveCursorStyleId(id: CursorStyleId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CURSOR_STYLE_STORAGE_KEY, id)
  } catch {
    // Ignore storage access errors
  }
}
