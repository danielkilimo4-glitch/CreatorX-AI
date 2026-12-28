/** Single registry of app areas. Navigation and "planned" pages are generated from it;
 *  in Phase 3 each studio also registers its agent tools here. */
import { LayoutDashboard, Bot, Clapperboard, Image, AudioLines, PenLine, Share2, Megaphone, FileText, FolderKanban, Workflow, Settings, type LucideIcon } from 'lucide-react'

export interface Module { path: string; label: string; icon: LucideIcon; blurb?: string; phase?: number; summary?: string; planned?: string[]; needs?: string }

export const MODULES: Module[] = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/agent', label: 'AI Agent', icon: Bot, phase: 3, summary: 'Describe an outcome and have specialist agents carry it out with your approval.', planned: ['Task planning and tool calling', 'Progress tracking and error handling', 'Approval before results are used'], needs: 'An AI model API key, held on a server.' },
  { path: '/video', label: 'Video Studio', icon: Clapperboard, blurb: 'Trim, merge, resize, caption and export.' },
  { path: '/image', label: 'Image Studio', icon: Image, blurb: 'Posts, posters and thumbnails.' },
  { path: '/audio', label: 'Audio Studio', icon: AudioLines, blurb: 'Trim, join, clean up and convert.' },
  { path: '/writing', label: 'Writing Studio', icon: PenLine, blurb: 'Outlines, editing and PDF export.' },
  { path: '/social', label: 'Social Media', icon: Share2, blurb: 'A content calendar for your platforms.' },
  { path: '/marketing', label: 'Marketing', icon: Megaphone, blurb: 'Plan campaigns and fill your calendar.' },
  { path: '/documents', label: 'Documents', icon: FileText, blurb: 'Invoices, quotations, tasks and notes.' },
  { path: '/projects', label: 'Projects', icon: FolderKanban },
  { path: '/automations', label: 'Automations', icon: Workflow, phase: 5, summary: 'Chain tools into repeatable workflows.', planned: ['Manual and scheduled triggers', 'History and error handling', 'Approval checkpoints'], needs: 'A backend with a job queue.' },
  { path: '/settings', label: 'Settings', icon: Settings },
]
