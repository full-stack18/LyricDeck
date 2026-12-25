import { describe, expect, it } from 'vitest'
import { extractAudioFileMetadata, parseId3v2 } from './id3Parser'

function encodeSynchsafe(value: number): number[] {
  return [
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f,
  ]
}

function encodeUint32BE(value: number): number[] {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ]
}

function encodeUint24BE(value: number): number[] {
  return [(value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
}

function buildTextFrameV23(id: string, text: string, encoding: 0 | 3 = 3): number[] {
  const payload =
    encoding === 3
      ? [3, ...new TextEncoder().encode(text)]
      : [0, ...Array.from(text, (ch) => ch.charCodeAt(0) & 0xff)]
  return [
    ...Array.from(id, (ch) => ch.charCodeAt(0)),
    ...encodeUint32BE(payload.length),
    0,
    0,
    ...payload,
  ]
}

function buildTextFrameV24(id: string, text: string, encoding: 0 | 1 | 3 = 3): number[] {
  let content: number[]
  if (encoding === 3) {
    content = Array.from(new TextEncoder().encode(text))
  } else if (encoding === 1) {
    content = [0xff, 0xfe]
    for (const ch of text) {
      const code = ch.charCodeAt(0)
      content.push(code & 0xff, (code >> 8) & 0xff)
    }
  } else {
    content = Array.from(text, (ch) => ch.charCodeAt(0) & 0xff)
  }
  const payload = [encoding, ...content]
  return [
    ...Array.from(id, (ch) => ch.charCodeAt(0)),
    ...encodeSynchsafe(payload.length),
    0,
    0,
    ...payload,
  ]
}

function buildApicFrameV23(
  mime: string,
  pictureType: number,
  description: string,
  imageBytes: number[],
): number[] {
  const payload = [
    0, // latin1 encoding for description
    ...Array.from(mime, (ch) => ch.charCodeAt(0)),
    0,
    pictureType,
    ...Array.from(description, (ch) => ch.charCodeAt(0)),
    0,
    ...imageBytes,
  ]
  return [
    ...'APIC'.split('').map((ch) => ch.charCodeAt(0)),
    ...encodeUint32BE(payload.length),
    0,
    0,
    ...payload,
  ]
}

function buildTag(majorVersion: 2 | 3 | 4, frames: number[], flags = 0): Uint8Array {
  return new Uint8Array([
    0x49,
    0x44,
    0x33, // "ID3"
    majorVersion,
    0,
    flags,
    ...encodeSynchsafe(frames.length),
    ...frames,
  ])
}

describe('id3Parser', () => {
  it('parses ID3v2.3 title, artist, album, and prefers front-cover APIC', () => {
    const otherImg = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]
    const frontImg = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]
    const tag = buildTag(3, [
      ...buildTextFrameV23('TIT2', 'Noche Eléctrica', 3),
      ...buildTextFrameV23('TPE1', 'Nexo Lunar', 3),
      ...buildTextFrameV23('TALB', 'Frecuencias Vol. 1', 3),
      ...buildApicFrameV23('image/png', 0, 'Other', otherImg),
      ...buildApicFrameV23('image/jpg', 3, 'Cover', frontImg),
    ])

    const meta = parseId3v2(tag)
    expect(meta.title).toBe('Noche Eléctrica')
    expect(meta.artist).toBe('Nexo Lunar')
    expect(meta.album).toBe('Frecuencias Vol. 1')
    expect(meta.coverMimeType).toBe('image/jpeg')
    expect(Array.from(meta.coverData ?? [])).toEqual(frontImg)
  })

  it('parses ID3v2.4 with synchsafe frame sizes and UTF-16 BOM text', () => {
    const tag = buildTag(4, [
      ...buildTextFrameV24('TIT2', 'Canción Azul', 1),
      ...buildTextFrameV24('TPE1', 'Cristian', 3),
      ...buildTextFrameV24('TALB', 'Álbum Uno', 0),
    ])

    const meta = parseId3v2(tag)
    expect(meta.title).toBe('Canción Azul')
    expect(meta.artist).toBe('Cristian')
    expect(meta.album).toBe('Álbum Uno')
    expect(meta.coverData).toBeUndefined()
  })

  it('strips repeated UTF-16BE BOMs found in real-world MP3 tags', () => {
    const doubleBomPayload = [
      1, // UTF-16 with BOM
      0xfe, 0xff,
      0xfe, 0xff,
      0x00, 0x41, // A
      0x00, 0x6c, // l
      0x00, 0x77, // w
      0x00, 0x61, // a
      0x00, 0x79, // y
      0x00, 0x73, // s
      0x00, 0x00,
    ]
    const tit2 = [
      ...'TIT2'.split('').map((ch) => ch.charCodeAt(0)),
      ...encodeSynchsafe(doubleBomPayload.length),
      0,
      0,
      ...doubleBomPayload,
    ]
    const meta = parseId3v2(buildTag(4, tit2))
    expect(meta.title).toBe('Always')
  })

  it('parses ID3v2.2 frames including PIC artwork', () => {
    const makeV22Text = (id: string, text: string) => {
      const payload = [0, ...Array.from(text, (ch) => ch.charCodeAt(0))]
      return [
        ...Array.from(id, (ch) => ch.charCodeAt(0)),
        ...encodeUint24BE(payload.length),
        ...payload,
      ]
    }
    const pngBytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    const picPayload = [0, 0x50, 0x4e, 0x47, 3, 0, ...pngBytes]
    const picFrame = [
      ...Array.from('PIC', (ch) => ch.charCodeAt(0)),
      ...encodeUint24BE(picPayload.length),
      ...picPayload,
    ]
    const tag = buildTag(2, [
      ...makeV22Text('TT2', 'Old Track'),
      ...makeV22Text('TP1', 'Classic Artist'),
      ...picFrame,
    ])

    const meta = parseId3v2(tag)
    expect(meta.title).toBe('Old Track')
    expect(meta.artist).toBe('Classic Artist')
    expect(meta.coverMimeType).toBe('image/png')
    expect(Array.from(meta.coverData ?? [])).toEqual(pngBytes)
  })

  it('handles unsynchronized ID3v2.3 tags safely', () => {
    const imgBytes = [0xff, 0xd8, 0xff, 0xe0, 0x01, 0x02]
    const rawApic = buildApicFrameV23('image/jpeg', 3, '', imgBytes)
    // Inject unsync 0x00 bytes after every 0xFF inside frame payload
    const unsynced: number[] = []
    for (let i = 0; i < rawApic.length; i++) {
      unsynced.push(rawApic[i])
      if (rawApic[i] === 0xff) unsynced.push(0x00)
    }
    const tag = buildTag(3, unsynced, 0x80)
    const meta = parseId3v2(tag)
    expect(meta.coverMimeType).toBe('image/jpeg')
    expect(Array.from(meta.coverData ?? [])).toEqual(imgBytes)
  })

  it('returns empty object for non-ID3 or truncated buffers and extracts from File', async () => {
    expect(parseId3v2(new Uint8Array([0, 1, 2, 3]))).toEqual({})
    expect(parseId3v2(new TextEncoder().encode('RIFF....WAVE'))).toEqual({})

    const jpeg = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]
    const tag = buildTag(3, [
      ...buildTextFrameV23('TIT2', 'Demo Song'),
      ...buildApicFrameV23('', 3, '', jpeg),
    ])
    const fileBytes = new Uint8Array(tag.length + 12)
    fileBytes.set(tag)
    const file = new File([fileBytes], 'demo.mp3', { type: 'audio/mpeg' })

    const extracted = await extractAudioFileMetadata(file)
    expect(extracted.title).toBe('Demo Song')
    expect(extracted.coverMimeType).toBe('image/jpeg')
    expect(extracted.coverBlob?.size).toBe(jpeg.length)
  })
})
