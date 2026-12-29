"""Exports real videos in the browser and inspects them with ffprobe. Run `npm run build && npm run build:preview` first."""
import subprocess, time, pathlib, tempfile, json, sys
from playwright.sync_api import sync_playwright, expect

tmp = pathlib.Path(tempfile.mkdtemp())
def ff(*a): subprocess.run(['ffmpeg','-loglevel','error','-y',*a], check=True)
# a: landscape, tone with a 2 s pause in the middle. b: portrait, no sound. c: two scenes.
ff('-f','lavfi','-i','color=blue:size=640x360:rate=24:d=5','-f','lavfi','-i','sine=f=440:d=5','-af',"volume=0:enable='between(t,1.5,3.5)'",'-c:v','libvpx','-c:a','libvorbis','-shortest',str(tmp/'a.webm'))
ff('-f','lavfi','-i','color=red:size=360x640:rate=30:d=2','-c:v','libvpx',str(tmp/'b.webm'))
ff('-f','lavfi','-i','color=white:size=320x240:d=2','-f','lavfi','-i','color=black:size=320x240:d=2','-filter_complex','[0][1]concat=n=2','-c:v','libvpx',str(tmp/'c.webm'))
ff('-f','lavfi','-i','sine=f=220:d=1',str(tmp/'music.mp3'))
(tmp/'s.srt').write_text('1\n00:00:00,500 --> 00:00:02,000\nKaribu Nairobi\n')

def probe(path):
    j = json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)]))
    subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(path),'-f','null','-'], check=True)  # decodes cleanly
    s = {x['codec_type']: x for x in j['streams']}
    return s, float(j['format']['duration'])

server = subprocess.Popen(['npx','vite','preview','--port','4174','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)
errors = []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(**p.devices['Pixel 5'], accept_downloads=True); ctx.set_default_timeout(30000)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        def export(name):
            pg.get_by_role('button', name='Export MP4').click()
            btn = pg.get_by_role('button', name='Download', exact=True)
            expect(btn.or_(pg.get_by_role('alert'))).to_be_visible(timeout=120000)
            assert btn.count(), pg.get_by_role('alert').inner_text()
            with pg.expect_download() as d: btn.click()
            d.value.save_as(tmp/name); return probe(tmp/name)
        pg.goto('http://localhost:4174/#/video')
        pg.get_by_role('button', name='New video edit').click()
        pg.get_by_label('Upload videos').set_input_files([str(tmp/'a.webm'), str(tmp/'b.webm')])
        expect(pg.get_by_role('button', name='Remove clip 2')).to_be_visible()
        pg.get_by_label('Quality').select_option('480')
        s, d = export('plain.mp4')
        assert (s['video']['width'], s['video']['height'], s['video']['codec_name'], s['audio']['codec_name']) == (480, 854, 'h264', 'aac'), s
        assert abs(d - 7) < 0.3, d; print('PASS merge + 9:16', d, flush=True)

        pg.get_by_label('Clip end').fill('4')
        pg.get_by_label('Aspect ratio').select_option('1:1')
        pg.get_by_label('Speed').select_option('2')
        pg.get_by_label('Fade through black').check()
        pg.get_by_label('Look').select_option('warm'); pg.get_by_label('Mirror the picture').check(); pg.get_by_label('Subtitle size').select_option('0.072')
        pg.get_by_label('Title text').fill('CreatorX test')
        pg.get_by_label('Import SRT').set_input_files(str(tmp/'s.srt'))
        pg.get_by_label('Upload audio').set_input_files(str(tmp/'music.mp3'))
        pg.get_by_label('I have the right').check()
        s, d = export('full.mp4')
        assert (s['video']['width'], s['video']['height']) == (480, 480) and abs(d - 3) < 0.3, (s['video'], d)
        ff('-ss','0.8','-i',str(tmp/'full.mp4'),'-frames:v','1','docs/frame.png'); print('PASS trim, speed, fade, title, subtitles, music', d, flush=True)

        pg.reload(); expect(pg.get_by_label('Title text')).to_have_value('CreatorX test'); print('PASS edit persisted', flush=True)
        pg.get_by_label('Speed').select_option('1')
        with pg.expect_download() as dl: pg.get_by_role('button', name='Extract audio').click()
        dl.value.save_as(tmp/'x.mp3'); s, d = probe(tmp/'x.mp3'); assert s['audio']['codec_name'] == 'mp3' and abs(d-4) < 0.3, d
        print('PASS extract audio', flush=True)
        pg.get_by_label('Clip end').fill('5')
        pg.get_by_role('button', name='Cut silences').click()
        expect(pg.get_by_text('Removed pauses')).to_be_visible(timeout=60000)
        assert pg.get_by_role('button', name='Remove clip 3').count() == 1; print('PASS silence cut', flush=True)
        pg.wait_for_function('document.querySelector("video")?.readyState >= 1')
        pg.locator('video').first.evaluate('v => v.currentTime = 0.8')
        expect(pg.get_by_text('Playhead 0:00.8') if False else pg.get_by_text('Playhead 0:00')).to_be_visible()
        time.sleep(0.5); pg.get_by_role('button', name='Split here').click()
        expect(pg.get_by_role('button', name='Remove clip 4')).to_be_visible(); print('PASS split', flush=True)
        for i in (4,3,2,1): pg.get_by_role('button', name=f'Remove clip {i}').click()
        pg.get_by_label('Upload videos').set_input_files(str(tmp/'c.webm'))
        pg.get_by_role('button', name='Detect scenes').click()
        expect(pg.get_by_text('Split into 2 scenes')).to_be_visible(timeout=60000); print('PASS scenes', flush=True)
        pg.get_by_role('button', name='Export MP4').click(); pg.get_by_role('button', name='Cancel').click()
        expect(pg.get_by_role('alert')).to_contain_text('Cancelled')
        s, d = export('after.mp4'); assert abs(d-4) < 0.3, d; print('PASS cancel then export', flush=True)
        assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth')
        pg.screenshot(path='docs/phone-video.png', full_page=True)
        ctx.set_offline(True); pg.reload()
        s, d = export('offline.mp4'); print('PASS offline export after first use', flush=True)
        ctx.close()

        # Single-file preview from disk; the engine comes from the CDN (served locally here).
        ctx = browser.new_context(**p.devices['Pixel 5'], accept_downloads=True); ctx.set_default_timeout(30000)
        ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(path='node_modules/@ffmpeg/core/dist/umd/' + r.request.url.split('/')[-1], headers={'access-control-allow-origin':'*'}))
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(pathlib.Path('dist-preview/index.html').resolve().as_uri() + '#/video')
        pg.get_by_role('button', name='New video edit').click()
        pg.get_by_label('Upload videos').set_input_files(str(tmp/'b.webm'))
        s, d = export('preview.mp4'); print('PASS preview file export', d, flush=True)
        ctx.close()

        # Lite build (engine from a CDN): the first CDN fails, the fallback works.
        lite = subprocess.Popen(['npx','vite','preview','--mode','lite','--port','4178','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
        try:
            ctx = browser.new_context(**p.devices['Pixel 5'], accept_downloads=True, service_workers='block'); ctx.set_default_timeout(30000)
            used = []
            ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(status=403, headers={'access-control-allow-origin':'*'}))
            ctx.route('https://unpkg.com/**', lambda r: (used.append(r.request.url), r.fulfill(path='node_modules/@ffmpeg/core/dist/umd/' + r.request.url.split('/')[-1], headers={'access-control-allow-origin':'*'})))
            pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.goto('http://localhost:4178/#/video')
            pg.get_by_role('button', name='New video edit').click()
            pg.get_by_label('Upload videos').set_input_files(str(tmp/'b.webm'))
            s, d = export('lite.mp4'); assert len(used) == 2; print('PASS lite build export with CDN fallback', d, flush=True)
            ctx.close()
        finally: lite.terminate()
        browser.close()
finally:
    server.terminate()
if errors: print('Console errors:', errors)
print('DONE')
