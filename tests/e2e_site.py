"""Homepage and studios, on the production build."""
import subprocess, time, pathlib, tempfile, json, sys
from playwright.sync_api import sync_playwright, expect
tmp = pathlib.Path(tempfile.mkdtemp())
def ff(*a): subprocess.run(['ffmpeg','-loglevel','error','-y',*a], check=True)
ff('-f','lavfi','-i','color=green:size=800x600','-frames:v','1',str(tmp/'p.png'))
ff('-f','lavfi','-i','sine=f=440:d=3',str(tmp/'a.mp3'))
ff('-f','lavfi','-i','sine=f=220:d=2',str(tmp/'b.wav'))
def probe(f): return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
server = subprocess.Popen(['npx','vite','preview','--port','4175','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
URL='http://localhost:4175/'; errors=[]
try:
    with sync_playwright() as p:
        b=p.chromium.launch()
        for label, opts in [('phone', p.devices['Pixel 5']), ('desktop', {'viewport':{'width':1366,'height':850}})]:
            ctx=b.new_context(**opts, accept_downloads=True); ctx.set_default_timeout(20000); pg=ctx.new_page()
            pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type=='error' and 'ERR_TUNNEL' not in m.text and errors.append(m.text))
            def fits(): assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'overflow {label} {pg.url}'
            def go(path): pg.goto(URL+'#/'+path); 
            def new(path): go(path); pg.get_by_role('button', name='New', exact=True).click()
            def grab(name):
                with pg.expect_download() as d: pg.get_by_role('button', name='Download', exact=True).click()
                d.value.save_as(tmp/name); return tmp/name
            pg.goto(URL); expect(pg.get_by_role('heading', name='What you can do today')).to_be_visible(); fits()
            pg.screenshot(path=f'docs/{label}-home.png')

            new('image'); pg.get_by_label('Upload image').set_input_files(str(tmp/'p.png'))
            pg.get_by_label('Headline').fill('Grand opening'); pg.get_by_label('Size', exact=True).select_option('YouTube thumbnail'); fits()
            for fmt, codec in [('png','png'),('jpeg','mjpeg'),('webp','webp')]:
                pg.get_by_label('Format').select_option(fmt); pg.get_by_role('button', name='Create image').click()
                s=probe(grab('i.'+fmt))['streams'][0]; assert (s['codec_name'],s['width'],s['height'])==(codec,1280,720), s
            print('PASS image', label, flush=True)

            new('audio'); pg.get_by_role('button', name='Edit audio').click(); pg.get_by_label('Upload audio').set_input_files([str(tmp/'a.mp3'), str(tmp/'b.wav')])
            expect(pg.get_by_label('Part 2 end')).to_be_visible(timeout=60000)
            pg.get_by_label('Part 1 end').fill('1'); pg.get_by_label('Reduce background noise').check(); fits()
            for fmt, codec in [('mp3','mp3'),('wav','pcm_s16le'),('m4a','aac')]:
                pg.get_by_label('Format').select_option(fmt); pg.get_by_role('button', name='Export audio').click()
                expect(pg.get_by_role('button', name='Download', exact=True)).to_be_visible(timeout=60000)
                j=probe(grab('o.'+fmt)); assert j['streams'][0]['codec_name']==codec and abs(float(j['format']['duration'])-3)<0.2, j
            print('PASS audio', label, flush=True)

            new('writing'); pg.get_by_label('Topic').fill('Weekend offer'); pg.get_by_role('button', name='Insert outline').click()
            expect(pg.get_by_label('Your text')).to_have_value(__import__('re').compile('HOOK'))
            pg.get_by_role('button', name='PDF').click(); assert grab('w.pdf').read_bytes()[:4]==b'%PDF'
            time.sleep(1); pg.reload(); expect(pg.get_by_label('Topic')).to_have_value('Weekend offer'); fits(); print('PASS writing', label, flush=True)

            new('documents'); pg.get_by_role('button', name='Create PDF').click(); expect(pg.get_by_role('alert')).to_be_visible()
            pg.get_by_label('Your business').fill('Amina Designs'); pg.get_by_label('Client').fill('Test Client')
            pg.get_by_label('Item 1 description').fill('Poster design'); pg.get_by_label('Item 1 price').fill('1500'); pg.get_by_label('VAT').fill('16')
            expect(pg.get_by_text('Total KES 1,740.00')).to_be_visible()
            pg.get_by_role('button', name='Create PDF').click(); grab('inv.pdf'); fits()
            text=subprocess.check_output(['python3','-I','-c','import sys,pypdf;print(pypdf.PdfReader(sys.argv[1]).pages[0].extract_text())',str(tmp/'inv.pdf')]).decode()
            assert 'Test Client' in text and '1,740.00' in text, text; print('PASS documents', label, flush=True)

            new('marketing'); pg.get_by_label('Campaign name').fill('January sale'); pg.get_by_label('TikTok').check()
            pg.get_by_role('button', name='Create plan PDF').click(); assert grab('c.pdf').read_bytes()[:4]==b'%PDF'
            pg.get_by_role('button', name='Add to content calendar').click(); expect(pg.get_by_text('Added 2 post')).to_be_visible(); fits()
            name=pg.get_by_label('Project').locator('option:checked').inner_text()
            go('social'); pg.get_by_label('Project').select_option(label=name)
            expect(pg.get_by_label('Post 2 caption')).to_have_value('January sale:')
            pg.get_by_label('Post 1 caption').fill('Karibu'); 
            with pg.expect_download() as d: pg.get_by_role('button', name='Export CSV').click()
            assert 'Karibu' in pathlib.Path(d.value.path()).read_text(); fits(); print('PASS marketing + social', label, flush=True)
            go('dashboard'); expect(pg.get_by_role('heading', name='Create', exact=True)).to_be_visible(); fits()
            pg.get_by_label('What do you want to make?').fill('a poster'); pg.get_by_role('link', name='Open Image Studio').click()
            expect(pg.get_by_role('heading', name='Image Studio')).to_be_visible()
            new('documents'); pg.get_by_role('button', name='Tasks').click()
            pg.get_by_label('New task').fill('Call client'); pg.get_by_role('button', name='Add task').click(); pg.get_by_role('checkbox', name=__import__('re').compile('Call client')).check()
            pg.get_by_role('button', name='Meeting notes').click(); pg.get_by_label('Meeting title').fill('Kickoff')
            pg.get_by_role('button', name='Create PDF').click(); assert grab('m.pdf').read_bytes()[:4]==b'%PDF'
            pg.get_by_role('button', name='Tasks').click(); expect(pg.get_by_role('checkbox', name=__import__('re').compile('Call client'))).to_be_checked()
            time.sleep(0.6); pg.get_by_role('button', name='Meeting notes').click(); expect(pg.get_by_label('Meeting title')).to_have_value('Kickoff'); fits()
            go('settings')
            with pg.expect_download() as d: pg.get_by_role('button', name='Back up').click()
            d.value.save_as(tmp/'backup.zip')
            pg.get_by_role('button', name='Delete all my data').click(); pg.get_by_role('button', name='Delete everything').click(); expect(pg.get_by_text('All data deleted.')).to_be_visible()
            pg.get_by_label('Restore backup').set_input_files(str(tmp/'backup.zip')); expect(pg.get_by_text('Restored ')).to_be_visible(); fits()
            go('dashboard'); expect(pg.get_by_text('Call client').or_(pg.get_by_text('Recent projects'))).to_be_visible()
            go('projects'); expect(pg.get_by_role('link', name='Documents').first).to_be_visible()
            print('PASS quick start, tasks, notes, backup', label, flush=True)
            ctx.close()
        b.close()
finally: server.terminate()
if errors: sys.exit('Console errors: '+'\n'.join(errors))
print('ALL PASS')
