/** Single registry of app areas. Navigation and "planned" pages are generated from it;
 *  in Phase 3 each studio also registers its agent tools here. */
import { LayoutDashboard, Bot, Clapperboard, Image, AudioLines, PenLine, Share2, Megaphone, FileText, FolderKanban, UserRound, Link2, Star, Wallet, MessageSquare, QrCode, LayoutTemplate, Palette, Library, Workflow, Settings, type LucideIcon } from 'lucide-react'

export interface Module { path: string; label: string; icon: LucideIcon; blurb?: string; phase?: number; summary?: string; planned?: string[]; needs?: string }

export const MODULES: Module[] = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/templates', label: 'Templates', icon: LayoutTemplate, blurb: 'Ready-made posters, videos and captions.' },
  { path: '/brand', label: 'Brand Kit', icon: Palette, blurb: 'Your logo and colours, saved once.' },
  { path: '/links', label: 'Client Links', icon: Link2, blurb: 'Send work to clients for approval.' },
  { path: '/sales', label: 'Sales', icon: Wallet, blurb: 'Paid, unpaid, reminders and receipts.' },
  { path: '/replies', label: 'Customer Replies', icon: MessageSquare, blurb: 'Answer customers faster.' },
  { path: '/tools', label: 'QR & Links', icon: QrCode, blurb: 'WhatsApp order links and QR codes.' },
  { path: '/agent', label: 'AI Agent', icon: Bot, blurb: 'Chat with Daniel. He drafts, you approve.' },
  { path: '/video', label: 'Video Studio', icon: Clapperboard, blurb: 'Trim, merge, style, caption and export.' },
  { path: '/image', label: 'Image Studio', icon: Image, blurb: 'Posters, photo enhancement and AI pictures.' },
  { path: '/audio', label: 'Voice Studio', icon: AudioLines, blurb: 'AI voiceovers, recording and editing.' },
  { path: '/writing', label: 'Writing Studio', icon: PenLine, blurb: 'Outlines, editing and PDF export.' },
  { path: '/social', label: 'Social Media', icon: Share2, blurb: 'A content calendar for your platforms.' },
  { path: '/marketing', label: 'Marketing', icon: Megaphone, blurb: 'Plan campaigns and fill your calendar.' },
  { path: '/documents', label: 'Documents', icon: FileText, blurb: 'Invoices, quotations, tasks and notes.' },
  { path: '/projects', label: 'Projects', icon: FolderKanban },
  { path: '/library', label: 'Library', icon: Library },
  { path: '/automations', label: 'Automations', icon: Workflow, phase: 5, summary: 'Chain tools into repeatable workflows.', planned: ['Manual and scheduled triggers', 'History and error handling', 'Approval checkpoints'], needs: 'A backend with a job queue.' },
  { path: '/pro', label: 'Go Pro', icon: Star },
  { path: '/account', label: 'Account', icon: UserRound },
  { path: '/settings', label: 'Settings', icon: Settings },
]
