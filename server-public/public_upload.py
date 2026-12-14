"""Bounded structural validation for full, unsigned detailed-v2 diagnostics."""
import json
import math
import os
import re
import secrets
from datetime import datetime, timedelta, timezone

VERSION = r'[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}'
ISO_TIME = r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?(?:Z|[+-][0-9]{2}:[0-9]{2})'
GROUPS = frozenset(('hardware', 'engine', 'app', 'shell', 'system', 'fps', 'diagnostics'))
TOP_KEYS = GROUPS | {'client_time', 'user_note'}
MAX_DEPTH = 8                 # root is depth zero
MAX_KEYS = 128                # per mapping
MAX_TOTAL_KEYS = 1024
MAX_NODES = 4096
MAX_LIST = 256
MAX_STRING = 12288            # full bounded technical/raw output survives
MAX_KEY_LENGTH = 64
MAX_BOARD = 128
MAX_NOTE = 200                # Unicode code points; optional, explicit user input
MAX_NUMBER = 10 ** 15
# Dedicated identifying/credential fields are prohibited at every depth.
# Raw technical strings and notes are preserved, not claimed PII-free.
BLOCKED_KEYS = frozenset((
    'serial', 'serialno', 'serialnumber', 'deviceserial', 'sn', 'mac',
    'macaddress', 'wifimac', 'bluetoothmac', 'imei', 'imei1', 'imei2', 'meid',
    'imsi', 'iccid', 'androidid', 'deviceid', 'advertisingid',
    'account', 'accountid', 'username', 'email', 'phone', 'phonenumber',
    'password', 'passwd', 'pwd', 'secret', 'appsecret', 'uploadsecret',
    'token', 'accesstoken', 'refreshtoken', 'authtoken', 'apikey',
    'authorization', 'cookie', 'credentials', 'credential', 'privatekey',
))


def _bounded(value, depth, budget):
    budget['nodes'] += 1
    if depth > MAX_DEPTH or budget['nodes'] > MAX_NODES:
        raise ValueError('diagnostic complexity exceeded')
    if type(value) is dict:
        if len(value) > MAX_KEYS:
            raise ValueError('too many mapping keys')
        budget['keys'] += len(value)
        if budget['keys'] > MAX_TOTAL_KEYS:
            raise ValueError('too many total keys')
        for key, child in value.items():
            if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,63}', key, flags=re.ASCII):
                raise ValueError('bad diagnostic key')
            normalized = key.replace('_', '').lower()
            if normalized in BLOCKED_KEYS:
                raise ValueError('dedicated private field')
            _bounded(child, depth + 1, budget)
    elif type(value) is list:
        if len(value) > MAX_LIST:
            raise ValueError('too many list items')
        for child in value:
            _bounded(child, depth + 1, budget)
    elif type(value) is str:
        if len(value) > MAX_STRING:
            raise ValueError('diagnostic string too long')
        value.encode('utf-8')  # reject escaped lone surrogates before storage
    elif value is None or type(value) is bool:
        pass
    elif type(value) in (int, float):
        if not math.isfinite(value) or abs(value) > MAX_NUMBER:
            raise ValueError('invalid diagnostic number')
    else:
        raise ValueError('invalid diagnostic type')


def _unique(pairs):
    if len(pairs) > MAX_KEYS:
        raise ValueError('too many mapping keys')
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError('duplicate key')
        obj[key] = value
    return obj


def decode_report(raw):
    def bad_constant(_):
        raise ValueError('non-finite number')
    payload = json.loads(raw.decode('utf-8'), object_pairs_hook=_unique,
                         parse_constant=bad_constant)
    if type(payload) is not dict or payload.keys() - TOP_KEYS:
        raise ValueError('bad report envelope')
    if not {'app', 'hardware', 'client_time'} <= payload.keys():
        raise ValueError('missing app/hardware/client_time')
    if any(type(payload[k]) is not dict for k in GROUPS & payload.keys()):
        raise ValueError('diagnostic groups must be mappings')
    version = payload['app'].get('version')
    if type(version) is not str or not re.fullmatch(VERSION, version, re.ASCII):
        raise ValueError('bad version')
    stamp = payload['client_time']
    if type(stamp) is not str or not re.fullmatch(ISO_TIME, stamp, re.ASCII):
        raise ValueError('bad client time')
    datetime.fromisoformat(stamp.replace('Z', '+00:00'))
    if 'user_note' in payload:
        if type(payload['user_note']) is not str or len(payload['user_note']) > MAX_NOTE:
            raise ValueError('bad optional note')
    if 'board' in payload['hardware']:
        board = payload['hardware']['board']
        if board is not None and (type(board) is not str or len(board) > MAX_BOARD):
            raise ValueError('bad board')
    _bounded(payload, 0, {'nodes': 0, 'keys': 0})
    return payload             # preserve every accepted field/value unchanged


def receive(handler, ip, *, rate_check, save_log, max_body):
    """Invoked only by the additive /api/upload-public branch."""
    def reply(code, error):
        handler.close_connection = True
        return handler._send(code, {'ok': False, 'error': error})
    if not rate_check(ip):
        return reply(429, 'too many requests')
    lengths = handler.headers.get_all('Content-Length', [])
    if handler.headers.get('Transfer-Encoding') is not None:
        return reply(400, 'unsupported transfer encoding')
    if len(lengths) != 1 or not re.fullmatch(r'[0-9]{1,10}', lengths[0]):
        return reply(400, 'bad content length')
    size = int(lengths[0])
    if size > max_body:
        return reply(413, 'body too large')
    if not size:
        return reply(400, 'empty body')
    if handler.headers.get('Content-Type', '').split(';', 1)[0].strip().lower() != 'application/json':
        return reply(415, 'expected application/json')
    previous_timeout = handler.connection.gettimeout()
    try:
        handler.connection.settimeout(10)
        raw = handler.rfile.read(size)
        if len(raw) != size:
            return reply(400, 'incomplete body')
        payload = decode_report(raw)
    except (UnicodeError, ValueError, RecursionError, OverflowError):
        return reply(400, 'invalid public diagnostics')
    except (OSError, TimeoutError):
        return reply(408, 'body timeout')
    finally:
        handler.connection.settimeout(previous_timeout)
    try:
        lid = save_log(payload, ip)
    except OSError:
        return reply(503, 'storage unavailable')
    handler.close_connection = True
    return handler._send(200, {'ok': True, 'id': lid})


def save_public(payload, ip, logs):
    """Same admin data shape; server-controlled unverified provenance; no IP."""
    now = datetime.now(timezone(timedelta(hours=8)))
    folder = os.path.join(logs, now.strftime('%Y-%m-%d'))
    os.makedirs(folder, exist_ok=True)
    for _ in range(8):
        lid = now.strftime('%Y%m%d%H%M') + 'p' + secrets.token_hex(8)
        path = os.path.join(folder, lid + '.json')
        record = {'id': lid, 'received_at': now.strftime('%Y-%m-%d %H:%M:%S'),
                  'source': 'public-unverified', 'authenticated': False, 'data': payload}
        try:
            with open(path, 'x', encoding='utf-8') as stream:
                json.dump(record, stream, ensure_ascii=False, allow_nan=False, indent=2)
            return lid
        except FileExistsError:
            continue
    raise OSError('log minute full')
