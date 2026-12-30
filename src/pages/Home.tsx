import { MODULES } from '../lib/modules'
import { CONTACT } from '../lib/site'
import { loadSettings, saveSettings } from '../lib/settings'

export default function Home() {
  const ready = MODULES.filter(m => m.blurb), planned = MODULES.filter(m => m.phase)
  return (
    <div className="mx-auto max-w-5xl px-4 pb-10">
      <header className="flex items-center justify-between gap-3 py-4">
        <span className="font-extrabold tracking-wide">CREATOR<span className="text-violet-400">X</span> AI</span>
        <div className="flex gap-2">
          <button type="button" className="btn" data-no-translate onClick={() => { const s = loadSettings(); if (saveSettings({ ...s, ui: s.ui === 'sw' ? 'en' : 'sw' })) location.reload() }}>{loadSettings().ui === 'sw' ? 'English' : 'Kiswahili'}</button>
          <a href="#/dashboard" className="btn">Open app</a>
        </div>
      </header>
      <main>
        <section className="fade py-12 text-center">
          <h1 className="bg-linear-to-r from-violet-300 to-blue-300 bg-clip-text text-5xl font-extrabold tracking-tight text-transparent md:text-7xl">Create More.<br />Do More.</h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-slate-300">Edit video, images and audio, write content and run your marketing paperwork from your phone. Built in Kenya, open to the world.</p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <a href="#/templates" className="btn btn-primary">Start from a template</a><a href="#/video" className="btn">Edit a video</a><a href="#/dashboard" className="btn">See all tools</a>
          </div>
          <ul className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-slate-300">
            {['Works on your phone', 'No watermark', 'Videos stay on your device', 'Free to use'].map(t => <li key={t} className="rounded-full border border-white/10 bg-white/5 px-3 py-1">{t}</li>)}
          </ul>
        </section>
        <section className="mb-10">
          <h2 className="mb-3 text-xl font-bold">From idea to post in three steps</h2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[['Set your brand', 'Logo, colours and phone number, saved once.'], ['Pick a template', 'Posters, videos and captions ready for your details.'], ['Export and share', 'Download it and post on TikTok, Instagram or WhatsApp.']].map(([title, text], i) =>
              <li key={title} className="card"><span className="mb-2 grid size-9 place-items-center rounded-full bg-linear-to-br from-violet-600 to-blue-600 font-bold">{i + 1}</span><h3 className="font-semibold">{title}</h3><p className="text-sm text-slate-400">{text}</p></li>)}
          </ol>
        </section>
        <h2 className="mb-3 text-xl font-bold">What you can do today</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ready.map(m => <a key={m.path} href={'#' + m.path} className="card transition hover:border-violet-500/50">
            <m.icon className="mb-2 text-violet-300" /><h3 className="font-semibold">{m.label}</h3><p className="text-sm text-slate-400">{m.blurb}</p>
          </a>)}
        </div>
        <section className="card mt-8">
          <h2 className="font-semibold">Your files stay with you</h2>
          <p className="mt-1 text-sm text-slate-300">Editing happens in your browser. An account is optional and backs up your written work and designs, not your videos. If you use AI features, what you type to Daniel or the AI writer is sent to our AI server and provider. Auto subtitles send a clip’s sound only after you tick the consent box. Videos and images are never uploaded. Clearing browser data deletes your work, so download what you want to keep.</p>
        </section>
        <p className="mt-6 text-sm text-slate-400">In development: {planned.map(m => m.label).join(' and ')}.</p>
      </main>
      <footer className="mt-10 flex flex-wrap gap-2 border-t border-white/10 pt-5">
        {CONTACT.whatsapp && <a className="btn" href={`https://wa.me/${CONTACT.whatsapp}`} rel="noreferrer" target="_blank">WhatsApp</a>}
        {CONTACT.instagram && <a className="btn" href={`https://instagram.com/${CONTACT.instagram}`} rel="noreferrer" target="_blank">Instagram</a>}
        {CONTACT.email && <a className="btn" href={`mailto:${CONTACT.email}`}>Email</a>}
        <a className="btn" href="#/privacy">Privacy and terms</a>
      </footer>
    </div>
  )
}
