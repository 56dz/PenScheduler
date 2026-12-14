"""标准库离线测试。仅使用临时生成的内存配置和工作区临时目录。"""
import hmac
import io
import json
import secrets
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from server import Handler, State, MAX_BODY

ROOT = Path(__file__).resolve().parent


class Contract(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=ROOT)
        self.addCleanup(temp.cleanup)
        self.password = secrets.token_urlsafe()
        self.key = secrets.token_hex()
        self.state = State({'PENLOG_SECRET': self.key, 'PENLOG_ADMIN_PASSWORD': self.password}, Path(temp.name))
        self.store = self.state.store
        self.store.page = ROOT / 'admin.html'

    def call(self, path, data=None, token=None, status=200, delta=0):
        # 通过真实 HTTP 解析器，仅 mock 传输层。
        method = 'GET' if data is None else 'POST'
        body = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode()
        if data is None:
            body = b''
        head = [f'{method} {path} HTTP/1.0', f'Content-Length: {len(body)}']
        if token:
            head.append('Authorization: Bearer ' + token)
        if path == '/api/upload':
            stamp = str(1800000000 + delta)
            signature = hmac.digest(self.key.encode(), body + stamp.encode(), 'sha256').hex()
            head.extend(['X-Timestamp: ' + stamp, 'X-Signature: ' + signature])
        stream = io.BytesIO(('\r\n'.join(head) + '\r\n\r\n').encode() + body)
        output = io.BytesIO()
        transport = SimpleNamespace(settimeout=lambda t: None, makefile=lambda *a: stream, sendall=output.write)
        with patch('server.time.time', return_value=1800000000):
            Handler(transport, ('127.0.0.1', 0), SimpleNamespace(state=self.state))
        headers, payload = output.getvalue().split(b'\r\n\r\n', 1)
        self.assertEqual(int(headers.split()[1]), status)
        self.assertIn(f'Content-Length: {len(payload)}'.encode(), headers)
        self.assertIn(b'Cache-Control: no-store', headers)
        return payload if path == '/admin' else json.loads(payload)

    def login(self):
        return self.call('/admin/api/login', {'password': self.password})['token']

    def test_no_defaults(self):
        for name in ('PENLOG_SECRET', 'PENLOG_ADMIN_PASSWORD'):
            with self.assertRaises(SystemExit):
                State({name: secrets.token_urlsafe()})
        self.assertFalse(self.store.ann.with_name('admin.json').exists())

    def test_public(self):
        self.assertEqual(self.call('/health'), {'ok': True})
        self.assertEqual(self.call('/api/announcement'), {'text': '', 'updated_at': ''})
        self.assertEqual(self.call('/admin'), self.store.page.read_bytes())

    def test_upload(self):
        raw = '{ "hardware": {"board":"RK3562_Y02_V0", "vrefresh":60}, "app":{"version":"中文"} }'.encode()
        result = self.call('/api/upload', raw, delta=-300)
        lid = result['id']
        self.assertEqual(result, {'ok': True, 'id': lid})
        self.assertRegex(lid, r'^\d{15}$')
        token = self.login()
        record = self.call('/admin/api/log/' + lid, token=token)
        self.assertEqual(record['data'], json.loads(raw))
        row, = self.call('/admin/api/logs', token=token)['logs']
        self.assertEqual(row, dict(id=lid, day=record['received_at'][:10], received_at=record['received_at'],
                                   model='X7 Pro', board='RK3562_Y02_V0', vrefresh=60, app_version='中文'))

    def test_partial(self):
        for data in ({'app': {}}, {'hardware': None}, {'hardware': {'board': '未登记'}}):
            result = self.call('/api/upload', data, delta=300)
            self.assertEqual(self.store.detail(result['id'])['data'], data)
        self.assertCountEqual([r['model'] for r in self.store.index()], ['未知机型', '未知机型', '未登记'])

    def test_boundaries(self):
        raw = b'{"app":{}}'.ljust(MAX_BODY)
        self.assertTrue(self.call('/api/upload', raw)['ok'])
        for body, status, delta, message in [(raw+b' ', 413, 0, 'body too large'), ({}, 400, 0, 'missing fields'),
                                              ([], 400, 0, 'bad structure'), ({}, 400, 301, 'timestamp expired')]:
            self.assertEqual(self.call('/api/upload', body, status=status, delta=delta),
                             {'ok': False, 'error': message})

    def test_announcement_logout(self):
        token = self.login()
        for text in ('本地\n测试', ''):
            saved = self.call('/admin/api/announcement', {'text': text}, token)['announcement']
            self.assertEqual(saved['text'], text)
            self.assertEqual(self.call('/api/announcement'), saved)
        self.assertTrue(self.call('/admin/api/logout', {}, token)['ok'])
        self.assertFalse(self.state.authorized(token))
        self.call('/admin/api/logs', status=401)

    def test_quota(self):
        with patch('server.time.monotonic', return_value=20) as clock:
            for _ in range(10):
                self.assertTrue(self.state.allow('/api/upload', 'local'))
            self.assertFalse(self.state.allow('/api/upload', 'local'))
            self.assertTrue(self.state.allow('/admin/api/login', 'local'))
            clock.return_value += 3600
            self.assertTrue(self.state.allow('/api/upload', 'local'))

    def test_proxy(self):
        req = SimpleNamespace(state=self.state, client_address=('127.0.0.1', 0),
                              headers={'X-Forwarded-For': '192.0.2.1'})
        self.assertEqual(Handler.client_ip(req), '127.0.0.1')
        self.state.proxy = True
        self.assertEqual(Handler.client_ip(req), '192.0.2.1')

    def test_expiry(self):
        with patch('server.time.monotonic', return_value=10) as clock:
            token = self.login()
            self.assertTrue(self.state.authorized(token))
            clock.return_value += 7 * 86400
            self.assertFalse(self.state.authorized(token))
            self.state.allow('/api/upload', 'local')
            self.assertFalse(self.state.sessions)

    def test_collision(self):
        rows = [{'app': {'version': i}} for i in range(12)]
        with patch('server.secrets.randbelow', return_value=0), ThreadPoolExecutor(4) as pool:
            ids = list(pool.map(self.store.append, rows))
        self.assertEqual(len(set(ids)), len(rows))
        self.assertEqual([self.store.detail(i)['data'] for i in ids], rows)

    def test_interrupted_save(self):
        old = self.store.announcement('初稿')
        with patch('server.os.replace', side_effect=OSError):
            with self.assertRaises(OSError):
                self.store.announcement('更新')
        self.assertEqual(self.store.announcement(), old)
        self.assertEqual(list(self.store.ann.parent.iterdir()), [self.store.ann])


if __name__ == '__main__':
    unittest.main()
