import { describe, expect, it } from 'vitest'
import { selectBestCoverArt, type ItunesSearchResult } from './coverArt'

describe('selectBestCoverArt', () => {
  it('prefers exact normalized track and artist match over unrelated hits', () => {
    const results: ItunesSearchResult[] = [
      {
        trackName: 'Other Song',
        artistName: 'Someone Else',
        artworkUrl100: 'https://example.com/wrong.jpg',
        trackTimeMillis: 210000,
      },
      {
        trackName: 'En Mi Corazón Vivirás',
        artistName: 'Phil Collins',
        artworkUrl100: 'https://example.com/right.jpg',
        trackTimeMillis: 258000,
      },
    ]

    expect(
      selectBestCoverArt(results, 'phil collins en mi corazon viviras')?.artworkUrl100,
    ).toBe('https://example.com/right.jpg')
  })

  it('penalizes live, remix, karaoke, tribute, cover and instrumental when absent in query', () => {
    const results: ItunesSearchResult[] = [
      {
        trackName: 'Azul (En Vivo)',
        artistName: 'Cristian Castro',
        artworkUrl100: 'https://example.com/live.jpg',
        trackTimeMillis: 265000,
      },
      {
        trackName: 'Azul (Karaoke Tribute)',
        artistName: 'Cristian Castro',
        artworkUrl100: 'https://example.com/karaoke.jpg',
        trackTimeMillis: 265000,
      },
      {
        trackName: 'Azul (Remix)',
        artistName: 'Cristian Castro',
        artworkUrl100: 'https://example.com/remix.jpg',
        trackTimeMillis: 265000,
      },
      {
        trackName: 'Azul',
        artistName: 'Cristian Castro',
        artworkUrl100: 'https://example.com/studio.jpg',
        trackTimeMillis: 264000,
      },
    ]

    expect(
      selectBestCoverArt(results, 'Cristian Castro Azul', {
        rawFileName: 'Cristian_Castro_-_Azul.mp3',
        durationSeconds: 264,
      })?.artworkUrl100,
    ).toBe('https://example.com/studio.jpg')
  })

  it('keeps live or remix versions when the original filename explicitly requests them', () => {
    const results: ItunesSearchResult[] = [
      {
        trackName: 'Azul',
        artistName: 'Cristian Castro',
        artworkUrl100: 'https://example.com/studio.jpg',
        trackTimeMillis: 264000,
      },
      {
        trackName: 'Azul (Remix)',
        artistName: 'Cristian Castro',
        artworkUrl100: 'https://example.com/remix.jpg',
        trackTimeMillis: 240000,
      },
    ]

    expect(
      selectBestCoverArt(results, 'Cristian Castro Azul Remix', {
        rawFileName: 'Cristian Castro - Azul (Remix).mp3',
        durationSeconds: 240,
      })?.artworkUrl100,
    ).toBe('https://example.com/remix.jpg')
  })

  it('uses trackTimeMillis proximity to break ties between identical titles', () => {
    const results: ItunesSearchResult[] = [
      {
        trackName: 'Mi Historia Entre Tus Dedos',
        artistName: 'Gianluca Grignani',
        artworkUrl100: 'https://example.com/long.jpg',
        trackTimeMillis: 315000,
      },
      {
        trackName: 'Mi Historia Entre Tus Dedos',
        artistName: 'Gianluca Grignani',
        artworkUrl100: 'https://example.com/exact.jpg',
        trackTimeMillis: 263000,
      },
    ]

    expect(
      selectBestCoverArt(results, 'Gianluca Grignani Mi Historia Entre Tus Dedos', {
        durationSeconds: 264,
      })?.artworkUrl100,
    ).toBe('https://example.com/exact.jpg')
  })

  it('returns null when no candidate includes artworkUrl100', () => {
    expect(selectBestCoverArt([{ trackName: 'Sin Portada' }], 'sin portada')).toBeNull()
    expect(selectBestCoverArt([], 'algo')).toBeNull()
  })
})
