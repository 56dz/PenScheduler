"""Offline localhost tests; no production network traffic or credentials."""
import ast
import copy
import hashlib
import hmac
import http.client
import importlib.util
import json
import os
from pathlib import Path
import socket
import sys
import tempfile
import threading
import time
import types
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import public_upload


def load_server(path, base):
    # AST substitution avoids touching production files/data during import.
    tree = ast.parse(path.read_text())
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'BASE' for t in node.targets):
            node.value = ast.Constant(str(base))
    ast.fix_missing_locations(tree)
    (base / 'data').mkdir(parents=True)
    salt = 'offline-salt'
    (base / 'data/admin.json').write_text(json.dumps({
        'salt': salt, 'hash': hashlib.sha256((salt + 'offline-password').encode()).hexdigest()}))
    module = types.ModuleType('offline_penlog')
    module.__file__ = str(path)
    exec(compile(tree, str(path), 'exec'), module.__dict__)
    return module


REPORT = {'hardware': {'board': 'RK3562_Y02_V0', 'vrefresh': 60},
          'app': {'version': '1.0.8'},
          'fps': {'probe': {'ok': True, 'ticks10': 20, 'ticks60': 120,
                            'ratio': 6, 'effective': True}},
          'client_time': '2026-12-14T12:00:00.000Z'}


class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        os.environ['PENLOG_SECRET'] = 'offline-test-only-secret'
        cls.mod = load_server(Path(os.environ.get('PENLOG_TEST_SERVER', HERE / 'server.py')), Path(cls.tmp.name))
        cls.mod.Handler.log_message = lambda *args: None
        cls.server = cls.mod.ThreadingHTTPServer(('127.0.0.1', 0), cls.mod.Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()
        cls.tmp.cleanup()

    def setUp(self):
        self.mod._rate.clear()

    def call(self, path='/api/upload-public', obj=REPORT, *, raw=None, headers=None):
        data = json.dumps(obj).encode() if raw is None else raw
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        try:
            conn.request('POST', path, data, {'Content-Type': 'application/json', **(headers or {})})
            response = conn.getresponse()
            return response.status, json.loads(response.read())
        finally:
            conn.close()

    def signed(self, raw, timestamp=None, signature=None):
        timestamp = str(int(time.time())) if timestamp is None else timestamp
        signature = signature if signature is not None else hmac.new(
            b'offline-test-only-secret', raw + timestamp.encode(), hashlib.sha256).hexdigest()
        return self.call('/api/upload', raw=raw, headers={'X-Timestamp': timestamp, 'X-Signature': signature})

    def test_unsigned_accepted_and_unverified_storage(self):
        code, body = self.call()
        self.assertEqual(code, 200)
        self.assertTrue(body['ok'])
        records = [json.loads(p.read_text()) for p in Path(self.mod.LOGS).glob('*/*.json')]
        record = next(r for r in records if r['id'] == body['id'])
        self.assertEqual(record['data'], REPORT)
        self.assertEqual(record['source'], 'public-unverified')
        self.assertFalse(record['authenticated'])
        self.assertNotIn('ip', record)
        self.assertTrue(any(r['id'] == body['id'] for r in self.mod.list_logs()))

    def test_no_key_dependency(self):
        previous = self.mod.APP_SECRET
        self.mod.APP_SECRET = None
        try:
            self.assertEqual(self.call()[0], 200)
        finally:
            self.mod.APP_SECRET = previous

    def test_legacy_signed_raw_bytes_and_structure(self):
        raw = '{ "hardware": {"board": "RK3562_Y02_V0"}, "app": {"version":"旧版"}, "user_note":"历史数据" }'.encode()
        code, body = self.signed(raw)
        self.assertEqual(code, 200)
        self.assertTrue(body['ok'])
        self.assertEqual(self.signed(b'{"app":{}}')[0], 200)
        self.assertEqual(self.signed(raw, signature='wrong')[0], 403)
        self.assertEqual(self.signed(raw, timestamp='0')[0], 400)
        self.assertEqual(self.call('/api/upload')[0], 400)

    def test_shared_ten_per_hour_and_expiry(self):
        for i in range(5):
            self.assertEqual(self.signed(b'{"app":{}}')[0], 200)
            self.assertEqual(self.call()[0], 200)
        self.assertEqual(self.call()[0], 429)
        self.assertEqual(self.signed(b'{"app":{}}')[0], 429)
        self.mod._rate['127.0.0.1'] = [time.time() - 3601] * 10
        self.assertEqual(self.call()[0], 200)

    def test_rejections_count_towards_rate(self):
        for _ in range(10):
            self.assertEqual(self.call(raw=b'{}')[0], 400)
        self.assertEqual(self.call()[0], 429)

    def test_length_limit_exact_boundary_and_content_type(self):
        raw = json.dumps(REPORT).encode()
        self.assertEqual(self.call(raw=raw + b' ' * (self.mod.MAX_BODY - len(raw)))[0], 200)
        self.assertEqual(self.call(raw=b' ' * (self.mod.MAX_BODY + 1))[0], 413)
        self.assertEqual(self.call(headers={'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(self.call(headers={'Content-Length': '-1'})[0], 400)
        self.assertEqual(self.call(headers={'Content-Length': 'nonsense'})[0], 400)
        self.assertEqual(self.call(raw=b'')[0], 400)
        self.assertEqual(self.call(headers={'Transfer-Encoding': 'chunked'})[0], 400)

    def test_invalid_json_and_version(self):
        for raw in (b'[]', b'null', b'{', b'\xff', b'{"app":{},"hardware":{}}',
                    b'{"app":{"version":"1.0.8","version":"1.0.8"},"hardware":{}}',
                    b'{"app":{"version":"1.0.8"},"hardware":{"vrefresh":NaN}}'):
            self.mod._rate.clear()
            self.assertEqual(self.call(raw=raw)[0], 400)
        for version in ('', 'garbage', '1.0', '1.0.8@example.org', None, 108):
            self.mod._rate.clear()
            report = copy.deepcopy(REPORT)
            report['app']['version'] = version
            self.assertEqual(self.call(obj=report)[0], 400)

    def test_private_keys_and_group_types_rejected(self):
        changes = [({'serial': '123456789012345'},), ({'authenticated': True},),
                   ({'client_time': '2026-01-01'},),
                   ({'hardware': {'serial_number': 'private'}},),
                   ({'engine': {'nested': {'api_key': 'private'}}},),
                   ({'app': {'version': '1.0.8', 'MAC_Address': 'private'}},),
                   ({'fps': []},), ({'app': None},)]
        for (update,) in changes:
            self.mod._rate.clear()
            report = copy.deepcopy(REPORT)
            report.update(update)
            self.assertEqual(self.call(obj=report)[0], 400, update)

    def test_complete_synthetic_report_roundtrip_unknown_board_note(self):
        # Fixture is generated from collectInfo with synthetic inputs only.
        path = HERE.parent / 'evidence/synthetic.json'
        report = json.loads(path.read_text())
        report['hardware']['board'] = 'FUTURE_Atlas9_V4'
        report['user_note'] = '未知板型首次上报，60 档尚未确认；希望保留完整诊断。'
        code, result = self.call(obj=report)
        self.assertEqual(code, 200)
        records = [json.loads(p.read_text()) for p in Path(self.mod.LOGS).glob('*/*.json')]
        record = next(r for r in records if r['id'] == result['id'])
        self.assertEqual(record['data'], report)
        self.assertIn('drm_state_raw', record['data']['engine'])
        self.assertIn('connectors', record['data']['app'])
        self.assertEqual(record['data']['diagnostics']['profile'], 'detailed-v2')
        self.assertTrue(any(r['id'] == result['id'] for r in self.mod.list_logs()))

    def test_note_and_iso_timestamp_boundaries(self):
        for note, expected in [('', 200), ('字' * 200, 200), ('字' * 201, 400), (None, 400)]:
            report = copy.deepcopy(REPORT)
            report['user_note'] = note
            self.assertEqual(self.call(obj=report)[0], expected)
        for stamp, expected in [('2026-01-02T03:04:05+08:00', 200),
                                ('2026-02-30T03:04:05Z', 400), ('yesterday', 400)]:
            report = copy.deepcopy(REPORT)
            report['client_time'] = stamp
            self.assertEqual(self.call(obj=report)[0], expected)

    def test_depth_size_key_and_node_budgets(self):
        cases = []
        deep = {}
        for _ in range(10):
            deep = {'child': deep}
        cases.extend([{'nested': deep}, {'raw': 'x' * 12289}, {'items': [0] * 257},
                      {f'key{i}': 1 for i in range(129)}, {'bad-key': 'value'},
                      {'x' * 65: 1}, {'number': 1e300}, {'bad': '\ud800'},
                      {'many': {f'key{i}': list(range(100)) for i in range(45)}},
                      {f'group{i}': {f'key{j}': 0 for j in range(110)} for i in range(10)}])
        for fields in cases:
            self.mod._rate.clear()
            report = copy.deepcopy(REPORT)
            report['engine'] = fields
            self.assertEqual(self.call(obj=report)[0], 400)

    def test_duplicate_content_length_rejected(self):
        raw = json.dumps(REPORT).encode()
        with socket.create_connection(('127.0.0.1', self.server.server_port), timeout=3) as conn:
            conn.sendall(b'POST /api/upload-public HTTP/1.0\r\nHost: localhost\r\n'
                         b'Content-Type: application/json\r\nContent-Length: 1\r\n'
                         b'Content-Length: ' + str(len(raw)).encode() + b'\r\n\r\n' + raw)
            self.assertIn(b' 400 ', conn.recv(4096).split(b'\r\n', 1)[0])

    def test_public_namespace_and_unknown_board(self):
        code, body = self.call()
        self.assertEqual(code, 200)
        self.assertRegex(body['id'], r'^\d{12}p[0-9a-f]{16}$')
        self.assertNotRegex(self.signed(b'{"app":{}}')[1]['id'], r'p')
        report = copy.deepcopy(REPORT)
        report['hardware']['board'] = 'FUTURE_Atlas9_V4'
        self.assertEqual(self.call(obj=report)[0], 200)
        report['hardware']['board'] = ''
        report['hardware']['direction'] = 90
        report['engine'] = {'display_backend': 'direct-drm(?)'}
        report['fps']['probe']['err'] = 'pid_unavailable'
        self.assertEqual(self.call(obj=report)[0], 200)

    def test_admin_and_announcement_smoke(self):
        code, body = self.call('/admin/api/login', {'password': 'offline-password'})
        self.assertEqual(code, 200)
        token = body['token']
        code, _ = self.call('/admin/api/announcement', {'text': 'offline'},
                            headers={'Authorization': 'Bearer ' + token})
        self.assertEqual(code, 200)
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port)
        conn.request('GET', '/api/announcement')
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        self.assertEqual(json.loads(response.read())['text'], 'offline')
        conn.close()
        self.assertEqual(self.call('/admin/api/announcement', {'text': 'no'})[0], 401)


if __name__ == '__main__':
    unittest.main(verbosity=2)
