export type RecordingEffectId =
  | 'glow'
  | 'aurora'
  | 'neon-border'
  | 'cover-blur'
  | 'crt'
  | 'minimal'
  | 'particles'

export interface RecordingEffect {
  id: RecordingEffectId
  name: string
  description: string
}

export const RECORDING_EFFECT_STORAGE_KEY = 'lyricdeck-recording-effect'
export const DEFAULT_RECORDING_EFFECT_ID: RecordingEffectId = 'glow'

export const RECORDING_EFFECTS: readonly RecordingEffect[] = [
  {
    id: 'glow',
    name: 'Resplandor',
    description: 'Ambient glow reactivo a los graves',
  },
  {
    id: 'aurora',
    name: 'Aurora',
    description: 'Manchas suaves animadas derivadas del color dominante',
  },
  {
    id: 'neon-border',
    name: 'Borde Neón',
    description: 'Gradiente cónico fino girando alrededor del marco',
  },
  {
    id: 'cover-blur',
    name: 'Blur de portada',
    description: 'Portada ampliada y desenfocada detrás del marco',
  },
  {
    id: 'crt',
    name: 'CRT / Scanlines',
    description: 'Líneas horizontales sutiles y viñeta retro',
  },
  {
    id: 'minimal',
    name: 'Minimalista',
    description: 'Fondo sólido limpio sin efecto',
  },
  {
    id: 'particles',
    name: 'Partículas',
    description: 'Puntos luminosos tenues reactivos a los graves',
  },
] as const

const RECORDING_EFFECT_MAP = new Map<RecordingEffectId, RecordingEffect>(
  RECORDING_EFFECTS.map((effect) => [effect.id, effect]),
)

export function isRecordingEffectId(value: unknown): value is RecordingEffectId {
  return (
    typeof value === 'string' &&
    RECORDING_EFFECT_MAP.has(value as RecordingEffectId)
  )
}

export function getRecordingEffect(
  id: string | null | undefined,
): RecordingEffect {
  if (isRecordingEffectId(id)) {
    const match = RECORDING_EFFECT_MAP.get(id)
    if (match) return match
  }
  return RECORDING_EFFECT_MAP.get(DEFAULT_RECORDING_EFFECT_ID)!
}

export function loadRecordingEffectId(): RecordingEffectId {
  if (typeof window === 'undefined') return DEFAULT_RECORDING_EFFECT_ID
  try {
    const saved = window.localStorage.getItem(RECORDING_EFFECT_STORAGE_KEY)
    return isRecordingEffectId(saved) ? saved : DEFAULT_RECORDING_EFFECT_ID
  } catch {
    return DEFAULT_RECORDING_EFFECT_ID
  }
}

export function saveRecordingEffectId(id: RecordingEffectId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(RECORDING_EFFECT_STORAGE_KEY, id)
  } catch {
    // Ignore storage access errors
  }
}
