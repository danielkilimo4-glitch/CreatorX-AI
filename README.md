# CREATORX AI: Create More. Do More.

Website with a homepage and working studios. Hosted as a static site.

## Run it
Needs Node 22+.

    npm install
    npm run dev           # development
    npm test              # unit tests
    npm run build         # production build in dist/
    python3 tests/e2e.py        # browser tests (needs Python Playwright + Chromium, ffmpeg)
    python3 tests/e2e_video.py  # real video exports checked with ffprobe
    python3 tests/e2e_site.py   # homepage and other studios (also needs pypdf)
    npm run build:preview # single HTML file in dist-preview/
    npm run build:lite    # small build, video engine from a CDN

Hosting (only when you approve): upload the contents of the website ZIP (or `dist/`) to a static HTTPS host.
The video engine file is about 35 MB, so the host must allow files that large (check its per-file limit).
Contact buttons on the homepage come from `src/lib/site.ts`.

## Implemented
- Dark responsive interface: sidebar on desktop, bottom bar and "More" menu on phones
- Dashboard with real counts, storage use and activity
- Projects: create, search, rename, delete with confirmation
- Files: add from device (type, size and quota checks), preview, download, delete
- Draft notes with autosave; project history; ZIP export
- Settings: profile, content language (stored for later), reduced motion, usage, delete all data
- Configurable plan limits (`src/lib/plans.ts`), no payments
- Installable PWA with offline app shell (hosted build only)

## Video Studio
- Upload, preview, trim, split, reorder, merge
- 9:16, 16:9, 1:1, 4:5 or original; crop position or bars; 480p/720p/1080p; speed 0.5x to 2x
- Title text, manual subtitles with timing, SRT import and download (burned into the video)
- Fade through black, volume, background audio (with rights confirmation), MP3 extraction
- Silence cutting and scene detection (FFmpeg analysis, not AI)
- MP4 export with progress, cancel, download and save to project

Not included: transcription, automatic subtitles, AI clip/highlight selection, background removal,
subject-tracking resize.

The video engine (about 33 MB) downloads on first use. The hosted build serves it itself and keeps it for offline use.
The single-file preview gets it from cdn.jsdelivr.net, so it needs internet.

Licence: `@ffmpeg/core` is GPL-2.0-or-later (it includes x264). Get licence advice before distributing this commercially.

## Other studios
- Image: upload or plain background, preset sizes, crop position, rotate, colour adjustments, headline text, PNG/JPEG/WebP
- Audio: trim, join, volume, noise reduction, MP3/WAV/M4A
- Writing: blank outlines, a copyable brief for an outside AI assistant, editor, text and PDF export (Latin text)
- Documents: invoices and quotations with VAT (not eTIMS tax invoices), tasks, meeting notes
- Backup and restore of all projects; keyword-based tool finder (not AI)
- Social: content calendar, caption copy, CSV export. No automatic posting or analytics
- Marketing: campaign planner, plan PDF, add post ideas to the calendar

## Not implemented
- AI agent and specialist agents (needs a server and an AI model key)
- Built-in AI writing, image generation, background removal, transcription, voiceover
- Automations and scheduling
- Presentations and spreadsheets
- Testing on physical Android phones, security review

Also missing: authentication, backend, cloud database and object storage, rate limiting, usage monitoring.
The plan limits are enforced only in the browser; a server must enforce them before any paid plan.

## Architecture
React + TypeScript + Tailwind + Vite.

- `src/lib/db.ts`: all data access (IndexedDB). Replace with an API client when a backend exists.
- `src/lib/modules.ts`: registry of app areas; studios will register agent tools here.
- `src/lib/plans.ts`: limits and file validation.
- `src/pages/`: screens.

Planned backend (not built): Python or serverless API, PostgreSQL, S3-compatible storage,
a job queue, and an AI provider interface so models can be swapped. API keys stay on the server.

## External services and credentials needed later
None for Phase 1.

| Feature | Credential | Notes |
|---|---|---|
| Agent, writing, marketing | AI model API key | Usually billed per use |
| Transcription, subtitles, voiceover | Speech provider key | Open-source options need a server |
| Image generation, background removal | Image provider key | |
| Accounts, database, files | Auth, database and storage project keys | Free tiers exist with limits |
| Posting and analytics | Meta, TikTok, YouTube, LinkedIn, X developer apps | Platform review needed; some access is paid |

Basic video editing (FFmpeg.wasm) and image editing can run in the browser without a key.

## Privacy
No account, no server, no tracking. Data stays in the browser and is not encrypted.

## AI features (Daniel, AI writing, auto subtitles)
The site talks to a small server in `server/` which holds the AI key. Deploy it as a Node web service (root directory `server`, start `node index.mjs`) and set `AI_API_KEY` in the host's environment settings. Never put the key in this repository.
Optional: `AI_BASE_URL`, `AI_MODEL`, `AI_STT_MODEL` (defaults are Groq), `ALLOWED_ORIGINS`, `LIMIT_PER_MINUTE`, `LIMIT_PER_DAY`, `LIMIT_ALL_DAY`. The site finds the server through `VITE_AI_URL` at build time.
Without a key, Daniel runs in a basic rule-based mode and says so. Accounts and cloud saving are not built.

## Voice and image AI
Voiceovers use the same `AI_API_KEY` (Groq Orpheus, English; accept the model terms once in the Groq console). AI pictures are optional: set `CF_ACCOUNT_ID` and `CF_API_TOKEN` (Cloudflare Workers AI) on the server.

## M-Pesa (Pro plan)
Set these on the API host, never in the app: `MPESA_KEY`, `MPESA_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `PAY_DB_SECRET` (a long random string; put its SHA-256 in the `private.pay_secret` table), `MPESA_TEST_EMAIL`.
Test mode is the default; only `MPESA_TEST_EMAIL` sees the pay button. To go live, set `MPESA_ENV=live` with the live values. For a Till, `MPESA_SHORTCODE` is the store/head office number and `MPESA_TILL` is the Till number.
