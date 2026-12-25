export type EditorLanguageId =
  | 'typescript'
  | 'python'
  | 'rust'
  | 'cpp'
  | 'json'

export interface LanguageToken {
  text: string
  kind: 'keyword' | 'identifier' | 'operator' | 'bracket' | 'plain'
}

export interface EditorLanguage {
  id: EditorLanguageId
  name: string
  shortLabel: string
  extension: string
  commentPrefix: string
  openingTokens: readonly LanguageToken[]
  closingTokens: readonly LanguageToken[]
  /** When false, omits the comma after the last lyric entry (valid JSON). */
  trailingComma: boolean
}

export const EDITOR_LANGUAGE_STORAGE_KEY = 'lyricdeck-editor-language'
export const DEFAULT_EDITOR_LANGUAGE_ID: EditorLanguageId = 'typescript'

export const EDITOR_LANGUAGES: readonly EditorLanguage[] = [
  {
    id: 'typescript',
    name: 'TypeScript',
    shortLabel: 'TS',
    extension: '.ts',
    commentPrefix: '//',
    trailingComma: true,
    openingTokens: [
      { text: 'const', kind: 'keyword' },
      { text: ' ', kind: 'plain' },
      { text: 'lyrics', kind: 'identifier' },
      { text: ' ', kind: 'plain' },
      { text: '=', kind: 'operator' },
      { text: ' ', kind: 'plain' },
      { text: '[', kind: 'bracket' },
    ],
    closingTokens: [
      { text: ']', kind: 'bracket' },
      { text: ' ', kind: 'plain' },
      { text: 'as', kind: 'keyword' },
      { text: ' ', kind: 'plain' },
      { text: 'const', kind: 'keyword' },
      { text: ';', kind: 'operator' },
    ],
  },
  {
    id: 'python',
    name: 'Python',
    shortLabel: 'PY',
    extension: '.py',
    commentPrefix: '#',
    trailingComma: true,
    openingTokens: [
      { text: 'lyrics', kind: 'identifier' },
      { text: ' ', kind: 'plain' },
      { text: '=', kind: 'operator' },
      { text: ' ', kind: 'plain' },
      { text: '[', kind: 'bracket' },
    ],
    closingTokens: [{ text: ']', kind: 'bracket' }],
  },
  {
    id: 'rust',
    name: 'Rust',
    shortLabel: 'RS',
    extension: '.rs',
    commentPrefix: '//',
    trailingComma: true,
    openingTokens: [
      { text: 'let', kind: 'keyword' },
      { text: ' ', kind: 'plain' },
      { text: 'lyrics', kind: 'identifier' },
      { text: ' ', kind: 'plain' },
      { text: '=', kind: 'operator' },
      { text: ' ', kind: 'plain' },
      { text: 'vec!', kind: 'keyword' },
      { text: '[', kind: 'bracket' },
    ],
    closingTokens: [
      { text: ']', kind: 'bracket' },
      { text: ';', kind: 'operator' },
    ],
  },
  {
    id: 'cpp',
    name: 'C++',
    shortLabel: 'C++',
    extension: '.cpp',
    commentPrefix: '//',
    trailingComma: true,
    openingTokens: [
      { text: 'std::vector', kind: 'keyword' },
      { text: '<', kind: 'operator' },
      { text: 'std::string', kind: 'keyword' },
      { text: '>', kind: 'operator' },
      { text: ' ', kind: 'plain' },
      { text: 'lyrics', kind: 'identifier' },
      { text: ' ', kind: 'plain' },
      { text: '=', kind: 'operator' },
      { text: ' ', kind: 'plain' },
      { text: '{', kind: 'bracket' },
    ],
    closingTokens: [
      { text: '}', kind: 'bracket' },
      { text: ';', kind: 'operator' },
    ],
  },
  {
    id: 'json',
    name: 'JSON',
    shortLabel: 'JSON',
    extension: '.json',
    commentPrefix: '//',
    trailingComma: false,
    openingTokens: [
      { text: '{', kind: 'bracket' },
      { text: ' ', kind: 'plain' },
      { text: '"lyrics"', kind: 'identifier' },
      { text: ':', kind: 'operator' },
      { text: ' ', kind: 'plain' },
      { text: '[', kind: 'bracket' },
    ],
    closingTokens: [
      { text: ']', kind: 'bracket' },
      { text: ' ', kind: 'plain' },
      { text: '}', kind: 'bracket' },
    ],
  },
] as const

const EDITOR_LANGUAGE_MAP = new Map<EditorLanguageId, EditorLanguage>(
  EDITOR_LANGUAGES.map((lang) => [lang.id, lang]),
)

export function isEditorLanguageId(value: unknown): value is EditorLanguageId {
  return (
    typeof value === 'string' &&
    EDITOR_LANGUAGE_MAP.has(value as EditorLanguageId)
  )
}

export function getEditorLanguage(
  id: string | null | undefined,
): EditorLanguage {
  if (isEditorLanguageId(id)) {
    const match = EDITOR_LANGUAGE_MAP.get(id)
    if (match) return match
  }
  return EDITOR_LANGUAGE_MAP.get(DEFAULT_EDITOR_LANGUAGE_ID)!
}

export function loadEditorLanguageId(): EditorLanguageId {
  if (typeof window === 'undefined') return DEFAULT_EDITOR_LANGUAGE_ID
  try {
    const saved = window.localStorage.getItem(EDITOR_LANGUAGE_STORAGE_KEY)
    return isEditorLanguageId(saved) ? saved : DEFAULT_EDITOR_LANGUAGE_ID
  } catch {
    return DEFAULT_EDITOR_LANGUAGE_ID
  }
}

export function saveEditorLanguageId(id: EditorLanguageId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(EDITOR_LANGUAGE_STORAGE_KEY, id)
  } catch {
    // Ignore storage access errors
  }
}

export function toSlugFilename(
  title: string | undefined,
  extension = '.ts',
): string {
  const safeExt = extension.startsWith('.') ? extension : `.${extension}`
  if (!title?.trim()) return `cancion${safeExt}`
  const slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug ? `${slug}${safeExt}` : `cancion${safeExt}`
}
