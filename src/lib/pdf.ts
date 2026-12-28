import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib'

/** The built-in PDF fonts cover Latin text (English, Kiswahili). Other characters, such as emoji, are dropped. */
export function latin(text: string, font: PDFFont) {
  const supported = new Set(font.getCharacterSet())
  return Array.from(text.replace(/\t/g, '  ')).filter(c => c === '\n' || supported.has(c.codePointAt(0)!)).join('')
}

export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  return text.split('\n').flatMap(paragraph => {
    const lines: string[] = []
    let current = ''
    for (let word of paragraph.split(' ')) {
      while (font.widthOfTextAtSize(word, size) > width) {
        let cut = word.length - 1
        while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > width) cut--
        if (current) lines.push(current)
        lines.push(word.slice(0, cut)); word = word.slice(cut); current = ''
      }
      const next = current ? `${current} ${word}` : word
      if (font.widthOfTextAtSize(next, size) > width) { lines.push(current); current = word } else current = next
    }
    return [...lines, current]
  })
}

export interface Block { text: string; size?: number; bold?: boolean; right?: string; gap?: number }

export async function makePdf(blocks: Block[]) {
  const doc = await PDFDocument.create()
  const regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const [W, H, M] = [595.28, 841.89, 50]
  let page = doc.addPage([W, H]), y = H - M
  for (const b of blocks) {
    const font = b.bold ? bold : regular, size = b.size ?? 11
    const rightText = b.right ? latin(b.right, font) : ''
    const width = W - M * 2 - (rightText ? font.widthOfTextAtSize(rightText, size) + 16 : 0)
    wrap(latin(b.text, font), font, size, width).forEach((line, i) => {
      if (y < M + size) { page = doc.addPage([W, H]); y = H - M }
      y -= size * 1.4
      page.drawText(line, { x: M, y, size, font, color: rgb(0.08, 0.09, 0.15) })
      if (i === 0 && rightText) page.drawText(rightText, { x: W - M - font.widthOfTextAtSize(rightText, size), y, size, font })
    })
    y -= b.gap ?? 0
  }
  return new Blob([await doc.save() as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}
