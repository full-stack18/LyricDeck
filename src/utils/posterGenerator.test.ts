import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getEditorLanguage } from '../config/editorLanguages'
import { getEditorTheme } from '../config/editorThemes'
import {
  clampPosterLineCount,
  fitPosterCodeLayout,
  loadPosterLayout,
  POSTER_DIMENSIONS,
  POSTER_LAYOUT_STORAGE_KEY,
  renderPosterToCanvas,
  resolvePosterSelection,
  savePosterLayout,
  type PosterFormat,
  type PosterLayout,
} from './posterGenerator'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
  }
}

function createMockCanvas() {
  const drawnTexts: string[] = []
  const gradient = { addColorStop: () => {} }
  const ctx = {
    font: '16px monospace',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fillRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    arcTo: () => {},
    arc: () => {},
    clip: () => {},
    save: () => {},
    restore: () => {},
    fill: () => {},
    stroke: () => {},
    drawImage: () => {},
    measureText: (text: string) => {
      const match = /(\d+(?:\.\d+)?)px/.exec(ctx.font)
      const size = match ? Number(match[1]) : 16
      return { width: text.length * size * 0.58 }
    },
    fillText: (text: string) => {
      drawnTexts.push(text)
    },
  }

  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement

  return { canvas, drawnTexts }
}

const SAMPLE_LINES = [
  { time: 0, text: 'Primera línea del verso nocturno' },
  { time: 3, text: 'Segunda línea con luces de neón en el horizonte' },
  { time: 6, text: 'Tercera línea que sigue el ritmo suave' },
  { time: 9, text: 'Cuarta línea recordando la ciudad dormida' },
  { time: 12, text: 'Quinta línea cerrando el coro con fuerza' },
  { time: 15, text: 'Sexta línea de contexto posterior' },
]

const SAMPLE_TRANSLATIONS = [
  'First line of the nocturnal verse',
  'Second line with neon lights on the horizon',
  'Third line following the gentle rhythm',
  'Fourth line remembering the sleeping city',
  'Fifth line closing the chorus strongly',
  'Sixth line of trailing context',
]

describe('posterGenerator', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defaults poster layout to classic and persists split selection', () => {
    expect(loadPosterLayout()).toBe('classic')
    savePosterLayout('split')
    expect(window.localStorage.getItem(POSTER_LAYOUT_STORAGE_KEY)).toBe('split')
    expect(loadPosterLayout()).toBe('split')
    window.localStorage.setItem(POSTER_LAYOUT_STORAGE_KEY, 'unknown')
    expect(loadPosterLayout()).toBe('classic')
  })

  it('handles localStorage failures without throwing', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('blocked')
        },
        setItem: () => {
          throw new Error('blocked')
        },
      },
    })
    expect(loadPosterLayout()).toBe('classic')
    expect(() => savePosterLayout('split')).not.toThrow()
  })

  it('clamps poster line count between 1 and 5', () => {
    expect(clampPosterLineCount(0)).toBe(1)
    expect(clampPosterLineCount(-4)).toBe(1)
    expect(clampPosterLineCount(3.4)).toBe(3)
    expect(clampPosterLineCount(9)).toBe(5)
    expect(clampPosterLineCount(Number.NaN)).toBe(1)
  })

  it('resolves consecutive verse ranges safely near song boundaries', () => {
    expect(resolvePosterSelection(0, 3, 4)).toEqual({
      startIndex: 0,
      endIndex: 0,
      count: 1,
      maxCount: 1,
    })
    expect(resolvePosterSelection(6, 1, 4)).toEqual({
      startIndex: 1,
      endIndex: 4,
      count: 4,
      maxCount: 5,
    })
    expect(resolvePosterSelection(6, 4, 5)).toEqual({
      startIndex: 4,
      endIndex: 5,
      count: 2,
      maxCount: 2,
    })
  })

  it('fits 1 to 5 lines with translations inside both portrait and landscape bounds', () => {
    const cases: Array<{ maxBodyH: number; textMaxW: number; initial: number; min: number; isPortrait: boolean }> = [
      { maxBodyH: 900, textMaxW: 720, initial: 31, min: 15, isPortrait: true },
      { maxBodyH: 390, textMaxW: 840, initial: 25, min: 13, isPortrait: false },
      { maxBodyH: 465, textMaxW: 590, initial: 23, min: 12, isPortrait: false },
    ]

    for (const cfg of cases) {
      for (const count of [1, 3, 4, 5]) {
        const metrics = fitPosterCodeLayout({
          selectedLines: SAMPLE_LINES.slice(0, count).map((line, idx) => ({
            lineNumber: idx + 2,
            text: line.text,
            showComma: true,
            translation: SAMPLE_TRANSLATIONS[idx] ?? '',
          })),
          prevLine: { lineNumber: 1, text: 'Verso previo', showComma: true },
          nextLine: { lineNumber: count + 2, text: 'Verso siguiente', showComma: false },
          commentPrefix: '//',
          textMaxW: cfg.textMaxW,
          maxBodyH: cfg.maxBodyH,
          initialFontSize: cfg.initial,
          minFontSize: cfg.min,
          isPortrait: cfg.isPortrait,
          measureText: (text, _weight, size) => text.length * size * 0.58,
        })

        expect(metrics.totalContentH).toBeLessThanOrEqual(cfg.maxBodyH)
        expect(metrics.selectedWrapped).toHaveLength(count)
      }
    }
  })

  it('omits LyricDeck watermark and renders all selected verses in classic and split layouts', () => {
    const layouts: PosterLayout[] = ['classic', 'split']
    const formats: PosterFormat[] = ['portrait', 'landscape']
    const editorTheme = getEditorTheme('dark-modern', 'dark')
    const editorLanguage = getEditorLanguage('typescript')

    for (const layout of layouts) {
      for (const format of formats) {
        const { canvas, drawnTexts } = createMockCanvas()
        renderPosterToCanvas(
          canvas,
          {
            lines: SAMPLE_LINES,
            selectedIndex: 0,
            lineCount: 5,
            layout,
            translations: SAMPLE_TRANSLATIONS,
            showTranslation: true,
            includeContext: true,
            title: 'Midnight Signal',
            artist: 'Neon Drift',
            coverUrl: null,
            ambientRgb: '56, 189, 248',
            editorTheme,
            editorLanguage,
            format,
          },
          null,
        )

        expect(canvas.width).toBe(POSTER_DIMENSIONS[format].width)
        expect(canvas.height).toBe(POSTER_DIMENSIONS[format].height)
        expect(drawnTexts.some((text) => text.includes('LyricDeck'))).toBe(false)

        const joined = drawnTexts.join(' ')
        expect(joined).toContain('Midnight Signal')
        expect(joined).toContain('Neon Drift')
        for (let i = 0; i < 5; i += 1) {
          expect(joined).toContain(`0${i + 2}`)
        }
      }
    }
  })
})
