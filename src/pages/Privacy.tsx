import { CONTACT } from '../lib/site'
import { Heading } from '../ui'

/** Must match what the app really does. Update it whenever data handling changes. */
const SECTIONS: [string, string[]][] = [
  ['Who runs this site', ['CREATORX AI is run by Daniel Kilimo in Kenya. Contact details are at the bottom of this page.']],
  ['What stays on your device', ['Projects, videos, images, audio, documents, settings and your chat history are saved in this browser. We have no accounts and keep no copy. Anyone using this browser can see them. Clearing browser data deletes them.']],
  ['What is sent when you use AI', [
    'Daniel: your messages, the chat so far, which screen you are on, and results of actions you approve.',
    'Write with AI: your topic, platform, audience, tone and the text in the box.',
    'AI voiceover: the script you enter.',
    'AI pictures (when switched on): your description, sent to Cloudflare.',
    'Auto subtitles: the sound of your clips, only after you tick the consent box.',
    'This goes through our server (hosted by Render in Germany) to an AI provider (Groq by default), which may process it outside Kenya. Do not send other people’s private information, passwords or ID numbers.',
    'Our server does not save this content. It uses your internet (IP) address briefly to limit heavy use. Render and the AI provider handle data under their own privacy terms.',
  ]],
  ['Other connections', ['Loading the site contacts our host, which may keep standard technical logs. The video engine may be downloaded from a public file service (jsDelivr or unpkg). We add no advertising or tracking tools.']],
  ['Your choices and rights', ['You can use the editing tools without using AI. You can delete everything in Settings, and clear Daniel’s chat at any time. Under Kenya’s Data Protection Act you may ask what personal data we hold, and ask to correct or delete it. You may also complain to the Office of the Data Protection Commissioner.']],
  ['Terms of use', [
    'The tools are free and provided as they are. They can fail or change, so keep your own copies and backups.',
    'Your content stays yours. Only use media, music and words you have the right to use.',
    'AI can be wrong. Check facts, prices, subtitles and documents before you rely on or share them.',
    'Do not use the site to break the law, harm or deceive people, or overload the service.',
    'Nothing on this site takes payment. If paid plans are added, these terms will be updated first.',
  ]],
]

export default function Privacy() {
  return (
    <>
      <Heading title="Privacy and terms" sub="Last updated 29 December 2026" />
      <div className="space-y-3">
        {SECTIONS.map(([title, lines]) => <section key={title} className="card">
          <h2 className="mb-2 font-semibold">{title}</h2>
          {lines.map(l => <p key={l} className="mb-2 text-sm text-slate-300 last:mb-0">{l}</p>)}
        </section>)}
        <div className="flex flex-wrap gap-2">
          <a className="btn" href={`mailto:${CONTACT.email}`}>Email</a>
          <a className="btn" href={`https://wa.me/${CONTACT.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </div>
    </>
  )
}
