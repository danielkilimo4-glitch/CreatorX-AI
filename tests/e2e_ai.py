"""Daniel, AI writing and auto subtitles against the real AI server with a FAKE provider.
Run `VITE_AI_URL=http://localhost:8787 npm run build` first."""
import subprocess, time, pathlib, tempfile, json, sys, re
from playwright.sync_api import sync_playwright, expect

tmp = pathlib.Path(tempfile.mkdtemp())
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','color=blue:size=360x640:rate=24:d=4','-f','lavfi','-i','sine=f=440:d=4','-c:v','libvpx','-c:a','libvorbis','-shortest',str(tmp/'a.webm')], check=True)
(tmp/'fake.mjs').write_text('''
import { makeServer } from '%s'
const fake = async (url, init) => {
  if (url.endsWith('/audio/transcriptions')) return Response.json({ segments: [{ start: 0.5, end: 2, text: 'Karibu Nairobi' }] })
  const m = JSON.parse(init.body).messages, last = m.at(-1)
  if (last.role === 'user' && /invoice/i.test(last.content)) return Response.json({ choices: [{ message: { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'create_invoice', arguments: JSON.stringify({ kind: 'Invoice', client: 'Amina', items: [{ description: 'Logo', qty: 1, price: 5000 }] }) } }] } }] })
  return Response.json({ choices: [{ message: { content: 'Fake reply' } }] })
}
makeServer({ AI_API_KEY: 'test', ALLOWED_ORIGINS: 'http://localhost:4176', LIMIT_PER_MINUTE: '50' }, fake).listen(8787)
''' % pathlib.Path('server/index.mjs').resolve().as_uri())
web = subprocess.Popen(['npx','vite','preview','--port','4176','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
api = None
time.sleep(3)
errors = []
URL = 'http://localhost:4176/'
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        def page():
            ctx = browser.new_context(**p.devices['Pixel 5']); ctx.set_default_timeout(30000)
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
        pg.goto(URL + '#/video'); pg.get_by_role('button', name='New video edit').click()
        pg.get_by_label('Upload videos').set_input_files(str(tmp/'a.webm'))
        expect(pg.get_by_role('button', name='Remove clip 1')).to_be_visible()
        go = pg.get_by_role('button', name='Make subtitles'); expect(go).to_be_disabled()
        pg.get_by_label('Send the sound of these clips').check(); go.click()
        expect(pg.get_by_label('Subtitle 1 text')).to_have_value('Karibu Nairobi', timeout=120000); fits(pg); print('PASS auto subtitles', flush=True)
        browser.close()
finally:
    web.terminate()
    if api: api.terminate()
if errors: sys.exit('Errors: ' + '\n'.join(errors))
