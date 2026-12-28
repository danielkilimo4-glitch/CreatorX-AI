/** Matches a plain-language request to a tool by keywords. This is a shortcut, not AI. */
const RULES: [string, RegExp][] = [
  ['/documents', /invoice|quot|receipt|task|to-?do|meeting|minutes|ankara/i],
  ['/video', /video|reel|clip|short|tiktok|youtube|trim|subtitle|footage/i],
  ['/audio', /audio|sound|music|podcast|mp3|\bvoice|noise|sauti/i],
  ['/marketing', /campaign|advert|\bad\b|marketing|promot|customer|tangazo/i],
  ['/image', /image|photo|picture|poster|thumbnail|flyer|graphic|picha/i],
  ['/social', /calendar|schedule|post|social|hashtag|instagram|facebook|linkedin/i],
  ['/writing', /write|script|caption|blog|email|proposal|story|description|andika/i],
]
export const matchTools = (request: string) => RULES.filter(([, r]) => r.test(request)).map(([path]) => path).slice(0, 3)
