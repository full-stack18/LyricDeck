import { describe, expect, it } from 'vitest'
import {
  findActiveLineIndex,
  parseLrc,
  serializeLrc,
  type LyricLine,
} from './lrcParser'

describe('parseLrc', () => {
  it('parses metadata and timestamps in [mm:ss.xx] and [mm:ss.xxx] formats', () => {
    const raw = [
      '[ti:Mi Canción]',
      '[ar:Artista Demo]',
      '[00:05.50]Primera línea',
      '[01:02.345]Segunda línea',
    ].join('\n')

    expect(parseLrc(raw)).toEqual({
      title: 'Mi Canción',
      artist: 'Artista Demo',
      lines: [
        { time: 5.5, text: 'Primera línea' },
        { time: 62.345, text: 'Segunda línea' },
      ],
    })
  })

  it('ignores blank lines, invalid lines, and timestamped lines without text', () => {
    const raw = [
      '',
      '   ',
      '[al:Album Ignorado]',
      'texto sin timestamp',
      '[00:10.00]   ',
      '[00:99.00]segundos inválidos',
      '[00:12.00]Válida',
    ].join('\r\n')

    expect(parseLrc(raw)).toEqual({
      lines: [{ time: 12, text: 'Válida' }],
    })
  })

  it('sorts lines by ascending time and supports multiple timestamps per line', () => {
    const raw = [
      '[00:30.00]Última',
      '[00:10.00][00:20.00]Coro',
      '[00:05.00]Intro',
    ].join('\n')

    expect(parseLrc(raw)).toEqual({
      lines: [
        { time: 5, text: 'Intro' },
        { time: 10, text: 'Coro' },
        { time: 20, text: 'Coro' },
        { time: 30, text: 'Última' },
      ],
    })
  })

  it('returns an empty structure for empty input', () => {
    expect(parseLrc('')).toEqual({ lines: [] })
  })
})

describe('serializeLrc', () => {
  it('exports metadata and sorted lines in .lrc format without mutating input', () => {
    const data = {
      title: 'Tema',
      artist: 'Banda',
      lines: [
        { time: 75.5, text: 'Después' },
        { time: 3.04, text: 'Antes' },
      ],
    }

    const serialized = serializeLrc(data)

    expect(serialized).toBe(
      ['[ti:Tema]', '[ar:Banda]', '[00:03.04]Antes', '[01:15.50]Después'].join(
        '\n',
      ),
    )
    expect(data.lines[0].text).toBe('Después')
  })

  it('handles rounding carryover when centiseconds round to 100', () => {
    expect(
      serializeLrc({
        lines: [{ time: 59.999, text: 'Un minuto' }],
      }),
    ).toBe('[01:00.00]Un minuto')
  })
})

describe('findActiveLineIndex', () => {
  const lines: LyricLine[] = [
    { time: 5, text: 'A' },
    { time: 10, text: 'B' },
    { time: 10, text: 'C' },
    { time: 20, text: 'D' },
  ]

  it('returns -1 for empty lines or time before the first line', () => {
    expect(findActiveLineIndex([], 10)).toBe(-1)
    expect(findActiveLineIndex(lines, 0)).toBe(-1)
    expect(findActiveLineIndex(lines, 4.99)).toBe(-1)
  })

  it('finds the exact or most recent active line using binary search', () => {
    expect(findActiveLineIndex(lines, 5)).toBe(0)
    expect(findActiveLineIndex(lines, 9.9)).toBe(0)
    expect(findActiveLineIndex(lines, 10)).toBe(2)
    expect(findActiveLineIndex(lines, 15)).toBe(2)
    expect(findActiveLineIndex(lines, 20)).toBe(3)
    expect(findActiveLineIndex(lines, 99)).toBe(3)
  })
})
