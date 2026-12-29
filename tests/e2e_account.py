"""Accounts and cloud sync against a FAKE Supabase. Build with VITE_SUPABASE_URL=http://localhost:8788 first.
Database access rules are not exercised here; they live in Supabase."""
import subprocess, time, pathlib, tempfile, sys, json, threading, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

rows, users = {}, {}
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
        if path == '/rest/v1/cloud_projects':
            for r in (data if isinstance(data, list) else [data]):
                assert r.pop('user_id') == self.uid()
                rows.setdefault(self.uid(), {})[r['id']] = r
            return self.send(201)
        if path == '/rest/v1/rpc/delete_my_account':
            rows.pop(self.uid(), None); [users.pop(e) for e, u in list(users.items()) if u['id'] == self.uid()]
            return self.send(204)
        self.send(404, {})
    def do_PATCH(self):
        q, data = parse_qs(urlparse(self.path).query), self.body()
        rows.get(self.uid(), {}).get(q['id'][0][3:], {}).update(data); self.send(204)

api = ThreadingHTTPServer(('localhost', 8788), Fake)
threading.Thread(target=api.serve_forever, daemon=True).start()
web = subprocess.Popen(['npx','vite','preview','--port','4179','--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)
URL, errors = 'http://localhost:4179/', []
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

        one, a = page()
        make(a, 'Sales plan'); a.get_by_label('Draft notes').fill('Call Amina'); expect(a.get_by_text('Saved', exact=True)).to_be_visible()
        enter(a, 'd@x.ke', create=True); expect(a.get_by_text('Signed in as')).to_be_visible(); expect(a.get_by_text('1 sent')).to_be_visible(); fits(a)
        print('PASS create account and upload', flush=True)

        two, b = page()
        enter(b, 'd@x.ke'); expect(b.get_by_text('1 received')).to_be_visible()
        b.goto(URL + '#/projects'); b.get_by_role('link', name='Sales plan').click(); expect(b.get_by_label('Draft notes')).to_have_value('Call Amina')
        print('PASS second phone receives', flush=True)

        b.get_by_role('button', name='Delete project').click(); b.get_by_role('button', name='Delete permanently').click(); expect(b.get_by_role('heading', name='Projects')).to_be_visible()
        b.goto(URL + '#/account'); b.get_by_role('button', name='Sync now').click(); expect(b.get_by_text('1 sent')).to_be_visible()
        a.get_by_role('button', name='Sync now').click(); expect(a.get_by_text('0 sent, 0 received')).to_be_visible()
        assert rows['user1'] and all(r['deleted'] for r in rows['user1'].values())
        a.goto(URL + '#/projects'); expect(a.get_by_role('link', name='Sales plan')).to_be_visible()
        print('PASS delete removes cloud copy, other phone keeps its own', flush=True)

        make(a, 'Private A'); a.goto(URL + '#/account'); a.get_by_role('button', name='Sign out').click()
        enter(a, 'other@x.ke', create=True); expect(a.get_by_text('different account')).to_be_visible()
        assert not rows.get('user2'); fits(a); print('PASS no silent copy to a different account', flush=True)
        a.get_by_role('button', name='Delete account', exact=True).click(); a.get_by_role('dialog').get_by_role('button', name='Delete account').click()
        expect(a.get_by_text('Account deleted.')).to_be_visible(); assert 'other@x.ke' not in users; print('PASS delete account', flush=True)

        a.get_by_label('Email').fill('d@x.ke'); a.get_by_label('Password').fill('wrongpass1'); a.get_by_role('button', name='Sign in to my account').click()
        expect(a.get_by_role('alert')).to_contain_text('Invalid login'); print('PASS wrong password', flush=True)
        autoconfirm = False
        three, c = page(); c.goto(URL + '#/account'); c.get_by_role('button', name='Create account', exact=True).click()
        expect(c.get_by_text('New accounts aren’t open yet.')).to_be_visible(); expect(c.get_by_role('button', name='Create my account')).to_be_disabled(); print('PASS closed sign-up', flush=True)
        browser.close()
finally:
    web.terminate(); api.shutdown()
if errors: sys.exit('Errors: ' + '\n'.join(errors))
