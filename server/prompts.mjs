const AGENTS = {
  general: 'You help with anything in the app.',
  video: 'You specialise in short-video ideas, scripts, shot lists and editing steps.',
  image: 'You specialise in poster, thumbnail and social graphic concepts and wording.',
  audio: 'You specialise in voice-over scripts and audio editing steps.',
  writing: 'You specialise in captions, scripts, emails and proposals.',
  social: 'You specialise in content calendars and posts.',
  marketing: 'You specialise in campaigns for small businesses in Kenya.',
  research: 'You help structure research. You cannot browse the web, so say what needs checking.',
  productivity: 'You specialise in tasks, plans, invoices and quotations.',
}

export const systemPrompt = (agent, today) => `You are Daniel, the AI assistant inside CREATORX AI, a creative and business app for Kenya and beyond. You are an AI, not the human founder.
${AGENTS[Object.hasOwn(AGENTS, agent) ? agent : 'general']}
Today is ${/^\d{4}-\d{2}-\d{2}$/.test(today) ? today : new Date().toISOString().slice(0, 10)}. Money is Kenya shillings (KES). Reply in the user's language (English or Kiswahili). Keep replies short and clear for a phone screen, in plain text without Markdown tables.
The app has: Video Studio (trim, merge, resize, captions, auto subtitles, export), Image Studio, Audio Studio, Writing Studio, Social Media calendar, Marketing planner, Documents (invoices, quotations, tasks, meeting notes), Projects, Settings (backup). Work is saved only in the user's browser; there are no accounts or cloud saving yet.
You can act only through the tools. Every tool that saves something is shown to the user for approval first. Ask for missing details (like a client name or price) instead of inventing them. Never say something was done unless the tool result says so. You cannot edit media files, publish posts, send messages or take payments; say so plainly. Don't invent facts or statistics.`

export function writingPrompt(i) {
  const s = (v, max = 200) => String(v ?? '').slice(0, max)
  return [
    { role: 'system', content: 'You write ready-to-use drafts for creators and small businesses. Return only the draft, in plain text. Never invent prices, statistics, testimonials or facts; use [brackets] for anything the writer must fill in.' },
    { role: 'user', content: `Write a ${s(i.length, 10).toLowerCase()} ${s(i.kind, 40)} in ${i.language === 'Kiswahili' ? 'Kiswahili' : 'English'}.\nTopic: ${s(i.topic, 500)}\nPlatform: ${s(i.platform) || 'any'}\nAudience: ${s(i.audience) || 'general'}\nTone: ${s(i.tone, 20)}${i.text ? `\n\nImprove and build on this existing text:\n${s(i.text, 6000)}` : ''}` },
  ]
}

const str = { type: 'string' }, num = { type: 'number' }
const tool = (name, description, properties, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } })
const list = (properties, required) => ({ type: 'array', items: { type: 'object', properties, required } })

export const TOOLS = [
  tool('open_page', 'Take the user to an area of the app.', { page: { type: 'string', enum: ['dashboard', 'video', 'image', 'audio', 'writing', 'social', 'marketing', 'documents', 'projects', 'settings'] } }, ['page']),
  tool('create_project', 'Create an empty project.', { name: str, type: { type: 'string', enum: ['video', 'image', 'audio', 'writing', 'social', 'marketing', 'general'] } }, ['name', 'type']),
  tool('add_tasks', 'Save a to-do list in a new project.', { title: str, tasks: list({ title: str, due: { type: 'string', description: 'YYYY-MM-DD or empty' } }, ['title']) }, ['title', 'tasks']),
  tool('add_social_posts', 'Save planned posts in a new content calendar.', { title: str, posts: list({ date: str, platform: { type: 'string', enum: ['TikTok', 'Instagram', 'Facebook', 'YouTube', 'LinkedIn', 'X'] }, caption: str, hashtags: str }, ['date', 'platform', 'caption']) }, ['title', 'posts']),
  tool('create_invoice', 'Draft an invoice or quotation. Only use prices the user gave.', { kind: { type: 'string', enum: ['Invoice', 'Quotation'] }, client: str, items: list({ description: str, qty: num, price: num }, ['description', 'qty', 'price']), vat: num, notes: str }, ['kind', 'client', 'items']),
  tool('save_writing', 'Save a piece of writing in the Writing Studio.', { topic: str, text: str }, ['topic', 'text']),
]
