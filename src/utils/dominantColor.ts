export interface RgbColor {
  r: number
  g: number
  b: number
}

export const DEFAULT_DARK_AMBIENT_RGB: RgbColor = { r: 56, g: 189, b: 248 }
export const DEFAULT_LIGHT_AMBIENT_RGB: RgbColor = { r: 2, g: 132, b: 199 }

const SAMPLE_SIZE = 32
const colorCache = new Map<string, RgbColor>()

export function formatRgbTriplet(color: RgbColor): string {
  return `${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}`
}

export function parseRgbTriplet(value: string, fallback: RgbColor): RgbColor {
  const parts = value
    .split(',')
    .map((part) => Number.parseFloat(part.trim()))

  if (
    parts.length !== 3 ||
    parts.some((channel) => !Number.isFinite(channel))
  ) {
    return fallback
  }

  return {
    r: Math.max(0, Math.min(255, parts[0])),
    g: Math.max(0, Math.min(255, parts[1])),
    b: Math.max(0, Math.min(255, parts[2])),
  }
}

export function isExternalHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255

  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min
  const l = (max + min) / 2

  if (delta === 0) {
    return [0, 0, l]
  }

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let h: number
  if (max === rn) {
    h = (gn - bn) / delta + (gn < bn ? 6 : 0)
  } else if (max === gn) {
    h = (bn - rn) / delta + 2
  } else {
    h = (rn - gn) / delta + 4
  }

  return [h / 6, s, l]
}

function hueToRgb(p: number, q: number, t: number): number {
  let nt = t
  if (nt < 0) nt += 1
  if (nt > 1) nt -= 1
  if (nt < 1 / 6) return p + (q - p) * 6 * nt
  if (nt < 1 / 2) return q
  if (nt < 2 / 3) return p + (q - p) * (2 / 3 - nt) * 6
  return p
}

function hslToRgb(h: number, s: number, l: number): RgbColor {
  if (s === 0) {
    const value = Math.round(l * 255)
    return { r: value, g: value, b: value }
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q

  return {
    r: Math.round(hueToRgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hueToRgb(p, q, h) * 255),
    b: Math.round(hueToRgb(p, q, h - 1 / 3) * 255),
  }
}

export function refineAccentColor(raw: RgbColor, fallback: RgbColor): RgbColor {
  const [h, s, l] = rgbToHsl(raw.r, raw.g, raw.b)

  // If the resulting average is almost completely desaturated/dark, use neutral fallback.
  if (s < 0.06 && l < 0.22) {
    return fallback
  }

  // Warm hues (amber/gold/orange) easily collapse into muddy brown when dark or muted;
  // lift minimum saturation and lightness slightly so the ambient glow stays vivid.
  const isWarmGoldRange = h >= 0.05 && h <= 0.16
  const minS = isWarmGoldRange ? 0.5 : 0.42
  const minL = isWarmGoldRange && l < 0.42 ? 0.56 : l < 0.35 ? 0.54 : 0.48

  const balancedS =
    s < 0.08 ? Math.min(s, 0.08) : Math.max(minS, Math.min(0.84, s * 1.22))
  const balancedL = Math.max(minL, Math.min(0.68, l < 0.45 ? l + 0.16 : l))
  return hslToRgb(h, balancedS, balancedL)
}

function sampleImageColor(img: HTMLImageElement, fallback: RgbColor): RgbColor {
  const canvas = document.createElement('canvas')
  canvas.width = SAMPLE_SIZE
  canvas.height = SAMPLE_SIZE

  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return fallback

  ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)

  let pixels: Uint8ClampedArray
  try {
    pixels = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data
  } catch {
    // Tainted canvas (CORS blocked) — fall back silently.
    return fallback
  }

  let weightedR = 0
  let weightedG = 0
  let weightedB = 0
  let totalWeight = 0

  let plainR = 0
  let plainG = 0
  let plainB = 0
  let plainCount = 0

  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3]
    if (a < 128) continue

    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]

    plainR += r
    plainG += g
    plainB += b
    plainCount += 1

    const [, s, l] = rgbToHsl(r, g, b)

    // Skip tones that are too dark, washed out, or almost neutral gray.
    if (l < 0.14 || l > 0.88 || s < 0.14) continue

    const lightnessWeight = 1 - Math.abs(l - 0.52) * 1.6
    const weight = Math.max(0.05, s * s * Math.max(0.1, lightnessWeight))

    weightedR += r * weight
    weightedG += g * weight
    weightedB += b * weight
    totalWeight += weight
  }

  if (totalWeight > 0.5) {
    return refineAccentColor(
      {
        r: weightedR / totalWeight,
        g: weightedG / totalWeight,
        b: weightedB / totalWeight,
      },
      fallback,
    )
  }

  if (plainCount > 0) {
    return refineAccentColor(
      {
        r: plainR / plainCount,
        g: plainG / plainCount,
        b: plainB / plainCount,
      },
      fallback,
    )
  }

  return fallback
}

/**
 * Extracts a balanced dominant RGB color from a cover image using a 32x32
 * offscreen canvas. Uses crossOrigin="anonymous" for external images and
 * falls back silently on CORS or loading errors.
 */
export function extractDominantColor(
  imageUrl: string | null,
  fallback: RgbColor = DEFAULT_DARK_AMBIENT_RGB,
): Promise<RgbColor> {
  if (!imageUrl) {
    return Promise.resolve(fallback)
  }

  const cached = colorCache.get(imageUrl)
  if (cached) {
    return Promise.resolve(cached)
  }

  return new Promise((resolve) => {
    const img = new Image()

    if (isExternalHttpUrl(imageUrl)) {
      img.crossOrigin = 'anonymous'
    }

    const cleanup = () => {
      img.onload = null
      img.onerror = null
    }

    img.onload = () => {
      cleanup()
      try {
        const extracted = sampleImageColor(img, fallback)
        if (colorCache.size > 40) {
          colorCache.clear()
        }
        colorCache.set(imageUrl, extracted)
        resolve(extracted)
      } catch {
        resolve(fallback)
      }
    }

    img.onerror = () => {
      cleanup()
      resolve(fallback)
    }

    img.src = imageUrl
  })
}
