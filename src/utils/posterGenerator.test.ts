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
  const textDraws: Array<{ text: string; x: number; y: number; font: string }> = []
  const rects: Array<{ x: number; y: number; w: number; h: number; fillStyle: string }> = []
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
    fillRect: (x: number, y: number, w: number, h: number) => {
      rects.push({ x, y, w, h, fillStyle: ctx.fillStyle })
    },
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
    fillText: (text: string, x = 0, y = 0) => {
      drawnTexts.push(text)
      textDraws.push({ text, x, y, font: ctx.font })
    },
  }

  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement

  return { canvas, drawnTexts, textDraws, rects }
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

  it('scales font size and line height dynamically when fewer verses are selected', () => {
    const measure = (text: string, _weight: number, size: number) =>
      text.length * size * 0.58

    const singlePortrait = fitPosterCodeLayout({
      selectedLines: [
        {
          lineNumber: 2,
          text: 'Luces sobre el agua',
          showComma: true,
          translation: '',
        },
      ],
      prevLine: null,
      nextLine: null,
      commentPrefix: '//',
      textMaxW: 720,
      maxBodyH: 892,
      initialFontSize: 31,
      minFontSize: 15,
      isPortrait: true,
      measureText: measure,
    })

    const singleLandscapeSplit = fitPosterCodeLayout({
      selectedLines: [
        {
          lineNumber: 2,
          text: 'Luces sobre el agua',
          showComma: true,
          translation: '',
        },
      ],
      prevLine: null,
      nextLine: null,
      commentPrefix: '//',
      textMaxW: 560,
      maxBodyH: 463,
      initialFontSize: 23,
      minFontSize: 12,
      isPortrait: false,
      measureText: measure,
    })

    const threeLinesPortrait = fitPosterCodeLayout({
      selectedLines: SAMPLE_LINES.slice(0, 3).map((line, idx) => ({
        lineNumber: idx + 2,
        text: line.text,
        showComma: true,
        translation: '',
      })),
      prevLine: null,
      nextLine: null,
      commentPrefix: '//',
      textMaxW: 720,
      maxBodyH: 892,
      initialFontSize: 31,
      minFontSize: 15,
      isPortrait: true,
      measureText: measure,
    })

    expect(singlePortrait.codeFontSize).toBeGreaterThanOrEqual(28)
    expect(singlePortrait.codeFontSize).toBeLessThanOrEqual(34)
    expect(singlePortrait.lineH / singlePortrait.codeFontSize).toBeGreaterThan(1.55)
    expect(singlePortrait.totalContentH).toBeLessThanOrEqual(892)

    expect(singleLandscapeSplit.codeFontSize).toBeGreaterThanOrEqual(26)
    expect(singleLandscapeSplit.codeFontSize).toBeLessThanOrEqual(30)
    expect(singleLandscapeSplit.totalContentH).toBeLessThanOrEqual(463)

    expect(threeLinesPortrait.codeFontSize).toBeGreaterThanOrEqual(28)
    expect(threeLinesPortrait.codeFontSize).toBeLessThanOrEqual(34)
    expect(threeLinesPortrait.codeFontSize).toBeLessThan(singlePortrait.codeFontSize)
    expect(threeLinesPortrait.totalContentH).toBeLessThanOrEqual(892)
  })

  it('renders C++ opening tokens cleanly for 1-verse split and classic posters', () => {
    const cpp = getEditorLanguage('cpp')
    const theme = getEditorTheme('dark-modern', 'dark')
    for (const layout of ['classic', 'split'] as PosterLayout[]) {
      for (const format of ['portrait', 'landscape'] as PosterFormat[]) {
        const { canvas, drawnTexts } = createMockCanvas()
        renderPosterToCanvas(
          canvas,
          {
            lines: [{ time: 0, text: 'Solo una línea' }],
            selectedIndex: 0,
            lineCount: 1,
            layout,
            showTranslation: false,
            includeContext: false,
            title: 'Echo',
            artist: 'Artist',
            coverUrl: null,
            ambientRgb: '56, 189, 248',
            editorTheme: theme,
            editorLanguage: cpp,
            format,
          },
          null,
        )
        expect(drawnTexts.join('')).toContain('std::vector<std::string> lyrics = {')
        expect(drawnTexts.join('')).toContain('Solo una línea')
      }
    }
  })

  it('shrink-wraps code panel height symmetrically around visible lines in classic and split layouts', () => {
    const editorTheme = getEditorTheme('dark-modern', 'dark')
    const editorLanguage = getEditorLanguage('typescript')
    const headerBg = editorTheme.cssVars['--editor-header-bg']
    const panelBg = editorTheme.cssVars['--editor-panel-bg']
    const borderSubtle = editorTheme.cssVars['--editor-border-subtle']

    const cases: Array<{
      layout: PosterLayout
      format: PosterFormat
      expectedPadY: number
      headerH: number
      footerH: number
      initialFontSize: number
      minFontSize: number
      textMaxW: number
    }> = [
      {
        layout: 'classic',
        format: 'portrait',
        expectedPadY: 34,
        headerH: 62,
        footerH: 128,
        initialFontSize: 31,
        minFontSize: 15,
        textMaxW: 720,
      },
      {
        layout: 'classic',
        format: 'landscape',
        expectedPadY: 24,
        headerH: 48,
        footerH: 92,
        initialFontSize: 25,
        minFontSize: 13,
        textMaxW: 840,
      },
      {
        layout: 'split',
        format: 'portrait',
        expectedPadY: 34,
        headerH: 52,
        footerH: 0,
        initialFontSize: 25,
        minFontSize: 13,
        textMaxW: 460,
      },
      {
        layout: 'split',
        format: 'landscape',
        expectedPadY: 24,
        headerH: 48,
        footerH: 0,
        initialFontSize: 23,
        minFontSize: 12,
        textMaxW: 560,
      },
    ]

    for (const cfg of cases) {
      const { canvas, textDraws, rects } = createMockCanvas()
      renderPosterToCanvas(
        canvas,
        {
          lines: [{ time: 0, text: 'Solo una línea corta' }],
          selectedIndex: 0,
          lineCount: 1,
          layout: cfg.layout,
          showTranslation: false,
          includeContext: false,
          title: 'Echo',
          artist: 'Artist',
          coverUrl: null,
          ambientRgb: '56, 189, 248',
          editorTheme,
          editorLanguage,
          format: cfg.format,
        },
        null,
      )

      const { height } = POSTER_DIMENSIONS[cfg.format]
      const headerRect = rects.find(
        (rect) => rect.fillStyle === headerBg && rect.h === cfg.headerH,
      )
      expect(headerRect).toBeDefined()
      const bodyTop = headerRect!.y + headerRect!.h

      // Locate bottom edge of code body via vertical gutter separator
      const gutterRect = rects.find(
        (rect) => rect.fillStyle === borderSubtle && rect.w === 1,
      )
      expect(gutterRect).toBeDefined()
      const gutterInset = Math.min(18, Math.round(cfg.expectedPadY * 0.6))
      const bodyBottom = gutterRect!.y + gutterRect!.h + gutterInset

      const expectedMetrics = fitPosterCodeLayout({
        selectedLines: [
          {
            lineNumber: 2,
            text: 'Solo una línea corta',
            showComma: false,
            translation: '',
          },
        ],
        prevLine: null,
        nextLine: null,
        commentPrefix: editorLanguage.commentPrefix,
        textMaxW: cfg.textMaxW,
        maxBodyH: 1000,
        initialFontSize: cfg.initialFontSize,
        minFontSize: cfg.minFontSize,
        isPortrait: cfg.format === 'portrait',
        measureText: (text, _weight, size) => text.length * size * 0.58,
      })

      expect(bodyBottom - bodyTop).toBe(
        cfg.expectedPadY * 2 + expectedMetrics.totalContentH,
      )

      if (cfg.layout === 'classic') {
        const footerRect = rects.find(
          (rect) =>
            rect.fillStyle === panelBg &&
            rect.x === headerRect!.x &&
            rect.h === cfg.footerH,
        )
        expect(footerRect).toBeDefined()
        expect(bodyBottom).toBe(footerRect!.y)
        const cardTop = headerRect!.y
        const cardBottom = footerRect!.y + footerRect!.h
        expect(Math.abs(cardTop - (height - cardBottom))).toBeLessThanOrEqual(1)
      } else {
        const codeTop = headerRect!.y
        const codeBottom = bodyBottom
        const codeCardH = codeBottom - codeTop
        const sidebarRect = rects.find(
          (rect) => rect.x < headerRect!.x && rect.h > rect.w,
        )
        expect(sidebarRect).toBeDefined()
        const sidebarTop = sidebarRect!.y
        const sidebarBottom = sidebarRect!.y + sidebarRect!.h

        // Both panels center independently on canvas vertical axis
        expect(Math.abs(codeTop - (height - codeBottom))).toBeLessThanOrEqual(1)
        expect(Math.abs(sidebarTop - (height - sidebarBottom))).toBeLessThanOrEqual(1)
        // Code panel decouples from sidebar height when content is shorter
        expect(codeCardH).toBeLessThan(sidebarRect!.h)
      }

      const openingDraw = textDraws.find((d) => d.text === 'const')
      const closingDraw = textDraws.find((d) => d.text === ']')
      expect(openingDraw).toBeDefined()
      expect(closingDraw).toBeDefined()

      const tokenSizeMatch = /(\d+(?:\.\d+)?)px/.exec(openingDraw!.font)
      const tokenFontSize = tokenSizeMatch ? Number(tokenSizeMatch[1]) : 16
      const topMargin = openingDraw!.y - bodyTop
      const bottomMargin = bodyBottom - (closingDraw!.y + tokenFontSize)

      // Top and bottom visual padding around the code block must be compact and symmetric
      expect(Math.abs(topMargin - bottomMargin)).toBeLessThanOrEqual(2)
      expect(topMargin).toBeGreaterThanOrEqual(cfg.expectedPadY)
      expect(topMargin).toBeLessThanOrEqual(cfg.expectedPadY + 14)
    }
  })
})
