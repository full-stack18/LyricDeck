import { describe, expect, it } from 'vitest'
import {
  buildDefaultSearchQuery,
  cleanTrackQuery,
  findBestSyncedMatch,
  normalizeSearchQuery,
  type LrclibTrack,
} from './lrclib'

describe('cleanTrackQuery', () => {
  it('removes audio file extensions and underscores', () => {
    expect(cleanTrackQuery('Cristian_Castro_-_Nunca_Voy_A_Olvidarte.mp3')).toBe(
      'Cristian Castro Nunca Voy A Olvidarte',
    )
    expect(cleanTrackQuery('my_song_file.flac')).toBe('my song file')
    expect(cleanTrackQuery('track_demo.m4a')).toBe('track demo')
  })

  it('strips common parenthesized and bracketed media tags', () => {
    expect(
      cleanTrackQuery('Artist - Song Name (Official Video) [Lyrics].mp3'),
    ).toBe('Artist Song Name')
    expect(
      cleanTrackQuery('Artista_-_Tema_(Official_Music_Video)_[HD].mp3'),
    ).toBe('Artista Tema')
    expect(
      cleanTrackQuery('Band - Title (Audio Oficial) (Remastered 2020).wav'),
    ).toBe('Band Title')
    expect(cleanTrackQuery('Singer - Ballad [Visualizer] | Official Video.ogg')).toBe(
      'Singer Ballad',
    )
  })

  it('handles slug-style hyphens and leading track numbers', () => {
    expect(cleanTrackQuery('en-mi-corazon-viviras.mp3')).toBe(
      'en mi corazon viviras',
    )
    expect(cleanTrackQuery('01 - Never Gonna Give You Up (Audio).mp3')).toBe(
      'Never Gonna Give You Up',
    )
    expect(cleanTrackQuery('02. Mi Canción [Letra Oficial].mp3')).toBe(
      'Mi Canción',
    )
  })

  it('preserves meaningful accents, parentheses and handles empty inputs', () => {
    expect(cleanTrackQuery('Café Tacvba - Eres (Unplugged).mp3')).toBe(
      'Café Tacvba Eres (Unplugged)',
    )
    expect(cleanTrackQuery('')).toBe('')
    expect(cleanTrackQuery('(Official Video).mp3')).toBe('(Official Video)')
  })
})

describe('findBestSyncedMatch', () => {
  const sampleTracks: LrclibTrack[] = [
    {
      id: 1,
      trackName: 'Nunca Voy a Olvidarte',
      artistName: 'Cristian Castro',
      syncedLyrics: null,
      plainLyrics: 'solo texto',
    },
    {
      id: 2,
      trackName: 'Nunca Voy a Olvidarte',
      artistName: 'Cristian Castro',
      syncedLyrics: '[00:10.00]Nunca voy a olvidarte',
    },
    {
      id: 3,
      trackName: 'En Mi Corazón Vivirás',
      artistName: 'Phil Collins',
      syncedLyrics: '[00:15.00]Ven que te voy a cuidar',
    },
  ]

  it('matches synced lyrics ignoring accents and case', () => {
    expect(
      findBestSyncedMatch(sampleTracks, 'en mi corazon viviras')?.id,
    ).toBe(3)
    expect(
      findBestSyncedMatch(
        sampleTracks,
        'Cristian Castro Nunca Voy A Olvidarte',
      )?.id,
    ).toBe(2)
  })

  it('returns null when there is no strong synced match', () => {
    expect(findBestSyncedMatch(sampleTracks, 'otra cancion totalmente distinta')).toBeNull()
    expect(findBestSyncedMatch([], 'en mi corazon viviras')).toBeNull()
  })
})

describe('buildDefaultSearchQuery and normalizeSearchQuery', () => {
  it('avoids duplicating artist when title already contains the artist name', () => {
    expect(
      buildDefaultSearchQuery('Motley Crue - Home Sweet Home', 'Motley Crue'),
    ).toBe('Motley Crue - Home Sweet Home')
    expect(
      buildDefaultSearchQuery('Motley Crue - Home Sweet Home', 'Mötley Crüe'),
    ).toBe('Motley Crue - Home Sweet Home')
    expect(
      buildDefaultSearchQuery('Adele - Hello', 'Adele'),
    ).toBe('Adele - Hello')
    expect(
      buildDefaultSearchQuery('Home Sweet Home', 'Motley Crue'),
    ).toBe('Motley Crue Home Sweet Home')
    expect(
      buildDefaultSearchQuery('Airbag', 'Air'),
    ).toBe('Air Airbag')
  })

  it('collapses duplicated multi-word artist prefixes while preserving repeated band names', () => {
    expect(
      normalizeSearchQuery('Motley Crue Motley Crue - Home Sweet Home'),
    ).toBe('Motley Crue - Home Sweet Home')
    expect(
      normalizeSearchQuery('Mötley Crüe Motley Crue - Home Sweet Home'),
    ).toBe('Motley Crue - Home Sweet Home')
    expect(
      normalizeSearchQuery("Talk Talk - It's My Life"),
    ).toBe("Talk Talk - It's My Life")
    expect(
      normalizeSearchQuery('Duran Duran - Ordinary World'),
    ).toBe('Duran Duran - Ordinary World')
    expect(normalizeSearchQuery('Bye Bye Bye')).toBe('Bye Bye Bye')
  })
})
