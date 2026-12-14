#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
笔上调度 · 日志收集服务
零依赖（Python 3 标准库），供 log.676767767.xyz 使用

接口：
  POST /api/upload          旧客户端 HMAC 上传
  POST /api/upload-public   完整无签名公开诊断（来源未认证）
  GET  /api/announcement    读取公告（公开）
  POST /admin/api/login     管理员登录
  GET  /admin/api/logs      日志列表（需 token）
  GET  /admin/api/log/<id>  日志详情（需 token）
  POST /admin/api/announcement  发布公告（需 token）
  GET  /admin               管理后台页面

设计原则：
  - 公开入口阻断专用凭据/标识字段；用户备注与技术文本不保证无隐私
  - 旧接口保留 HMAC；公开接口用结构预算、共享限流与体积限制
  - 日志永久保留，按日期分目录
"""
import os
import sys
import json
import hmac
import time
import hashlib
import secrets
import threading
import urllib.parse
import public_upload
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from datetime import datetime, timezone, timedelta

# ── 配置 ──────────────────────────────────────────────
BASE = '/opt/penlog'
DATA = os.path.join(BASE, 'data')
LOGS = os.path.join(DATA, 'logs')
STATIC = os.path.join(BASE, 'static')
PORT = 3100
HOST = '127.0.0.1'

# 仅旧版签名客户端使用；服务端从环境加载，公开客户端无需此密钥
APP_SECRET = os.environ['PENLOG_SECRET']
# 管理员密码，首次启动生成
ADMIN_FILE = os.path.join(DATA, 'admin.json')
ANN_FILE = os.path.join(DATA, 'announcement.json')

# 板型 → 对外型号映射（可随时补充，无需改 APP）
BOARD_MODEL = {
    # ── 已验证：60Hz + 帧率生效（ratio 2.6~4.3）──
    'RK3562_Y02_V0':     'X7 Pro',
    'RK3562_Y02-1_V0':   'X7 / X7P 长续航',
    'RK3562_Y03_V0':     'X7',
    'RK3562_Y07_V0':     'X7P 长续航',
    'RK3562_Olive_V0':   '答疑笔 space one',
    'RK3562_Orange_V0':  '答疑笔 space X',
    'RK3562_Y05_V1':     '听力宝 Y05',
    # ── 已实测：有 falcon 但无 setRenderConfig 路由（ratio 0.77）──
    'RK3562_Melon_V0':   'X6P (Melon)',
    'RK3562_Melon_pro_V0': 'X6 Pro (Melon Pro)',
    # ── 已实测：无 falcon 引擎（ratio 0.89~1.5）──
    'Almond_V0':         'P5 (Almond/RK3566)',
    'RK3566_Cherry_V0':  'Cherry-3566',
    'Cherry-3566_V0':    'Cherry-3566',
    # ── 32 位，未验证 ──
    'RK3326_Y05_V0':     '听力宝 Y05(32位)',
}

def model_name(board):
    if not board:
        return '未知机型'
    if board in BOARD_MODEL:
        return BOARD_MODEL[board]
    return board   # 未映射的显示原始代号，方便后续补充

MAX_BODY = 256 * 1024          # 单次上传上限 256KB
RATE_LIMIT = 10                # 每 IP 每小时次数
RATE_WINDOW = 3600
TS_TOLERANCE = 300             # 时间戳容差（秒），防重放

os.makedirs(LOGS, exist_ok=True)

# ── 限流（内存，重启清空）──────────────────────────────
_rate = {}
_rate_lock = threading.Lock()

def rate_check(ip):
    now = time.time()
    with _rate_lock:
        arr = [t for t in _rate.get(ip, []) if now - t < RATE_WINDOW]
        if len(arr) >= RATE_LIMIT:
            _rate[ip] = arr
            return False
        arr.append(now)
        _rate[ip] = arr
        return True

# ── 管理员 ─────────────────────────────────────────────
def load_admin():
    if os.path.exists(ADMIN_FILE):
        with open(ADMIN_FILE) as f:
            return json.load(f)
    pwd = secrets.token_urlsafe(12)
    salt = secrets.token_hex(16)
    h = hashlib.sha256((salt + pwd).encode()).hexdigest()
    obj = {'salt': salt, 'hash': h, 'password_plain': pwd}
    with open(ADMIN_FILE, 'w') as f:
        json.dump(obj, f, indent=2)
    os.chmod(ADMIN_FILE, 0o600)
    print('[INIT] 管理员密码: %s' % pwd, file=sys.stderr)
    return obj

ADMIN = load_admin()
_sessions = {}   # token -> expire_ts
_sess_lock = threading.Lock()

def make_token():
    tk = secrets.token_urlsafe(24)
    with _sess_lock:
        _sessions[tk] = time.time() + 86400 * 7
    return tk

def check_token(tk):
    with _sess_lock:
        exp = _sessions.get(tk)
        if not exp:
            return False
        if time.time() > exp:
            del _sessions[tk]
            return False
        return True

# ── 日志存储 ───────────────────────────────────────────
def save_log(payload, ip):
    ts = datetime.now(timezone(timedelta(hours=8)))
    day = ts.strftime('%Y-%m-%d')
    d = os.path.join(LOGS, day)
    os.makedirs(d, exist_ok=True)
    lid = ts.strftime('%Y%m%d%H%M') + str(secrets.randbelow(900) + 100)
    rec = {
        'id': lid,
        'received_at': ts.strftime('%Y-%m-%d %H:%M:%S'),
        # 不记录 IP：属于用户隐私
        'data': payload,
    }
    path = os.path.join(d, lid + '.json')
    with open(path, 'w') as f:
        json.dump(rec, f, ensure_ascii=False, indent=2)
    return lid

def list_logs():
    out = []
    if not os.path.isdir(LOGS):
        return out
    for day in sorted(os.listdir(LOGS), reverse=True):
        dp = os.path.join(LOGS, day)
        if not os.path.isdir(dp):
            continue
        for fn in sorted(os.listdir(dp), reverse=True):
            if not fn.endswith('.json'):
                continue
            try:
                with open(os.path.join(dp, fn)) as f:
                    r = json.load(f)
                dd = r.get('data', {})
                hw = dd.get('hardware', {})
                board = hw.get('board') or ''
                fpsd = dd.get('fps', {})
                pr = fpsd.get('probe', {}) or {}
                out.append({
                    'id': r.get('id'),
                    'day': day,
                    'received_at': r.get('received_at'),
                    'model': model_name(board),
                    'board': board,
                    'vrefresh': hw.get('vrefresh'),
                    'app_version': dd.get('app', {}).get('version'),
                    # 三个帧率放在一起便于横向对比
                    'user_fps': fpsd.get('user_set_fps') or fpsd.get('recorded_fps') or 0,
                    'probe_ratio': pr.get('ratio'),
                    'probe_effective': pr.get('effective'),
                })
            except Exception:
                continue
    return out

# ── 公告 ───────────────────────────────────────────────
def get_announcement():
    if not os.path.exists(ANN_FILE):
        return {'text': '', 'updated_at': ''}
    try:
        with open(ANN_FILE) as f:
            return json.load(f)
    except Exception:
        return {'text': '', 'updated_at': ''}

def set_announcement(text):
    obj = {
        'text': text,
        'updated_at': datetime.now(timezone(timedelta(hours=8))).strftime('%Y-%m-%d %H:%M'),
    }
    with open(ANN_FILE, 'w') as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
    return obj


class Handler(BaseHTTPRequestHandler):
    server_version = 'PenLog/1.0'

    def log_message(self, fmt, *args):
        sys.stderr.write('[%s] %s\n' % (self.address_string(), fmt % args))

    # ── 工具 ──
    def _send(self, code, body, ctype='application/json; charset=utf-8'):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False)
        data = body.encode('utf-8') if isinstance(body, str) else body
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(data)

    def _body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n > MAX_BODY:
            return None
        return self.rfile.read(n)

    def _client_ip(self):
        xf = self.headers.get('X-Forwarded-For')
        if xf:
            return xf.split(',')[0].strip()
        return self.client_address[0]

    def _authed(self):
        tk = self.headers.get('Authorization', '').replace('Bearer ', '').strip()
        return check_token(tk)

    # ── 路由 ──
    def do_GET(self):
        p = urllib.parse.urlparse(self.path).path

        if p == '/api/announcement':
            return self._send(200, get_announcement())

        if p == '/admin':
            fp = os.path.join(STATIC, 'admin.html')
            if not os.path.exists(fp):
                return self._send(404, {'error': 'admin page missing'})
            with open(fp, 'rb') as f:
                return self._send(200, f.read(), 'text/html; charset=utf-8')

        if p == '/admin/api/logs':
            if not self._authed():
                return self._send(401, {'error': 'unauthorized'})
            return self._send(200, {'logs': list_logs()})

        if p.startswith('/admin/api/log/'):
            if not self._authed():
                return self._send(401, {'error': 'unauthorized'})
            lid = p.rsplit('/', 1)[-1]
            for day in os.listdir(LOGS):
                fp = os.path.join(LOGS, day, lid + '.json')
                if os.path.exists(fp):
                    with open(fp) as f:
                        return self._send(200, json.load(f))
            return self._send(404, {'error': 'not found'})

        if p == '/health':
            return self._send(200, {'ok': True})

        return self._send(404, {'error': 'not found'})

    def do_POST(self):
        p = urllib.parse.urlparse(self.path).path
        ip = self._client_ip()

        # Public reports have no client identity guarantee. Share legacy IP quota.
        if p == '/api/upload-public':
            return public_upload.receive(
                self, ip, rate_check=rate_check, max_body=MAX_BODY,
                save_log=lambda payload, addr: public_upload.save_public(payload, addr, LOGS))

        # ── 上传日志 ──
        if p == '/api/upload':
            if not rate_check(ip):
                return self._send(429, {'ok': False, 'error': 'too many requests'})

            raw = self._body()
            if raw is None:
                return self._send(413, {'ok': False, 'error': 'body too large'})

            sig = self.headers.get('X-Signature', '')
            ts = self.headers.get('X-Timestamp', '')
            try:
                ts_i = int(ts)
            except Exception:
                return self._send(400, {'ok': False, 'error': 'bad timestamp'})

            if abs(time.time() - ts_i) > TS_TOLERANCE:
                return self._send(400, {'ok': False, 'error': 'timestamp expired'})

            expect = hmac.new(
                APP_SECRET.encode(), raw + ts.encode(), hashlib.sha256
            ).hexdigest()
            if not hmac.compare_digest(sig, expect):
                return self._send(403, {'ok': False, 'error': 'bad signature'})

            try:
                payload = json.loads(raw.decode('utf-8'))
            except Exception:
                return self._send(400, {'ok': False, 'error': 'bad json'})

            # 结构校验：必须是 dict 且含 hardware / app
            if not isinstance(payload, dict):
                return self._send(400, {'ok': False, 'error': 'bad structure'})
            if 'hardware' not in payload and 'app' not in payload:
                return self._send(400, {'ok': False, 'error': 'missing fields'})

            lid = save_log(payload, ip)
            return self._send(200, {'ok': True, 'id': lid})

        # ── 登录 ──
        if p == '/admin/api/login':
            raw = self._body() or b''
            try:
                d = json.loads(raw.decode('utf-8'))
                pwd = d.get('password', '')
            except Exception:
                return self._send(400, {'error': 'bad json'})
            h = hashlib.sha256((ADMIN['salt'] + pwd).encode()).hexdigest()
            if hmac.compare_digest(h, ADMIN['hash']):
                return self._send(200, {'ok': True, 'token': make_token()})
            return self._send(403, {'error': 'bad password'})

        # ── 发布公告 ──
        if p == '/admin/api/announcement':
            if not self._authed():
                return self._send(401, {'error': 'unauthorized'})
            raw = self._body() or b''
            try:
                d = json.loads(raw.decode('utf-8'))
                text = str(d.get('text', ''))
            except Exception:
                return self._send(400, {'error': 'bad json'})
            return self._send(200, {'ok': True, 'announcement': set_announcement(text)})

        return self._send(404, {'error': 'not found'})


if __name__ == '__main__':
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    print('PenLog listening on %s:%d' % (HOST, PORT), file=sys.stderr)
    srv.serve_forever()
