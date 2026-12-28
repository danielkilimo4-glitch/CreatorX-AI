/** Usage limits per plan. No payments exist; every user is on `free`. */
export type PlanId = 'free' | 'creator' | 'professional' | 'business'
export interface Plan { id: PlanId; name: string; maxFileMB: number; storageMB: number; maxProjects: number; aiCredits: number; features: string[] }

const MB = 1024 * 1024
export const PLANS: Record<PlanId, Plan> = {
  free:         { id: 'free',         name: 'Free',         maxFileMB: 100,  storageMB: 500,    maxProjects: 20,   aiCredits: 0, features: ['projects'] },
  creator:      { id: 'creator',      name: 'Creator',      maxFileMB: 500,  storageMB: 5000,   maxProjects: 100,  aiCredits: 0, features: ['projects'] },
  professional: { id: 'professional', name: 'Professional', maxFileMB: 2000, storageMB: 20000,  maxProjects: 500,  aiCredits: 0, features: ['projects'] },
  business:     { id: 'business',     name: 'Business',     maxFileMB: 4000, storageMB: 100000, maxProjects: 2000, aiCredits: 0, features: ['projects'] },
}
export const currentPlan = PLANS.free

const ALLOWED = /^(video\/|audio\/|image\/(png|jpe?g|webp|gif)$|text\/(plain|csv|markdown)$|application\/(pdf|json|msword|vnd\.ms-|vnd\.openxmlformats-))/
const BY_EXTENSION: Record<string, string> = { md: 'text/markdown', srt: 'text/plain', vtt: 'text/plain', txt: 'text/plain', csv: 'text/csv' }

/** Android file pickers often give no MIME type for text formats. */
export function mimeOf(name: string, type: string): string {
  return type || BY_EXTENSION[name.split('.').pop()!.toLowerCase()] || ''
}

export function checkFile(file: { name: string; type: string; size: number }, usedBytes: number, plan: Plan = currentPlan): string | null {
  if (!ALLOWED.test(mimeOf(file.name, file.type))) return `${file.name}: this file type isn't supported.`
  if (file.size === 0) return `${file.name}: the file is empty.`
  if (file.size > plan.maxFileMB * MB) return `${file.name}: larger than the ${plan.maxFileMB} MB file limit.`
  if (usedBytes + file.size > plan.storageMB * MB) return `${file.name}: would exceed your ${plan.storageMB} MB storage limit.`
  return null
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < MB) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * MB) return `${(n / MB).toFixed(1)} MB`
  return `${(n / 1024 / MB).toFixed(2)} GB`
}
