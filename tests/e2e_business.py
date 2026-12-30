"""Sales, QR, replies and all-sizes with a stand-in AI. Build with VITE_AI_URL=http://localhost:8787 first."""
import subprocess, time, pathlib, tempfile, zipfile, threading, json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect

class AI(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, body):
        self.send_response(200)
        for k, v in [('access-control-allow-origin','*'),('access-control-allow-headers','*'),('content-type','application/json')]: self.send_header(k, v)
        self.end_headers(); self.wfile.write(json.dumps(body).encode())
    def do_OPTIONS(self): self.send({})
    def do_GET(self): self.send({'ok': True, 'ai': True, 'pay': PAY})
    def do_POST(self):
        self.rfile.read(int(self.headers.get('content-length') or 0))
        self.send({'text': '{"replies":["Yes, it is KES [price].","Hello! Thank you for asking.","Shall I reserve one?"]}'})
PAY = 'sandbox'
api = ThreadingHTTPServer(('localhost', 8787), AI); threading.Thread(target=api.serve_forever, daemon=True).start()
web = subprocess.Popen(['npx','vite','preview','--port','4184','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)
URL, errors, tmp = 'http://localhost:4184/', [], pathlib.Path(tempfile.mkdtemp())
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(**p.devices['Pixel 5'], accept_downloads=True); ctx.set_default_timeout(20000)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        def fits(): assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'sideways scroll ' + pg.url
        def save(name, button):
            with pg.expect_download() as d: pg.get_by_role('button', name=button).click()
            d.value.save_as(tmp/name); return (tmp/name).read_bytes()
        pg.goto(URL + '#/documents'); pg.get_by_role('button', name='New', exact=True).click()
        pg.get_by_label('Your business').fill('Loyal DNL'); pg.get_by_label('Client').fill('Amina')
        pg.get_by_label('Item 1 description').fill('Poster'); pg.get_by_label('Item 1 price').fill('1500'); pg.wait_for_timeout(500)
        pg.goto(URL + '#/sales'); expect(pg.get_by_test_id('owed')).to_have_text('KES 1,500.00'); fits()
        pg.get_by_label('Client’s WhatsApp number').fill('0712345678')
        assert 'wa.me/254712345678' in pg.get_by_role('link', name='Send reminder on WhatsApp').get_attribute('href')
        pg.get_by_role('button', name='Mark as paid').click(); expect(pg.get_by_test_id('paid')).to_have_text('KES 1,500.00')
        assert save('r.pdf', 'Download receipt')[:4] == b'%PDF'
        assert b'Amina' in save('s.csv', 'Export to Excel (CSV)')
        pg.reload(); expect(pg.get_by_test_id('owed')).to_have_text('KES 0.00'); print('PASS sales', flush=True)

        pg.goto(URL + '#/tools'); pg.get_by_label('Your WhatsApp number').fill('0712345678')
        expect(pg.get_by_label('WhatsApp link', exact=True)).to_have_value('https://wa.me/254712345678?text=Hello%2C%20I%20would%20like%20to%20order.')
        assert save('q.png', 'Download QR code')[:4] == b'\x89PNG'; fits(); pg.screenshot(path='/tmp/qr.png', full_page=True); print('PASS qr and links', flush=True)

        pg.goto(URL + '#/replies'); pg.get_by_label('Customer’s message').fill('How much?'); pg.get_by_role('button', name='Write replies').click()
        expect(pg.get_by_text('Shall I reserve one?')).to_be_visible(); fits(); print('PASS replies', flush=True)

        pg.goto(URL + '#/image'); pg.get_by_role('button', name='New', exact=True).click(); pg.get_by_label('Headline').fill('SALE')
        save('z.zip', 'Download every size (ZIP)'); names = zipfile.ZipFile(tmp/'z.zip').namelist(); assert len(names) == 4, names
        fits(); print('PASS all sizes', flush=True)

        PAY = 'live'; pg.reload(); pg.goto(URL + '#/replies'); pg.reload()
        expect(pg.get_by_text('Customer replies is a Pro feature')).to_be_visible(); expect(pg.get_by_role('button', name='Write replies')).to_have_count(0)
        print('PASS locks once payments are live', flush=True)
        assert not errors, errors
        print('DONE', flush=True)
finally:
    web.terminate(); api.shutdown()
