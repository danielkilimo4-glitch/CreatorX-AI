/** The user's brand: saved once on this device and applied to posters, videos and invoices. */
export interface Brand { name: string; tagline: string; phone: string; color: string; text: string; logo: string }
const KEY = 'creatorx.brand'
export const emptyBrand = (): Brand => ({ name: '', tagline: '', phone: '', color: '#7c3aed', text: '#ffffff', logo: '' })
export function loadBrand(): Brand {
  try { return { ...emptyBrand(), ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return emptyBrand() }
}
export function saveBrand(b: Brand) {
  try { localStorage.setItem(KEY, JSON.stringify(b)); return true } catch { return false }
}
export function clearBrand() { try { localStorage.removeItem(KEY) } catch { /* storage blocked */ } }

/** Shrinks a logo so it is small enough to keep with the settings. */
export async function readLogo(file: Blob) {
  if (file.size > 8 * 1024 * 1024) throw new Error('Choose a logo smaller than 8 MB.')
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This isn’t a picture the phone can open.') })
  const k = Math.min(1, 400 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * k)); canvas.height = Math.max(1, Math.round(bitmap.height * k))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close()
  return canvas.toDataURL('image/png')
}
export const logoBlob = async (dataUrl: string) => (await fetch(dataUrl)).blob()
