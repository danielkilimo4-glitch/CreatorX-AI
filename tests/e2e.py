"""Browser tests against the production build. Run `npm run build` first. Needs Playwright and ffmpeg."""
import subprocess, sys, time, zipfile, pathlib, tempfile
from playwright.sync_api import sync_playwright, expect

tmp = pathlib.Path(tempfile.mkdtemp())
clip = tmp / 'clip.webm'
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','testsrc=size=320x240:rate=15','-t','1','-c:v','libvpx',str(clip)], check=True)
(tmp/'bad.exe').write_bytes(b'MZ')
server = subprocess.Popen(['npx','vite','preview','--port','4173','--strictPort'], stdout=subprocess.DEVNULL)
time.sleep(3)
URL = 'http://localhost:4173/'
errors = []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for label, opts in [('phone', p.devices['Pixel 5']), ('desktop', {'viewport': {'width': 1366, 'height': 850}})]:
            ctx = browser.new_context(**opts, accept_downloads=True); ctx.set_default_timeout(15000)
            pg = ctx.new_page()
            pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
            pg.on('pageerror', lambda e: errors.append(str(e)))
            def no_overflow():
                assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{label}: horizontal overflow at {pg.url}'
            pg.goto(URL + '#/dashboard'); print('loaded', label, flush=True); expect(pg.get_by_role('heading', name='Welcome to CREATORX AI')).to_be_visible(); no_overflow()
            pg.get_by_role('link', name='New project').click()
            pg.get_by_label('Name').fill('Nairobi car reel')
            pg.get_by_role('dialog').get_by_label('Type').select_option('video')
            pg.get_by_role('button', name='Create project').click()
            expect(pg.get_by_role('heading', name='Nairobi car reel')).to_be_visible()
            pg.locator('input[type=file]').set_input_files([str(clip), str(tmp/'bad.exe')])
            expect(pg.get_by_role('alert')).to_contain_text("isn't supported")
            pg.get_by_role('button', name='Preview clip.webm').click()
            pg.wait_for_function('document.querySelector("video")?.readyState >= 1')
            pg.get_by_role('button', name='Close').click()
            with pg.expect_download() as d: pg.get_by_role('button', name='Download clip.webm').click()
            assert pathlib.Path(d.value.path()).read_bytes() == clip.read_bytes(), 'download differs from upload'
            pg.get_by_label('Draft notes').fill('Hook: the matatu that could')
            expect(pg.get_by_text('Saved', exact=True)).to_be_visible()
            pg.reload()
            expect(pg.get_by_label('Draft notes')).to_have_value('Hook: the matatu that could')
            with pg.expect_download() as d: pg.get_by_role('button', name='Export ZIP').click()
            with zipfile.ZipFile(d.value.path()) as z:
                assert z.testzip() is None and z.read('clip.webm') == clip.read_bytes()
            pg.get_by_role('button', name='Rename').click()
            pg.get_by_label('Project name').fill('Renamed reel'); pg.get_by_role('button', name='Save name').click()
            expect(pg.get_by_role('heading', name='Renamed reel')).to_be_visible(); no_overflow()
            print('step', flush=True); pg.screenshot(path=str(pathlib.Path('docs')/f'{label}-project.png'))
            pg.goto(URL + '#/dashboard'); expect(pg.get_by_text('Renamed reel', exact=True)).to_be_visible(); no_overflow()
            print('step', flush=True); pg.screenshot(path=f'docs/{label}-dashboard.png')
            for path in ['automations']:
                pg.goto(URL + '#/' + path); expect(pg.get_by_text('Not built yet')).to_be_visible(); no_overflow()
            if label == 'phone':
                pg.get_by_role('button', name='More').click()
                pg.get_by_role('dialog').get_by_role('link', name='Settings').click()
            else:
                pg.get_by_role('link', name='Settings').click()
            pg.get_by_label('Your name').fill('Amina'); pg.get_by_role('button', name='Save settings').click()
            pg.reload(); expect(pg.get_by_label('Your name')).to_have_value('Amina'); no_overflow()
            pg.goto(URL + '#/projects'); pg.get_by_role('link', name='Renamed reel').click()
            pg.get_by_role('button', name='Delete project').click()
            pg.get_by_role('button', name='Delete permanently').click()
            expect(pg.get_by_text('No projects yet.')).to_be_visible()
            # offline reopen via service worker
            pg.evaluate('navigator.serviceWorker.ready.then(() => 1)')
            ctx.set_offline(True); pg.goto(URL + '#/dashboard'); pg.reload()
            expect(pg.get_by_text('Create More. Do More.')).to_be_visible()
            ctx.close(); print('PASS', label, flush=True)
        # single-file preview opened straight from disk
        pg = browser.new_page(**p.devices['Pixel 5'])
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(pathlib.Path('dist-preview/index.html').resolve().as_uri())
        expect(pg.get_by_role('link', name='Edit a video')).to_be_visible(); print('PASS preview file')
        browser.close()
finally:
    server.terminate()
if errors: sys.exit('Console errors: ' + '\n'.join(errors))
print('ALL PASS')
