/** Ready-made starting points. Words in [brackets] are for the user to replace; nothing is invented. */
import type { Brand } from './brand'
import { logoBlob } from './brand'
import { addFile, createProject, saveData, saveVideo } from './db'
import { emptyDoc, type EditDoc, type Sticker } from './video/build'

export interface PosterTemplate { id: string; name: string; size: string; headline: string; subline: string; bg: string; textSize: number; textY: number }
export const POSTERS: PosterTemplate[] = [
  { id: 'sale', name: 'Big sale', size: 'Square post 1:1', headline: 'BIG SALE', subline: '[Discount] off this [day]. Order now', bg: '#b91c1c', textSize: 13, textY: 0.5 },
  { id: 'new', name: 'New arrival', size: 'Portrait 4:5', headline: 'NEW IN', subline: '[Product name] is here', bg: '#0f766e', textSize: 12, textY: 0.45 },
  { id: 'menu', name: 'Price list', size: 'Portrait 4:5', headline: 'PRICE LIST', subline: '[Item] KES [price]   [Item] KES [price]   [Item] KES [price]', bg: '#1f2937', textSize: 9, textY: 0.5 },
  { id: 'event', name: 'Event invite', size: 'Story or poster 9:16', headline: 'YOU’RE INVITED', subline: '[Event] on [date] at [place]', bg: '#4c1d95', textSize: 10, textY: 0.5 },
  { id: 'review', name: 'Customer review', size: 'Square post 1:1', headline: '“[Their words]”', subline: '[Customer name], shared with permission', bg: '#1e3a8a', textSize: 8, textY: 0.5 },
  { id: 'till', name: 'Lipa na M-Pesa', size: 'Portrait 4:5', headline: 'LIPA NA M-PESA', subline: 'Buy Goods · Till Number [your till]', bg: '#166534', textSize: 10, textY: 0.45 },
  { id: 'hiring', name: 'We are hiring', size: 'Square post 1:1', headline: 'WE’RE HIRING', subline: '[Role] in [town]. Apply by [date]', bg: '#854d0e', textSize: 11, textY: 0.5 },
]

const words = (text: string, y: number, start = 0, end = 600, size = 0.09): Omit<Sticker, 'id'> => ({ text, start, end, x: 0.5, y, size })
export interface VideoTemplate { id: string; name: string; hint: string; doc: Partial<EditDoc>; stickers: Omit<Sticker, 'id'>[] }
export const VIDEOS: VideoTemplate[] = [
  { id: 'promo', name: 'Product promo', hint: 'Show your product, end with how to order.', doc: { title: '[Product name]', textStyle: 'brand', look: 'vivid' }, stickers: [words('ORDER NOW 👇', 0.72, 3)] },
  { id: 'sale', name: 'Sale announcement', hint: 'Short and loud for TikTok, Reels and Status.', doc: { title: 'SALE THIS WEEK', textStyle: 'yellow', look: 'vivid' }, stickers: [words('🔥', 0.3, 0, 3, 0.16), words('[Discount] OFF', 0.62)] },
  { id: 'testimonial', name: 'Customer story', hint: 'A real customer talking. Add subtitles after.', doc: { title: 'What our customers say', textStyle: 'box', look: 'warm', captionMode: 'lines' }, stickers: [] },
  { id: 'tips', name: 'Three quick tips', hint: 'You talking to the camera, with pop-up captions.', doc: { title: '3 tips for [topic]', textStyle: 'yellow', captionMode: 'pop' }, stickers: [words('Follow for more ✨', 0.74, 8)] },
  { id: 'behind', name: 'Behind the scenes', hint: 'Show how you make or pack your product.', doc: { title: 'Behind the scenes', textStyle: 'outline', look: 'cinema' }, stickers: [] },
]

export const CAPTIONS = [
  { name: 'Launch post', kind: 'Instagram caption', text: 'It’s here! Meet [product] 🎉\n\n[One thing that makes it special]\n\nPrice: KES [price]\nOrder: [phone or link]' },
  { name: 'Weekend offer', kind: 'Facebook post', text: 'Weekend offer 🛒\n\n[What you get] for KES [price], until [date].\n\nSend us a message to order.' },
  { name: 'Reply to a price question', kind: 'Email', text: 'Subject: Price for [product]\n\nHello [name],\n\nThank you for asking. [Product] is KES [price]. Delivery to [place] is KES [fee].\n\nWould you like me to reserve one for you?\n\nRegards,' },
  { name: 'TikTok script', kind: 'TikTok script', text: 'HOOK: Stop scrolling if you [problem].\n\nSHOW: [Product] solving it.\n\nPROOF: [Something true you can show].\n\nCALL TO ACTION: Comment “YES” and I’ll send the price.' },
]

const lastUsed = (type: string, id: string) => { try { localStorage.setItem(`creatorx.last.${type}`, id) } catch { /* storage blocked */ } }
const contact = (b: Brand) => [b.name, b.phone].filter(Boolean).join(' · ')

/** Each of these makes a new project and returns the address to open. */
export async function makePoster(t: PosterTemplate, brand: Brand) {
  const p = await createProject(t.name, 'image')
  await saveData(p.id, 'image', {
    imageId: '', size: t.size, fit: 'fill', x: 0.5, y: 0.5, rotate: 0, brightness: 100, contrast: 100, saturate: 100, gray: false,
    bg: brand.name || brand.logo ? brand.color : t.bg, color: brand.name || brand.logo ? brand.text : '#ffffff',
    headline: t.headline, subline: t.subline, textSize: t.textSize, textY: t.textY, footer: contact(brand), logo: !!brand.logo,
  })
  lastUsed('image', p.id)
  return '#/image'
}

export async function makeVideo(t: VideoTemplate, brand: Brand) {
  const p = await createProject(t.name, 'video')
  const stickers = [...t.stickers, ...(contact(brand) ? [words(contact(brand), 0.93, 0, 600, 0.045)] : [])]
  const doc: EditDoc = { ...emptyDoc(), ...t.doc, stickers: stickers.map((s, i) => ({ ...s, id: `t${i}` })) }
  if (brand.logo) doc.logoId = (await addFile(p.id, new File([await logoBlob(brand.logo)], 'brand-logo.png', { type: 'image/png' }))).id
  await saveVideo(p.id, doc)
  return `#/video/${p.id}`
}

export async function makeCaption(t: (typeof CAPTIONS)[number], brand: Brand) {
  const p = await createProject(t.name, 'writing')
  const sign = contact(brand)
  await saveData(p.id, 'writing', { kind: t.kind, topic: t.name, platform: '', audience: '', tone: 'Friendly', language: 'English', length: 'Short', text: sign ? `${t.text}\n\n${sign}` : t.text })
  lastUsed('writing', p.id)
  return '#/writing'
}
