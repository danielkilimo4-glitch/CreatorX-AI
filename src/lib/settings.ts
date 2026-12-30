export interface Settings { displayName: string; business: string; language: 'English' | 'Kiswahili'; calm: boolean; ui: 'en' | 'sw' }
const DEFAULTS: Settings = { displayName: '', business: '', language: 'English', calm: false, ui: 'en' }
const KEY = 'creatorx.settings'

export function loadSettings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return DEFAULTS }
}
export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true } catch { return false }
}
export function clearSettings() { try { localStorage.removeItem(KEY) } catch { /* storage blocked */ } }
