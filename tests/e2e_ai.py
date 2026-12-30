"""Daniel, AI writing and auto subtitles against the real AI server with a FAKE provider.
Run `VITE_AI_URL=http://localhost:8787 npm run build` first."""
import subprocess, time, pathlib, tempfile, json, sys, re
from playwright.sync_api import sync_playwright, expect

tmp = pathlib.Path(tempfile.mkdtemp())
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','color=blue:size=360x640:rate=24:d=4','-f','lavfi','-i','sine=f=440:d=4','-c:v','libvpx','-c:a','libvorbis','-shortest',str(tmp/'a.webm')], check=True)
(tmp/'fake.mjs').write_text('''
import { makeServer } from '%s'
const wav = () => { const b = Buffer.alloc(44 + 8000); b.write('RIFF', 0); b.writeUInt32LE(36 + 8000, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(8000, 40); return b }
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const fake = async (url, init) => {
  if (url.endsWith('/audio/speech')) return new Response(wav())
  if (url.includes('cloudflare')) return Response.json({ result: { image: png } })
  if (url.endsWith('/audio/transcriptions')) return Response.json({ segments: [{ start: 0.5, end: 2, text: 'Karibu Nairobi' }] })
  const m = JSON.parse(init.body).messages, last = m.at(-1)
  if (m[0].content.startsWith('You are a short-video editor')) return Response.json({ choices: [{ message: { content: JSON.stringify({ title: 'Taste Nairobi', caption: 'Come and try', hashtags: '#food', look: 'warm', speed: 1, transition: 'white', textStyle: 'yellow', ratio: '9:16' }) } }] })
  if (m[0].content.startsWith('You plan social media')) return Response.json({ choices: [{ message: { content: JSON.stringify({ goal: 'Sell 30 boxes', audience: 'Students', message: 'Fresh daily', posts: [{ platform: 'Instagram', shoot: 'Steam rising', caption: 'Smell that? Mandazi time', hashtags: '#mandazi' }, { platform: 'Instagram', caption: 'Order before 8am', hashtags: '' }] }) } }] })
  if (last.role === 'user' && /poster/i.test(last.content)) return Response.json({ choices: [{ message: { content: '', tool_calls: [{ id: 'p1', type: 'function', function: { name: 'create_poster', arguments: JSON.stringify({ headline: 'Weekend Sale' }) } }] } }] })
  if (last.role === 'user' && /invoice/i.test(last.content)) return Response.json({ choices: [{ message: { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'create_invoice', arguments: JSON.stringify({ kind: 'Invoice', client: 'Amina', items: [{ description: 'Logo', qty: 1, price: 5000 }] }) } }] } }] })
  return Response.json({ choices: [{ message: { content: 'Fake reply' } }] })
}
makeServer({ AI_API_KEY: 'test', CF_ACCOUNT_ID: 'a', CF_API_TOKEN: 't', ALLOWED_ORIGINS: 'http://localhost:4176', LIMIT_PER_MINUTE: '50' }, fake).listen(8787)
''' % pathlib.Path('server/index.mjs').resolve().as_uri())
web = subprocess.Popen(['npx','vite','preview','--port','4176','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
api = None
time.sleep(3)
errors = []
URL = 'http://localhost:4176/'
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        def page():
            ctx = browser.new_context(**p.devices['Pixel 5'], permissions=['microphone'], accept_downloads=True); ctx.set_default_timeout(30000)
            pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); return ctx, pg
        def fits(pg): assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'sideways scroll'
        # server down: honest basic mode
        ctx, pg = page(); pg.goto(URL)
        pg.get_by_role('button', name='Chat with Daniel').click()
        expect(pg.get_by_text('Basic mode, not AI: the AI server')).to_be_visible()
        pg.get_by_label('Message Daniel').fill('make a video'); pg.get_by_role('button', name='Send').click()
        expect(pg.get_by_role('link', name='Open Video Studio')).to_be_visible(); fits(pg); ctx.close(); print('PASS basic mode', flush=True)
        api = subprocess.Popen(['node', str(tmp/'fake.mjs')]); time.sleep(1)
        ctx, pg = page(); pg.goto(URL + '#/dashboard')
        pg.get_by_role('button', name='Chat with Daniel').click()
        expect(pg.get_by_text('AI is on.')).to_be_visible()
        def say(t): pg.get_by_label('Message Daniel').fill(t); pg.get_by_role('button', name='Send').click()
        say('hello'); expect(pg.get_by_text('Fake reply')).to_be_visible()
        say('invoice for Amina'); pg.get_by_role('button', name='Cancel').click(); expect(pg.get_by_text('Nothing was saved.')).to_be_visible()
        say('invoice for Amina'); expect(pg.get_by_text('KES 5,000.00').first).to_be_visible(); fits(pg)
        pg.screenshot(path='docs/daniel.png')
        pg.get_by_role('button', name='Approve').click(); pg.get_by_role('link', name='Open it').click()
        expect(pg.get_by_label(re.compile('Client')).first).to_have_value('Amina'); print('PASS approve invoice', flush=True)
        pg.goto(URL + '#/agent'); expect(pg.get_by_label('Agent')).to_be_visible(); say('thanks'); expect(pg.get_by_text('Fake reply').last).to_be_visible(); fits(pg); print('PASS agent page', flush=True)
        pg.goto(URL + '#/writing'); pg.get_by_role('button', name='New', exact=True).click(); pg.get_by_label('Topic').fill('coffee'); pg.get_by_role('button', name='Write with AI').click()
        expect(pg.get_by_label('Your text')).to_have_value('Fake reply'); fits(pg); print('PASS AI writing', flush=True)
        pg.goto(URL + '#/marketing'); pg.get_by_role('button', name='New', exact=True).click()
        pg.get_by_label('Campaign name').fill('Mandazi week'); pg.get_by_label('Offer').fill('Box of mandazi')
        pg.get_by_role('button', name='Plan it with AI').click()
        expect(pg.get_by_label('Goal')).to_have_value('Sell 30 boxes'); expect(pg.get_by_label('Offer')).to_have_value('Box of mandazi'); fits(pg)
        pg.screenshot(path='docs/marketing.png', full_page=True)
        add = pg.get_by_role('button', name='Add to content calendar')
        add.click(); expect(pg.get_by_text('Added 2 post idea(s)')).to_be_visible()
        add.click(); expect(pg.get_by_text('already in your content calendar')).to_be_visible()
        pg.get_by_role('link', name='Open content calendar').click()
        first = pg.get_by_label('Post 1 caption'); expect(first).to_have_value('Smell that? Mandazi time'); expect(pg.get_by_text('What to film: Steam rising')).to_be_visible()
        pg.get_by_role('button', name='Write with AI').first.click(); expect(first).to_have_value('Fake reply')
        pg.get_by_role('button', name='Undo AI caption').click(); expect(first).to_have_value('Smell that? Mandazi time'); fits(pg); print('PASS AI marketing', flush=True)
        pg.goto(URL + '#/video'); pg.get_by_role('button', name='New video edit').click()
        pg.get_by_label('Upload videos').set_input_files(str(tmp/'a.webm'))
        expect(pg.get_by_role('button', name='Remove clip 1')).to_be_visible()
        go = pg.get_by_role('button', name='Make subtitles'); expect(go).to_be_disabled()
        pg.get_by_label('Send the sound of these clips').check(); go.click()
        expect(pg.get_by_label('Subtitle 1 text')).to_have_value('Karibu Nairobi', timeout=120000); fits(pg); print('PASS auto subtitles', flush=True)
        edit = pg.get_by_role('button', name='Edit it for me'); expect(edit).to_be_disabled()
        pg.get_by_label('Send the sound and my notes').check(); edit.click()
        expect(pg.get_by_label('Title text')).to_have_value('Taste Nairobi', timeout=120000)
        expect(pg.get_by_label('Post caption')).to_have_value('Come and try\n\n#food'); expect(pg.get_by_label('Look')).to_have_value('warm')
        expect(pg.get_by_label('Subtitle 1 text')).to_have_value('Karibu Nairobi'); fits(pg)
        pg.screenshot(path='docs/autoedit.png', full_page=True)
        time.sleep(0.8); pg.get_by_role('button', name='Undo').click(); expect(pg.get_by_label('Title text')).to_have_value(''); print('PASS one-tap AI edit + undo', flush=True)
        pg.goto(URL + '#/audio'); pg.get_by_role('button', name='New', exact=True).click()
        pg.get_by_label('Script').fill('Karibu to our shop. This week only.')
        pg.get_by_role('button', name='Make AI voiceover').click()
        expect(pg.get_by_label('Voiceover', exact=True)).to_be_visible(); pg.get_by_role('button', name='Save to project').click()
        expect(pg.get_by_text('Saved to the project.')).to_be_visible(); fits(pg); print('PASS voiceover', flush=True)
        pg.get_by_role('button', name='Record', exact=True).click(); pg.get_by_role('button', name='Start recording').click()
        pg.wait_for_timeout(1500); pg.get_by_role('button', name='Stop and save').click()
        expect(pg.get_by_text('to this project.')).to_be_visible(); print('PASS record', flush=True)
        pg.goto(URL + '#/image'); pg.get_by_role('button', name='New', exact=True).click()
        pg.get_by_label('Describe the picture').fill('mandazi'); pg.get_by_role('button', name='Generate picture').click()
        expect(pg.get_by_role('button', name='Auto enhance')).to_be_enabled(); pg.get_by_role('button', name='Auto enhance').click()
        expect(pg.get_by_role('button', name='Sharpen: on')).to_be_visible(); fits(pg); print('PASS AI picture + enhance', flush=True)
        pg.goto(URL + '#/library'); expect(pg.get_by_role('button', name=re.compile('^Download')).first).to_be_visible()
        pg.get_by_role('button', name='Images', exact=True).click(); expect(pg.get_by_role('button', name='Download mandazi.jpg')).to_be_visible()
        with pg.expect_download(): pg.get_by_role('button', name='Download mandazi.jpg').click()
        pg.get_by_role('button', name='Preview mandazi.jpg').click(); expect(pg.get_by_role('dialog').get_by_role('img')).to_be_visible()
        fits(pg); print('PASS library', flush=True)
        pg.goto(URL + '#/dashboard'); pg.get_by_role('button', name='Chat with Daniel').click(); say('make a poster')
        pg.get_by_role('button', name='Approve').click(); expect(pg.get_by_text('Poster saved.')).to_be_visible(); pg.get_by_role('link', name='Open it').last.click()
        expect(pg.get_by_label('Headline')).to_have_value('Weekend Sale'); fits(pg); print('PASS Daniel poster', flush=True)
        pg.goto(URL + '#/dashboard'); expect(pg.get_by_text('Saved work')).to_be_visible(); pg.screenshot(path='docs/dash.png', full_page=True); fits(pg)
        browser.close()
finally:
    web.terminate()
    if api: api.terminate()
if errors: sys.exit('Errors: ' + '\n'.join(errors))
