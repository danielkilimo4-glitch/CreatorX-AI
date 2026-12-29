/** Pixel helpers for photo enhancement. No browser APIs, so they can be tested. */

/** Brightness and contrast (percent) that stretch the darkest and lightest 1% towards black and white. */
export function autoLevels(rgba: Uint8ClampedArray) {
  const hist = new Array(256).fill(0)
  for (let i = 0; i < rgba.length; i += 4) hist[Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2])]++
  const cut = rgba.length / 4 * 0.01
  const edge = (from: number, step: number) => { let seen = 0, v = from; while (v >= 0 && v <= 255 && (seen += hist[v]) <= cut) v += step; return v }
  const low = edge(0, 1), high = edge(255, -1)
  if (high - low < 16) return { brightness: 100, contrast: 100 }
  const contrast = Math.min(1.5, Math.max(1, 235 / (high - low)))
  const brightness = Math.min(1.3, Math.max(0.8, 127.5 / ((low + high) / 2)))
  return { brightness: Math.round(brightness * 100), contrast: Math.round(contrast * 100) }
}

/** A light 3×3 sharpen, returned as a new buffer. */
export function sharpen(src: Uint8ClampedArray, width: number, height: number, amount = 0.5) {
  const out = new Uint8ClampedArray(src), row = width * 4
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) for (let c = 0; c < 3; c++) {
    const i = y * row + x * 4 + c
    out[i] = src[i] * (1 + 4 * amount) - amount * (src[i - 4] + src[i + 4] + src[i - row] + src[i + row])
  }
  return out
}
