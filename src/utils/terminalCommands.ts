import {
  EDITOR_LANGUAGES,
  type EditorLanguageId,
} from '../config/editorLanguages'
import { EDITOR_THEMES, type EditorThemeId } from '../config/editorThemes'
import {
  clampSyncOffset,
  MAX_SYNC_OFFSET_SECONDS,
  MIN_SYNC_OFFSET_SECONDS,
} from './syncOffsetStorage'

export type TerminalLineKind =
  | 'command'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'

export interface TerminalOutputLine {
  kind: Exclude<TerminalLineKind, 'command'>
  text: string
}

export interface TerminalExecutionResult {
  outputs: TerminalOutputLine[]
  clear?: boolean
}

export interface TerminalCommandHandlers {
  isPlaying: boolean
  syncOffset: number
  showTranslation: boolean
  activeThemeId: EditorThemeId
  activeLanguageId: EditorLanguageId
  onPlay?: () => boolean | void
  onPause?: () => boolean | void
  onTogglePlay?: () => boolean | void
  onSetTheme?: (id: EditorThemeId) => void
  onSetLanguage?: (id: EditorLanguageId) => void
  onSetOffset?: (offset: number) => void
  onSetShowTranslation?: (show: boolean) => void
}

const LANGUAGE_ALIASES: Record<string, EditorLanguageId> = {
  ts: 'typescript',
  typescript: 'typescript',
  py: 'python',
  python: 'python',
  rs: 'rust',
  rust: 'rust',
  cpp: 'cpp',
  'c++': 'cpp',
  cc: 'cpp',
  json: 'json',
}

const THEME_ALIASES: Record<string, EditorThemeId> = {
  dark: 'dark-modern',
  'dark-modern': 'dark-modern',
  modern: 'dark-modern',
  onedark: 'one-dark-pro',
  'one-dark': 'one-dark-pro',
  'one-dark-pro': 'one-dark-pro',
  tokyo: 'tokyo-night',
  tokyonight: 'tokyo-night',
  'tokyo-night': 'tokyo-night',
  catppuccin: 'catppuccin-mocha',
  mocha: 'catppuccin-mocha',
  'catppuccin-mocha': 'catppuccin-mocha',
  monokai: 'monokai-pro',
  'monokai-pro': 'monokai-pro',
  github: 'github-light',
  'github-light': 'github-light',
  solarized: 'solarized-light',
  'solarized-light': 'solarized-light',
  dracula: 'dracula',
  matrix: 'matrix',
  gambit: 'gambit-kinetic',
  'gambit-kinetic': 'gambit-kinetic',
  'gambit-dark': 'gambit-kinetic',
  'gambit-light': 'gambit-light',
}

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-')
}

function formatOffset(offset: number): string {
  const normalized = Math.abs(offset) < 0.05 ? 0 : offset
  return `${normalized > 0 ? '+' : ''}${normalized.toFixed(1)}s`
}

export function resolveThemeQuery(query: string): EditorThemeId | null {
  const normalized = normalizeToken(query)
  if (!normalized) return null

  const alias = THEME_ALIASES[normalized]
  if (alias) return alias

  const exactMatch = EDITOR_THEMES.find(
    (theme) =>
      theme.id === normalized || normalizeToken(theme.name) === normalized,
  )
  if (exactMatch) return exactMatch.id

  const compact = normalized.replaceAll('-', '')
  const compactMatch = EDITOR_THEMES.find(
    (theme) =>
      theme.id.replaceAll('-', '') === compact ||
      normalizeToken(theme.name).replaceAll('-', '') === compact,
  )
  return compactMatch?.id ?? null
}

export function resolveLanguageQuery(query: string): EditorLanguageId | null {
  const normalized = normalizeToken(query).replace(/^\./, '')
  if (!normalized) return null
  return LANGUAGE_ALIASES[normalized] ?? null
}

export function executeTerminalCommand(
  rawInput: string,
  handlers: TerminalCommandHandlers,
): TerminalExecutionResult {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { outputs: [] }
  }

  const parts = trimmed.split(/\s+/)
  const command = (parts[0] ?? '').toLowerCase()
  const args = parts.slice(1)
  const rest = args.join(' ').trim()

  switch (command) {
    case 'help': {
      return {
        outputs: [
          {
            kind: 'info',
            text: [
              'Comandos disponibles:',
              '  play | pause | toggle          Controlar reproducción',
              '  theme <nombre>                 Cambiar tema (ej. matrix, dracula, tokyo-night)',
              '  lang <ts|py|rs|cpp|json>       Cambiar lenguaje del editor',
              '  offset <número>                Ajustar offset en segundos (ej. -2, +0.5, 0)',
              '  trad on|off                    Mostrar u ocultar comentarios de traducción',
              '  clear                          Limpiar consola',
              '  help                           Mostrar esta ayuda',
            ].join('\n'),
          },
        ],
      }
    }

    case 'clear':
    case 'cls': {
      return { outputs: [], clear: true }
    }

    case 'play': {
      if (!handlers.onPlay) {
        return {
          outputs: [
            { kind: 'warning', text: 'Control de reproducción no disponible.' },
          ],
        }
      }
      const started = handlers.onPlay()
      if (started === false) {
        return {
          outputs: [
            {
              kind: 'warning',
              text: 'Recarga el archivo de audio para reproducir esta pestaña.',
            },
          ],
        }
      }
      return {
        outputs: [{ kind: 'success', text: 'Reproducción iniciada.' }],
      }
    }

    case 'pause': {
      if (!handlers.onPause) {
        return {
          outputs: [
            { kind: 'warning', text: 'Control de reproducción no disponible.' },
          ],
        }
      }
      handlers.onPause()
      return {
        outputs: [{ kind: 'info', text: 'Reproducción en pausa.' }],
      }
    }

    case 'toggle': {
      if (!handlers.onTogglePlay) {
        return {
          outputs: [
            { kind: 'warning', text: 'Control de reproducción no disponible.' },
          ],
        }
      }
      const nextHint = handlers.isPlaying ? 'Pausando...' : 'Reproduciendo...'
      const ok = handlers.onTogglePlay()
      if (ok === false) {
        return {
          outputs: [
            {
              kind: 'warning',
              text: 'Recarga el archivo de audio para reproducir esta pestaña.',
            },
          ],
        }
      }
      return {
        outputs: [{ kind: 'info', text: nextHint }],
      }
    }

    case 'theme': {
      if (!rest) {
        const list = EDITOR_THEMES.map((t) =>
          t.id === handlers.activeThemeId ? `${t.id}*` : t.id,
        ).join(', ')
        return {
          outputs: [
            {
              kind: 'info',
              text: `Temas disponibles: ${list}`,
            },
          ],
        }
      }

      const resolved = resolveThemeQuery(rest)
      if (!resolved) {
        const list = EDITOR_THEMES.map((t) => t.id).join(', ')
        return {
          outputs: [
            {
              kind: 'error',
              text: `Tema no encontrado: "${rest}". Opciones: ${list}`,
            },
          ],
        }
      }

      if (!handlers.onSetTheme) {
        return {
          outputs: [
            { kind: 'warning', text: 'Cambio de tema no disponible.' },
          ],
        }
      }

      handlers.onSetTheme(resolved)
      const themeObj = EDITOR_THEMES.find((t) => t.id === resolved)
      return {
        outputs: [
          {
            kind: 'success',
            text: `Tema cambiado a ${themeObj?.name ?? resolved}.`,
          },
        ],
      }
    }

    case 'lang': {
      if (!rest) {
        const list = EDITOR_LANGUAGES.map((l) => {
          const short = l.extension.replace(/^\./, '')
          return l.id === handlers.activeLanguageId ? `${short}*` : short
        }).join(', ')
        return {
          outputs: [
            {
              kind: 'info',
              text: `Lenguajes disponibles: ${list}`,
            },
          ],
        }
      }

      const resolved = resolveLanguageQuery(rest)
      if (!resolved) {
        return {
          outputs: [
            {
              kind: 'error',
              text: `Lenguaje no válido: "${rest}". Usa: ts, py, rs, cpp o json.`,
            },
          ],
        }
      }

      if (!handlers.onSetLanguage) {
        return {
          outputs: [
            { kind: 'warning', text: 'Cambio de lenguaje no disponible.' },
          ],
        }
      }

      handlers.onSetLanguage(resolved)
      const langObj = EDITOR_LANGUAGES.find((l) => l.id === resolved)
      return {
        outputs: [
          {
            kind: 'success',
            text: `Lenguaje cambiado a ${langObj?.name ?? resolved}.`,
          },
        ],
      }
    }

    case 'offset': {
      if (!rest) {
        return {
          outputs: [
            {
              kind: 'info',
              text: `Offset actual: ${formatOffset(handlers.syncOffset)}`,
            },
          ],
        }
      }

      const numericText = rest.replace(/s$/i, '').replace(',', '.')
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(numericText)) {
        return {
          outputs: [
            {
              kind: 'error',
              text: `Valor de offset no válido: "${rest}". Ejemplo: offset -2, offset +0.5, offset 0`,
            },
          ],
        }
      }

      const parsed = Number.parseFloat(numericText)
      if (!Number.isFinite(parsed)) {
        return {
          outputs: [
            {
              kind: 'error',
              text: `Valor de offset fuera de rango (${MIN_SYNC_OFFSET_SECONDS} a ${MAX_SYNC_OFFSET_SECONDS}).`,
            },
          ],
        }
      }

      if (!handlers.onSetOffset) {
        return {
          outputs: [
            { kind: 'warning', text: 'Ajuste de offset no disponible.' },
          ],
        }
      }

      const clamped = clampSyncOffset(parsed)
      handlers.onSetOffset(clamped)
      const wasClamped = Math.abs(clamped - Math.round(parsed * 10) / 10) > 0.01
      return {
        outputs: [
          {
            kind: wasClamped ? 'warning' : 'success',
            text: wasClamped
              ? `Offset ajustado al límite: ${formatOffset(clamped)}`
              : `Offset guardado: ${formatOffset(clamped)}`,
          },
        ],
      }
    }

    case 'trad': {
      if (!rest) {
        return {
          outputs: [
            {
              kind: 'info',
              text: `Traducción: ${handlers.showTranslation ? 'on' : 'off'}`,
            },
          ],
        }
      }

      const value = normalizeToken(rest)
      let nextShow: boolean | null = null
      if (['on', 'true', '1', 'si', 'show'].includes(value)) {
        nextShow = true
      } else if (['off', 'false', '0', 'no', 'hide'].includes(value)) {
        nextShow = false
      }

      if (nextShow === null) {
        return {
          outputs: [
            {
              kind: 'error',
              text: `Uso: trad on|off (recibido: "${rest}").`,
            },
          ],
        }
      }

      if (!handlers.onSetShowTranslation) {
        return {
          outputs: [
            { kind: 'warning', text: 'Control de traducción no disponible.' },
          ],
        }
      }

      handlers.onSetShowTranslation(nextShow)
      return {
        outputs: [
          {
            kind: 'success',
            text: nextShow
              ? 'Traducción activada.'
              : 'Traducción oculta.',
          },
        ],
      }
    }

    default: {
      return {
        outputs: [
          {
            kind: 'error',
            text: `Comando no reconocido: "${command}". Escribe "help" para ver los comandos.`,
          },
        ],
      }
    }
  }
}
