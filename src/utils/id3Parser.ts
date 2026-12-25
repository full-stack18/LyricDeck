export interface ParsedId3Metadata {
  title?: string
  artist?: string
  album?: string
  coverData?: Uint8Array
  coverMimeType?: string
}

export interface AudioFileMetadata {
  title?: string
  artist?: string
  album?: string
  coverBlob?: Blob
  coverMimeType?: string
}

const ID3_HEADER_SIZE = 10
/** Upper cap when reading an ID3 tag from a File so corrupt headers never exhaust memory. */
const MAX_ID3_TAG_BYTES = 16 * 1024 * 1024
const FRONT_COVER_PICTURE_TYPE = 3

function readSynchsafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  )
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  )
}

function readUint24BE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2]
  )
}

function removeUnsynchronization(data: Uint8Array): Uint8Array {
  const out: number[] = []
  for (let i = 0; i < data.length; i++) {
    out.push(data[i])
    if (data[i] === 0xff && i + 1 < data.length && data[i + 1] === 0x00) {
      i += 1
    }
  }
  return new Uint8Array(out)
}

function decodeLatin1(bytes: Uint8Array): string {
  let result = ''
  for (let i = 0; i < bytes.length; i++) {
    result += String.fromCharCode(bytes[i])
  }
  return result
}

function decodeUtf16WithBom(bytes: Uint8Array): string {
  if (bytes.length === 0) return ''
  try {
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2))
    }
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2))
    }
    return new TextDecoder('utf-16le').decode(bytes)
  } catch {
    return decodeLatin1(bytes)
  }
}

function decodeEncodedText(bytes: Uint8Array, encoding: number): string {
  if (bytes.length === 0) return ''
  let decoded = ''
  try {
    if (encoding === 0) {
      decoded = decodeLatin1(bytes)
    } else if (encoding === 1) {
      decoded = decodeUtf16WithBom(bytes)
    } else if (encoding === 2) {
      decoded = new TextDecoder('utf-16be').decode(bytes)
    } else if (encoding === 3) {
      decoded = new TextDecoder('utf-8').decode(bytes)
    } else {
      decoded = decodeLatin1(bytes)
    }
  } catch {
    decoded = decodeLatin1(bytes)
  }

  return decoded.replace(/\0/g, '').replace(/^\uFEFF+/, '').trim()
}

function findTerminatorEnd(
  bytes: Uint8Array,
  start: number,
  isDoubleByte: boolean,
): { textEnd: number; nextStart: number } {
  if (isDoubleByte) {
    for (let i = start; i + 1 < bytes.length; i += 2) {
      if (bytes[i] === 0x00 && bytes[i + 1] === 0x00) {
        return { textEnd: i, nextStart: i + 2 }
      }
    }
    return { textEnd: bytes.length, nextStart: bytes.length }
  }

  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] === 0x00) {
      return { textEnd: i, nextStart: i + 1 }
    }
  }
  return { textEnd: bytes.length, nextStart: bytes.length }
}

function sniffImageMimeType(data: Uint8Array): string | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47
  ) {
    return 'image/png'
  }
  if (
    data.length >= 12 &&
    data[0] === 0x52 &&
    data[1] === 0x49 &&
    data[2] === 0x46 &&
    data[3] === 0x46 &&
    data[8] === 0x57 &&
    data[9] === 0x45 &&
    data[10] === 0x42 &&
    data[11] === 0x50
  ) {
    return 'image/webp'
  }
  if (
    data.length >= 6 &&
    data[0] === 0x47 &&
    data[1] === 0x49 &&
    data[2] === 0x46
  ) {
    return 'image/gif'
  }
  return null
}

function normalizeMimeType(
  rawMime: string,
  imageData: Uint8Array,
): string | null {
  const lowered = rawMime.trim().toLowerCase()
  if (lowered === '-->') {
    // External URI reference, not embedded binary image data.
    return null
  }
  if (lowered === 'image/jpg' || lowered === 'jpg' || lowered === 'jpeg') {
    return 'image/jpeg'
  }
  if (lowered === 'png') {
    return 'image/png'
  }
  if (lowered === 'webp') {
    return 'image/webp'
  }
  if (lowered.startsWith('image/')) {
    return lowered
  }
  return sniffImageMimeType(imageData)
}

interface ParsedPicture {
  pictureType: number
  mimeType: string
  data: Uint8Array
}

function parseApicFrame(frameData: Uint8Array): ParsedPicture | null {
  if (frameData.length < 4) return null
  const encoding = frameData[0]
  const mimeRange = findTerminatorEnd(frameData, 1, false)
  if (mimeRange.nextStart >= frameData.length) return null

  const rawMime = decodeLatin1(frameData.subarray(1, mimeRange.textEnd))
  const pictureType = frameData[mimeRange.nextStart]
  const descStart = mimeRange.nextStart + 1
  if (descStart >= frameData.length) return null

  const isDoubleByte = encoding === 1 || encoding === 2
  const descRange = findTerminatorEnd(frameData, descStart, isDoubleByte)
  if (descRange.nextStart >= frameData.length) return null

  const imageData = frameData.subarray(descRange.nextStart)
  if (imageData.length === 0) return null

  const mimeType = normalizeMimeType(rawMime, imageData)
  if (!mimeType) return null

  return {
    pictureType,
    mimeType,
    data: imageData.slice(),
  }
}

function parsePicFrameV22(frameData: Uint8Array): ParsedPicture | null {
  if (frameData.length < 6) return null
  const encoding = frameData[0]
  const format = decodeLatin1(frameData.subarray(1, 4))
  const pictureType = frameData[4]
  const isDoubleByte = encoding === 1 || encoding === 2
  const descRange = findTerminatorEnd(frameData, 5, isDoubleByte)
  if (descRange.nextStart >= frameData.length) return null

  const imageData = frameData.subarray(descRange.nextStart)
  if (imageData.length === 0) return null

  const mimeType = normalizeMimeType(format, imageData)
  if (!mimeType) return null

  return {
    pictureType,
    mimeType,
    data: imageData.slice(),
  }
}

function parseTextFrame(frameData: Uint8Array): string {
  if (frameData.length < 2) return ''
  const encoding = frameData[0]
  return decodeEncodedText(frameData.subarray(1), encoding)
}

/**
 * Parses ID3v2.2, ID3v2.3, and ID3v2.4 metadata tags (title, artist, album,
 * and embedded APIC/PIC cover artwork) from raw audio bytes without any
 * external dependency.
 */
export function parseId3v2(input: ArrayBuffer | Uint8Array): ParsedId3Metadata {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length < ID3_HEADER_SIZE) return {}

  // Check "ID3" magic signature
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return {}
  }

  const majorVersion = bytes[3]
  if (majorVersion < 2 || majorVersion > 4) return {}

  const headerFlags = bytes[5]
  const tagHasUnsync = (headerFlags & 0x80) !== 0
  const hasExtendedHeader = (headerFlags & 0x40) !== 0

  // Validate synchsafe tag size bytes
  if (
    (bytes[6] & 0x80) !== 0 ||
    (bytes[7] & 0x80) !== 0 ||
    (bytes[8] & 0x80) !== 0 ||
    (bytes[9] & 0x80) !== 0
  ) {
    return {}
  }

  const tagSize = readSynchsafeInt(bytes, 6)
  if (tagSize <= 0) return {}

  const tagEnd = Math.min(bytes.length, ID3_HEADER_SIZE + tagSize)
  let body = bytes.subarray(ID3_HEADER_SIZE, tagEnd)

  if (tagHasUnsync && majorVersion < 4) {
    body = removeUnsynchronization(body)
  }

  let offset = 0

  if (hasExtendedHeader && majorVersion >= 3 && body.length >= 4) {
    const extSize =
      majorVersion === 4
        ? readSynchsafeInt(body, 0)
        : readUint32BE(body, 0) + 4
    if (extSize > 0 && extSize <= body.length) {
      offset = extSize
    } else {
      return {}
    }
  }

  const result: ParsedId3Metadata = {}
  let bestPicture: ParsedPicture | null = null

  const considerPicture = (picture: ParsedPicture | null) => {
    if (!picture) return
    if (
      !bestPicture ||
      (picture.pictureType === FRONT_COVER_PICTURE_TYPE &&
        bestPicture.pictureType !== FRONT_COVER_PICTURE_TYPE)
    ) {
      bestPicture = picture
    }
  }

  if (majorVersion === 2) {
    while (offset + 6 <= body.length) {
      const id = decodeLatin1(body.subarray(offset, offset + 3))
      if (!/^[A-Z0-9]{3}$/.test(id)) break
      const size = readUint24BE(body, offset + 3)
      offset += 6
      if (size <= 0 || offset + size > body.length) break

      const frameData = body.subarray(offset, offset + size)
      offset += size

      if (id === 'TT2' && !result.title) {
        const value = parseTextFrame(frameData)
        if (value) result.title = value
      } else if (id === 'TP1' && !result.artist) {
        const value = parseTextFrame(frameData)
        if (value) result.artist = value
      } else if (id === 'TAL' && !result.album) {
        const value = parseTextFrame(frameData)
        if (value) result.album = value
      } else if (id === 'PIC') {
        considerPicture(parsePicFrameV22(frameData))
      }
    }
  } else {
    while (offset + 10 <= body.length) {
      const id = decodeLatin1(body.subarray(offset, offset + 4))
      if (!/^[A-Z0-9]{4}$/.test(id)) break

      const size =
        majorVersion === 4
          ? readSynchsafeInt(body, offset + 4)
          : readUint32BE(body, offset + 4)
      const formatFlags = body[offset + 9]
      offset += 10

      if (size <= 0 || offset + size > body.length) break

      let frameData = body.subarray(offset, offset + size)
      offset += size

      if (majorVersion === 4) {
        const hasDataLengthIndicator = (formatFlags & 0x01) !== 0
        const frameHasUnsync = (formatFlags & 0x02) !== 0 || tagHasUnsync
        if (hasDataLengthIndicator) {
          if (frameData.length <= 4) continue
          frameData = frameData.subarray(4)
        }
        if (frameHasUnsync) {
          frameData = removeUnsynchronization(frameData)
        }
      }

      if (id === 'TIT2' && !result.title) {
        const value = parseTextFrame(frameData)
        if (value) result.title = value
      } else if (id === 'TPE1' && !result.artist) {
        const value = parseTextFrame(frameData)
        if (value) result.artist = value
      } else if (id === 'TALB' && !result.album) {
        const value = parseTextFrame(frameData)
        if (value) result.album = value
      } else if (id === 'APIC') {
        considerPicture(parseApicFrame(frameData))
      }
    }
  }

  if (bestPicture) {
    const pic = bestPicture as ParsedPicture
    result.coverData = pic.data
    result.coverMimeType = pic.mimeType
  }

  return result
}

/**
 * Efficiently reads only the ID3v2 header slice of a local audio File and
 * returns extracted metadata plus an optional Blob for embedded cover artwork.
 */
export async function extractAudioFileMetadata(
  file: File,
): Promise<AudioFileMetadata> {
  try {
    if (file.size < ID3_HEADER_SIZE) return {}
    const headerBuffer = await file.slice(0, ID3_HEADER_SIZE).arrayBuffer()
    const headerBytes = new Uint8Array(headerBuffer)

    if (
      headerBytes[0] !== 0x49 ||
      headerBytes[1] !== 0x44 ||
      headerBytes[2] !== 0x33
    ) {
      return {}
    }

    const majorVersion = headerBytes[3]
    if (majorVersion < 2 || majorVersion > 4) return {}

    if (
      (headerBytes[6] & 0x80) !== 0 ||
      (headerBytes[7] & 0x80) !== 0 ||
      (headerBytes[8] & 0x80) !== 0 ||
      (headerBytes[9] & 0x80) !== 0
    ) {
      return {}
    }

    const tagSize = readSynchsafeInt(headerBytes, 6)
    if (tagSize <= 0) return {}

    const bytesToRead = Math.min(
      file.size,
      ID3_HEADER_SIZE + Math.min(tagSize, MAX_ID3_TAG_BYTES),
    )
    const tagBuffer = await file.slice(0, bytesToRead).arrayBuffer()
    const parsed = parseId3v2(tagBuffer)

    const output: AudioFileMetadata = {}
    if (parsed.title) output.title = parsed.title
    if (parsed.artist) output.artist = parsed.artist
    if (parsed.album) output.album = parsed.album
    if (parsed.coverData && parsed.coverMimeType) {
      const safeBytes = new Uint8Array(parsed.coverData.byteLength)
      safeBytes.set(parsed.coverData)
      output.coverBlob = new Blob([safeBytes], { type: parsed.coverMimeType })
      output.coverMimeType = parsed.coverMimeType
    }

    return output
  } catch {
    return {}
  }
}
