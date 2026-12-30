"""Templates, brand kit and design polish. Run `npm run build` first."""
import subprocess, time, pathlib, tempfile, re
from playwright.sync_api import sync_playwright, expect

tmp = pathlib.Path(tempfile.mkdtemp())
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','color=yellow:size=300x200','-frames:v','1',str(tmp/'logo.png')], check=True)
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','color=blue:size=360x640:rate=24:d=4','-c:v','libvpx',str(tmp/'a.webm')], check=True)
web = subprocess.Popen(['npx','vite','preview','--port','4181','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)
errors, URL = [], 'http://localhost:4181/'
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(**p.devices['Pixel 5'], accept_downloads=True); ctx.set_default_timeout(30000)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        def fits(): assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'sideways scroll ' + pg.url
        pg.goto(URL + '#/brand')
        pg.get_by_label('Business name').fill('Loyal Beads'); pg.get_by_label('Phone or M-Pesa till').fill('0700 000 000')
        pg.get_by_label('Upload brand logo').set_input_files(str(tmp/'logo.png')); expect(pg.get_by_alt_text('Saved logo')).to_be_visible()
        pg.get_by_role('button', name='Save brand').click(); expect(pg.get_by_text('Brand saved.')).to_be_visible(); fits(); print('PASS brand kit', flush=True)
        pg.goto(URL + '#/templates'); expect(pg.get_by_role('button', name='Poster template: Big sale')).to_be_visible(); fits(); pg.screenshot(path='docs/templates.png', full_page=True)
        pg.get_by_role('button', name='Poster template: Big sale').click()
        expect(pg.get_by_label('Headline')).to_have_value('BIG SALE'); expect(pg.get_by_label('Bottom line')).to_have_value('Loyal Beads · 0700 000 000')
        expect(pg.get_by_label('Show my brand logo')).to_be_checked(); time.sleep(0.5)
        pg.get_by_label('Image preview').screenshot(path='docs/poster.png'); fits(); print('PASS poster template', flush=True)
        pg.goto(URL + '#/templates'); pg.get_by_role('button', name='Video template: Sale announcement').click()
        pg.get_by_label('Upload videos or photos').set_input_files(str(tmp/'a.webm'))
        expect(pg.get_by_alt_text('Your logo')).to_be_visible(); expect(pg.get_by_alt_text('Sticker [Discount] OFF')).to_be_visible(); fits()
        pg.get_by_role('button', name='Export MP4').click(); expect(pg.get_by_role('button', name='Download', exact=True)).to_be_visible(timeout=120000); print('PASS video template export', flush=True)
        pg.goto(URL + '#/templates'); pg.get_by_role('button', name='Writing template: Weekend offer').click()
        expect(pg.get_by_label('Your text')).to_have_value(re.compile('Loyal Beads')); print('PASS writing template', flush=True)
        pg.goto(URL + '#/documents'); pg.get_by_role('button', name='New', exact=True).click()
        expect(pg.get_by_label('Your business')).to_have_value('Loyal Beads')
        pg.get_by_label('Client').fill('Amina'); pg.get_by_label('Item 1 description').fill('Bracelet'); pg.get_by_label('Item 1 price').fill('200')
        pg.get_by_role('button', name='Create PDF').click()
        with pg.expect_download() as d: pg.get_by_role('button', name='Download', exact=True).click()
        d.value.save_as(tmp/'i.pdf'); assert b'/Image' in (tmp/'i.pdf').read_bytes() or (tmp/'i.pdf').stat().st_size > 1500; print('PASS branded invoice', flush=True)
        browser.close()
finally:
    web.terminate()
if errors: print('Errors:', errors)
print('DONE')
