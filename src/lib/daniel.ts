/** What Daniel is allowed to do in the app, and the no-AI fallback. */
import { createProject, listProjects, saveData, uid, type ProjectType } from './db'
import { PLATFORMS, money, today, totals, type Invoice, type Post } from './business'
import { loadSettings } from './settings'
import { matchTools } from './intent'
import { MODULES } from './modules'
import type { ToolCall } from './ai'

const PAGES = ['dashboard', 'video', 'image', 'audio', 'writing', 'social', 'marketing', 'documents', 'projects', 'library', 'settings', 'templates', 'brand', 'links', 'pro', 'sales', 'tools', 'replies']
const TYPES: ProjectType[] = ['video', 'image', 'audio', 'writing', 'social', 'marketing', 'general']

export interface Action { call: ToolCall; title: string; detail: string; needsApproval: boolean; run: () => Promise<{ result: string; link?: string }> }

const text = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const rows = (v: unknown) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object').slice(0, 30) as Record<string, unknown>[] : [])
const date = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(text(v)) ? text(v) : '')
const amount = (v: unknown) => Math.min(1e9, Math.max(0, Number(v) || 0))

async function save(name: string, type: ProjectType, key?: string, value?: unknown) {
  const p = await createProject(name, type)
  if (key) await saveData(p.id, key, value)
  // Studios open the last project of their type, so point them at this one.
  try { localStorage.setItem(`creatorx.last.${type}`, p.id) } catch { /* storage blocked */ }
  // A studio that is already on screen should show it too.
  window.dispatchEvent(new CustomEvent('creatorx:saved', { detail: { id: p.id, type } }))
  return p
}

/** Turns a tool call from the model into a checked action. Returns a message if the call is unusable. */
export function toAction(call: ToolCall): Action | string {
  let a: Record<string, unknown>
  try { a = JSON.parse(call.function.arguments || '{}') ?? {} } catch { return 'The arguments were not valid.' }
  const make = (title: string, detail: string, run: Action['run'], needsApproval = true): Action => ({ call, title, detail, run, needsApproval })
  switch (call.function.name) {
    case 'open_page': {
      const page = text(a.page)
      if (!PAGES.includes(page)) return 'There is no such page.'
      return make(`Open ${page}`, '', async () => ({ result: `Offered a link to ${page}.`, link: `#/${page}` }), false)
    }
    case 'find_work': {
      const query = text(a.query, 80).toLowerCase()
      return make('Share your project names with Daniel', 'The names and types of up to 15 projects will be sent to the AI.', async () => {
        const found = (await listProjects()).filter(p => p.name.toLowerCase().includes(query)).slice(0, 15)
        return { result: found.length ? found.map(p => `${p.name} (${p.type})`).join('; ') : 'No matching projects.', link: '#/projects' }
      })
    }
    case 'create_poster': {
      const headline = text(a.headline, 120), subline = text(a.subline, 200)
      if (!headline) return 'A headline is required.'
      const hex = (v: unknown, or: string) => (/^#[0-9a-f]{6}$/i.test(text(v)) ? text(v) : or)
      const size = ['Square post 1:1', 'Portrait 4:5', 'Story or poster 9:16', 'YouTube thumbnail'].find(s => s === a.size) ?? 'Square post 1:1'
      const design = { imageId: '', size, fit: 'fill', x: 0.5, y: 0.5, rotate: 0, brightness: 100, contrast: 100, saturate: 100, gray: false, bg: hex(a.background, '#4c1d95'), headline, subline, color: hex(a.color, '#ffffff'), textSize: 8, textY: 0.5 }
      return make('Design a poster', [headline, subline, size].filter(Boolean).join('\n'), async () => {
        await save(headline, 'image', 'image', design)
        return { result: 'Poster saved. Open Image Studio to add a photo and download it.', link: '#/image' }
      })
    }
    case 'create_project': {
      const name = text(a.name, 80), type = TYPES.find(t => t === a.type)
      if (!name || !type) return 'A name and a valid type are required.'
      return make('Create a project', `${name} (${type})`, async () => {
        const p = await save(name, type)
        return { result: `Created project "${p.name}".`, link: type === 'video' ? `#/video/${p.id}` : `#/projects/${p.id}` }
      })
    }
    case 'add_tasks': {
      const list = rows(a.tasks).map(t => ({ id: uid(), title: text(t.title, 200), due: date(t.due), done: false })).filter(t => t.title)
      if (!list.length) return 'No tasks were given.'
      return make(`Save ${list.length} task(s)`, list.map(t => `• ${t.title}${t.due ? ` (${t.due})` : ''}`).join('\n'), async () => {
        const p = await save(text(a.title, 80) || 'Tasks', 'general', 'tasks', list)
        return { result: `Saved in "${p.name}". Open Documents, then Tasks.`, link: '#/documents' }
      })
    }
    case 'add_social_posts': {
      const posts: Post[] = rows(a.posts).map(x => ({ id: uid(), date: date(x.date) || today(), platform: PLATFORMS.includes(text(x.platform)) ? text(x.platform) : 'Instagram', caption: text(x.caption, 2200), hashtags: text(x.hashtags, 500), status: 'Draft' as const })).filter(x => x.caption)
      if (!posts.length) return 'No posts were given.'
      return make(`Add ${posts.length} post(s) to a calendar`, posts.map(x => `• ${x.date} ${x.platform}: ${x.caption}`).join('\n'), async () => {
        const p = await save(text(a.title, 80) || 'Content calendar', 'social', 'posts', posts)
        return { result: `Saved as drafts in "${p.name}". Nothing was published.`, link: '#/social' }
      })
    }
    case 'create_invoice': {
      const items = rows(a.items).map(i => ({ description: text(i.description, 200), qty: amount(i.qty) || 1, price: amount(i.price) })).filter(i => i.description)
      if (!items.length) return 'At least one item is required.'
      const inv: Invoice = { kind: a.kind === 'Quotation' ? 'Quotation' : 'Invoice', number: '001', date: today(), from: loadSettings().business, client: text(a.client, 120), items, vat: Math.min(100, amount(a.vat)), notes: text(a.notes, 1000) }
      const detail = [`For: ${inv.client || '(no client)'}`, ...items.map(i => `• ${i.description}: ${i.qty} × ${money(i.price)}`), `Total: ${money(totals(items, inv.vat).total)}`].join('\n')
      return make(`Draft ${inv.kind.toLowerCase()}`, detail, async () => {
        const p = await save(`${inv.kind} ${inv.client}`.trim(), 'general', 'invoice', inv)
        return { result: `Saved in "${p.name}". Check it in Documents before sending.`, link: '#/documents' }
      })
    }
    case 'save_writing': {
      const body = text(a.text, 20000), topic = text(a.topic, 80) || 'Draft'
      if (!body) return 'There was no text to save.'
      return make('Save writing', body, async () => {
        const p = await save(topic, 'writing', 'writing', { kind: 'Instagram caption', topic, platform: '', audience: '', tone: 'Friendly', language: loadSettings().language, length: 'Short', text: body })
        return { result: `Saved in "${p.name}".`, link: '#/writing' }
      })
    }
    default: return 'That tool does not exist.'
  }
}

/** Used when AI is unavailable. Fixed rules only; the chat says so. */
export function basicReply(input: string): { text: string; links: { label: string; href: string }[] } {
  const link = (path: string) => ({ label: `Open ${MODULES.find(m => m.path === path)!.label}`, href: `#${path}` })
  if (/back ?up|restore|lost|delete|privacy/i.test(input)) return { text: 'Your work is kept in this browser. In Settings you can download a backup, restore it or delete everything.', links: [link('/settings')] }
  if (/price|cost|pay|plan|free/i.test(input)) return { text: 'The tools are free to use now. Paid plans aren’t active and nothing here takes payment.', links: [] }
  const found = matchTools(input)
  return found.length
    ? { text: 'These tools look right for that:', links: found.map(link) }
    : { text: 'I can point you to the right tool. Try “make a video”, “write a caption” or “create an invoice”.', links: [link('/dashboard')] }
}
