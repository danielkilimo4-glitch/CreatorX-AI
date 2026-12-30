"""Accounts and cloud sync against a FAKE Supabase. Build with VITE_SUPABASE_URL=http://localhost:8788 first.
Database access rules are not exercised here; they live in Supabase."""
import uuid, subprocess, time, pathlib, tempfile, sys, json, threading, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

rows, users, shares = {}, {}, {}
autoconfirm = True
class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body=None):
        self.send_response(code)
        for k, v in [('access-control-allow-origin','*'),('access-control-allow-headers','*'),('access-control-allow-methods','GET,POST,PATCH,DELETE,OPTIONS'),('content-type','application/json')]: self.send_header(k, v)
        self.end_headers()
        if body is not None: self.wfile.write(json.dumps(body).encode())
    def body(self): return json.loads(self.rfile.read(int(self.headers.get('content-length') or 0)) or b'null')
    def uid(self): return self.headers.get('authorization','').split(' ')[-1].split('.')[0]
    def session(self, email):
        u = {'id': users[email]['id'], 'email': email, 'aud': 'authenticated', 'role': 'authenticated'}
        return {'access_token': u['id'] + '.x.y', 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time()) + 3600, 'user': u}
    def do_OPTIONS(self): self.send(204)
    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/auth/v1/settings': return self.send(200, {'disable_signup': False, 'mailer_autoconfirm': autoconfirm})
        if path == '/rest/v1/shares': return self.send(200, [dict(v) for v in shares.values() if v['owner'] == self.uid()])
        if path == '/rest/v1/cloud_projects': return self.send(200, list(rows.get(self.uid(), {}).values()))
        self.send(404, {})
    def do_POST(self):
        path, data = urlparse(self.path).path, self.body()
        if path == '/auth/v1/signup':
            users[data['email']] = {'id': f'user{len(users)+1}', 'password': data['password']}
            return self.send(200, self.session(data['email']))
        if path == '/auth/v1/token':
            u = users.get(data.get('email'))
            if not u or u['password'] != data['password']: return self.send(400, {'error_code': 'invalid_credentials', 'msg': 'Invalid login credentials'})
            return self.send(200, self.session(data['email']))
        if path == '/auth/v1/logout': return self.send(204)
        if path == '/rest/v1/shares':
            t = str(uuid.uuid4()); shares[t] = dict(data, token=t, owner=self.uid(), status='waiting', reply_name='', reply_comment='', created_at='2026-12-30T10:00:00Z', expires_at='2099-01-01T00:00:00Z')
            return self.send(201, {'token': t})
        if path == '/rest/v1/rpc/get_share':
            v = shares.get(data['share_token']); return self.send(200, [v] if v else [])
        if path == '/rest/v1/rpc/respond_share':
            v = shares.get(data['share_token'])
            if v: v.update(status=data['answer'], reply_name=data['who'], reply_comment=data['note'])
            return self.send(200, bool(v))
        if path == '/rest/v1/cloud_projects':
            for r in (data if isinstance(data, list) else [data]):
                assert r.pop('user_id') == self.uid()
                rows.setdefault(self.uid(), {})[r['id']] = r
            return self.send(201)
        if path == '/rest/v1/rpc/delete_my_account':
            rows.pop(self.uid(), None); [users.pop(e) for e, u in list(users.items()) if u['id'] == self.uid()]
            return self.send(204)
        self.send(404, {})
    def do_DELETE(self):
        t = parse_qs(urlparse(self.path).query)['token'][0][3:]; shares.pop(t, None); self.send(204)
    def do_PATCH(self):
        q, data = parse_qs(urlparse(self.path).query), self.body()
        rows.get(self.uid(), {}).get(q['id'][0][3:], {}).update(data); self.send(204)

api = ThreadingHTTPServer(('localhost', 8788), Fake)
threading.Thread(target=api.serve_forever, daemon=True).start()
web = subprocess.Popen(['npx','vite','preview','--port','4182','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)
URL, errors = 'http://localhost:4182/', []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        def page():
            ctx = browser.new_context(**p.devices['Pixel 5']); ctx.set_default_timeout(20000)
            pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); return ctx, pg
        def fits(pg): assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'sideways scroll'
        def enter(pg, email, create=False):
            pg.goto(URL + '#/account')
            if create: pg.get_by_role('button', name='Create account', exact=True).click()
            pg.get_by_label('Email').fill(email); pg.get_by_label('Password').fill('password123')
            pg.get_by_role('button', name='Create my account' if create else 'Sign in to my account').click()
        def make(pg, name):
            pg.goto(URL + '#/projects/new'); pg.get_by_label('Name').fill(name); pg.get_by_role('button', name='Create project').click()
            expect(pg.get_by_role('heading', name=name)).to_be_visible()

        me, a = page()
        enter(a, 'd@x.ke', create=True); expect(a.get_by_text('Signed in as')).to_be_visible()
        a.goto(URL + '#/documents'); a.get_by_role('button', name='New', exact=True).click()
        a.get_by_label('Your business').fill('Loyal DNL'); a.get_by_label('Client').fill('Amina')
        a.get_by_label('Item 1 description').fill('Poster design'); a.get_by_label('Item 1 price').fill('1500')
        a.get_by_role('button', name='Create PDF').click()
        a.get_by_role('button', name='Send to client for approval').click(); a.get_by_role('button', name='Create link').click()
        link = a.get_by_label('Client link').input_value(); assert '#/share/' in link; fits(a)
        print('PASS invoice link created', flush=True)

        client, c = page()
        c.goto(link); expect(c.get_by_role('heading', name='Invoice 001 from Loyal DNL')).to_be_visible(); expect(c.get_by_text('TOTAL')).to_be_visible(); fits(c)
        expect(c.get_by_role('navigation')).to_have_count(0)
        with c.expect_download() as dl: c.get_by_role('button', name='Download the PDF').click()
        assert pathlib.Path(dl.value.path()).read_bytes()[:4] == b'%PDF'
        c.get_by_role('button', name='Ask for changes').click(); expect(c.get_by_text('Enter your name.')).to_be_visible()
        c.get_by_label('Your name').fill('Amina'); c.get_by_label('Comment').fill('Make it 1400'); c.get_by_role('button', name='Ask for changes').click()
        expect(c.get_by_text('Changes requested')).to_be_visible()
        c.get_by_role('button', name='Approve').click(); expect(c.get_by_text('Approved', exact=True)).to_be_visible(); expect(c.get_by_role('button', name='Approve')).to_have_count(0)
        c.screenshot(path='/tmp/share.png', full_page=True)
        print('PASS client views, comments, approves', flush=True)

        a.goto(URL + '#/links'); expect(a.get_by_text('Approved · Amina')).to_be_visible(); fits(a)
        a.get_by_role('button', name='Delete').click(); a.get_by_role('button', name='Delete').last.click()
        expect(a.get_by_text('No links yet')).to_be_visible()
        c.reload(); expect(c.get_by_text('This link doesn')).to_be_visible()
        print('PASS sender sees answer and deletes', flush=True)

        a.goto(URL + '#/image'); a.get_by_role('button', name='New', exact=True).click(); a.get_by_label('Headline').fill('SALE')
        a.get_by_role('button', name='Create image').click()
        a.get_by_role('button', name='Send to client for approval').click(); a.get_by_role('button', name='Create link').click()
        c.goto(a.get_by_label('Client link').input_value()); expect(c.locator('main img')).to_be_visible(); fits(c)
        assert all(len(v['data']) <= 900000 for v in shares.values())
        print('PASS poster link', flush=True)
        assert not errors, errors
        print('DONE', flush=True)
finally:
    web.terminate(); api.shutdown()
