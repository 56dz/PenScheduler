"""PenLog 兼容候选。单进程，配置仅在启动时加载。"""
import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import tempfile
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE = Path('/opt/penlog')
MAX_BODY = 256 * 1024
DAY = 86400
ZONE = timezone(timedelta(hours=8))
MODELS = {
    'RK3562_Y02_V0': 'X7 Pro', 'RK3562_Y03_V0': 'X7',
    'RK3562_Y07_V0': 'X7P 长续航', 'RK3562_Melon_V0': 'X6P',
    'RK3562_Olive_V0': '答疑笔 space one', 'RK3562_Orange_V0': '答疑笔 space X',
    'RK3326_Y05_V0': '听力宝 Y05', 'Cherry-3566_V0': 'X3S', 'RK3566_Cherry_V0': 'X3S (Cherry)',
    'Almond_V0': 'P5', 'RK3562_Melon_pro_V0': 'X6 Pro (Melon Pro)',
}


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False).encode()


def read(path):
    obj = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(obj, dict):
        raise ValueError
    encode(obj)  # 确认历史记录可用 UTF-8 返回
    return obj


def save(path, obj, *, replace=False):
    # 发布完整文件。日志禁止覆盖，公告以最后一次替换为准。
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(encode(obj))
            f.flush()
            os.fsync(f.fileno())
            if replace:
                os.replace(tmp, path)
            else:
                os.link(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)


class Store:
    def __init__(self, base):
        self.logs = base / 'data/logs'
        self.ann = base / 'data/announcement.json'
        self.page = base / 'static/admin.html'

    def announcement(self, text=None):
        if text is not None:
            obj = {'text': text, 'updated_at': datetime.now(ZONE).strftime('%Y-%m-%d %H:%M')}
            save(self.ann, obj, replace=True)
            return obj
        try:
            return read(self.ann)
        except (OSError, ValueError, RecursionError):
            return {'text': '', 'updated_at': ''}

    def append(self, data):
        now = datetime.now(ZONE)
        folder = self.logs / now.strftime('%Y-%m-%d')
        start = secrets.randbelow(900)
        for offset in range(900):
            lid = now.strftime('%Y%m%d%H%M') + str(100 + (start + offset) % 900)
            path = folder / (lid + '.json')
            if path.exists():
                continue
            try:
                save(path, {'id': lid, 'received_at': now.strftime('%Y-%m-%d %H:%M:%S'), 'data': data})
                return lid
            except FileExistsError:
                continue
        raise OSError('log minute full')

    def detail(self, lid):
        if re.fullmatch('[0-9]{15}', lid):
            folder = f'{lid[:4]}-{lid[4:6]}-{lid[6:8]}'
            try:
                return read(self.logs / folder / (lid + '.json'))
            except (FileNotFoundError, ValueError, RecursionError):
                pass
        return None

    def index(self):
        def mapping(value):
            return value if isinstance(value, dict) else {}

        for path in sorted(self.logs.glob('????-??-??/*.json'), reverse=True):
            try:
                row = read(path)
            except (ValueError, OSError, RecursionError):
                continue
            data = mapping(row.get('data'))
            hw = mapping(data.get('hardware'))
            board = hw.get('board') if isinstance(hw.get('board'), str) else ''
            yield dict(id=row.get('id'), day=path.parent.name, received_at=row.get('received_at'),
                       model=MODELS.get(board, board or '未知机型'), board=board,
                       vrefresh=hw.get('vrefresh'), app_version=mapping(data.get('app')).get('version'))


class State:
    def __init__(self, env, base=BASE):
        if not env.get('PENLOG_SECRET') or not env.get('PENLOG_ADMIN_PASSWORD'):
            raise SystemExit('需设置 PENLOG_SECRET 和 PENLOG_ADMIN_PASSWORD')
        self.secret = env['PENLOG_SECRET'].encode()
        self.admin = hashlib.sha256(env['PENLOG_ADMIN_PASSWORD'].encode()).digest()
        self.proxy = env.get('PENLOG_TRUST_PROXY') == '1'
        self.store = Store(base)
        self.lock = threading.Lock()
        self.sessions = {}
        self.hits = {}
        self.next_gc = 0

    def allow(self, route, ip):
        window = 3600 if route == '/api/upload' else 300
        with self.lock:
            now = time.monotonic()
            if now >= self.next_gc:
                self.hits = {k: v for k, v in self.hits.items() if v[-1] > now}
                self.sessions = {k: v for k, v in self.sessions.items() if v > now}
                self.next_gc = now + 60
            key = (route, ip)
            active = [exp for exp in self.hits.get(key, ()) if exp > now]
            if len(active) >= 10:
                return False
            self.hits[key] = active + [now + window]
            return True

    def login(self, password):
        if not hmac.compare_digest(hashlib.sha256(password.encode()).digest(), self.admin):
            return None
        token = secrets.token_urlsafe(24)
        with self.lock:
            self.sessions[token] = time.monotonic() + DAY * 7
        return token

    def authorized(self, token, revoke=False):
        with self.lock:
            until = self.sessions.get(token, 0)
            if revoke:
                self.sessions.pop(token, None)
            return until > time.monotonic()


class Rejected(Exception):
    pass


class Handler(BaseHTTPRequestHandler):
    server_version = 'PenLog/1.0'
    timeout = 20

    def log_message(self, *args):
        pass  # 不记录 URL、头部或正文

    def handle_api(self):
        self.state = self.server.state
        self.store = self.state.store
        self.route = urlparse(self.path).path
        try:
            response = self.get() if self.command == 'GET' else self.post()
            code = 200
        except Rejected as err:
            code, message = err.args
            response = {'error': message}
            if self.route == '/api/upload':
                response['ok'] = False
        except OSError:
            code, response = 503, {'ok': False, 'error': 'service unavailable'}
        html = isinstance(response, bytes)
        content = response if html else encode(response)
        self.send_response(code)
        self.send_header('Content-Type', ('text/html' if html else 'application/json') + '; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        if not self.route.startswith('/admin'):
            self.send_header('Access-Control-Allow-Origin', '*')
        if html:
            self.send_header('X-Frame-Options', 'DENY')
        self.end_headers()
        self.wfile.write(content)

    do_GET = do_POST = handle_api

    def require_admin(self, revoke=False):
        token = self.headers.get('Authorization', '').removeprefix('Bearer ').strip()
        if not self.state.authorized(token, revoke):
            raise Rejected(401, 'unauthorized')

    def get(self):
        if self.route == '/api/announcement':
            return self.store.announcement()
        if self.route == '/health':
            return {'ok': True}
        if self.route == '/admin':
            try:
                return self.store.page.read_bytes()
            except FileNotFoundError:
                raise Rejected(404, 'admin page missing')
        if self.route == '/admin/api/logs':
            self.require_admin()
            return {'logs': list(self.store.index())}
        if self.route.startswith('/admin/api/log/'):
            self.require_admin()
            obj = self.store.detail(self.route[len('/admin/api/log/'):])
            if obj is not None:
                return obj
        raise Rejected(404, 'not found')

    def body(self):
        lengths = self.headers.get_all('Content-Length', ['0'])
        if (len(lengths) != 1 or 'Transfer-Encoding' in self.headers
                or not re.fullmatch('[0-9]{1,16}', lengths[0].strip())):
            raise Rejected(400, 'bad length')
        size = int(lengths[0])
        if size > MAX_BODY:
            raise Rejected(413, 'body too large')
        raw = self.rfile.read(size)
        if len(raw) != size:
            raise Rejected(400, 'bad length')
        return raw

    def verify(self, raw):
        ts = self.headers.get('X-Timestamp', '')
        try:
            timestamp = int(ts)
        except ValueError:
            raise Rejected(400, 'bad timestamp')
        if not timestamp - 300 <= time.time() <= timestamp + 300:
            raise Rejected(400, 'timestamp expired')
        expected = hmac.new(self.state.secret, raw + ts.encode(), hashlib.sha256).hexdigest()
        sig = self.headers.get('X-Signature', '')
        if not sig.isascii() or not hmac.compare_digest(sig, expected):
            raise Rejected(403, 'bad signature')

    def client_ip(self):
        if self.state.proxy:
            try:
                return str(ipaddress.ip_address(self.headers.get('X-Forwarded-For', '').strip()))
            except ValueError:
                pass
        return self.client_address[0]

    def post(self):
        upload = self.route == '/api/upload'
        if upload or self.route == '/admin/api/login':
            if not self.state.allow(self.route, self.client_ip()):
                raise Rejected(429, 'too many requests')
        elif self.route == '/admin/api/logout':
            self.require_admin(revoke=True)
            return {'ok': True}
        elif self.route == '/admin/api/announcement':
            self.require_admin()
        else:
            raise Rejected(404, 'not found')
        raw = self.body()
        if upload:
            self.verify(raw)
        try:
            obj = json.loads(raw.decode())
            if not isinstance(obj, dict):
                raise Rejected(400, 'bad structure' if upload else 'bad json')
            encode({'data': obj})
        except (ValueError, RecursionError):
            raise Rejected(400, 'bad json')
        if upload:
            if 'hardware' not in obj and 'app' not in obj:
                raise Rejected(400, 'missing fields')
            return {'ok': True, 'id': self.store.append(obj)}
        if self.route == '/admin/api/login':
            pwd = obj.get('password', '')
            if not isinstance(pwd, str):
                raise Rejected(400, 'bad json')
            token = self.state.login(pwd)
            if not token:
                raise Rejected(403, 'bad password')
            return {'ok': True, 'token': token}
        text = obj.get('text', '')
        if not isinstance(text, str):
            raise Rejected(400, 'bad json')
        return {'ok': True, 'announcement': self.store.announcement(text)}


if __name__ == '__main__':
    config = State(os.environ)
    with ThreadingHTTPServer(('127.0.0.1', 3100), Handler) as service:
        service.state = config
        service.serve_forever()
