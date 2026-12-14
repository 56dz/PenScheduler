#!/usr/bin/env python3
"""Run on production only after explicit approval. No secret values are printed."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import urllib.request

# The reviewed production baseline is supplied separately by the operator.
BRANCH = '''        # Public reports have no client identity guarantee. Share legacy IP quota.
        if p == '/api/upload-public':
            return public_upload.receive(
                self, ip, rate_check=rate_check, max_body=MAX_BODY,
                save_log=lambda payload, addr: public_upload.save_public(payload, addr, LOGS))

'''


def main():
    if len(sys.argv) != 3 or sys.argv[1] != '--apply-approved':
        raise SystemExit('Review MIGRATION.md; use --apply-approved BASELINE_SHA256 only after approval.')
    expected = sys.argv[2]
    if len(expected) != 64 or any(c not in '0123456789abcdef' for c in expected):
        raise SystemExit('Invalid reviewed baseline SHA-256.')
    if os.geteuid() != 0:
        raise SystemExit('Run as root on the production host.')
    source = Path('/opt/penlog/server.py')
    module = source.with_name('public_upload.py')
    bundle = Path(__file__).resolve().parent
    manifest = dict(line.split('  ', 1)[::-1] for line in (bundle / 'SHA256SUMS').read_text().splitlines())
    module_bytes = (bundle / 'public_upload.py').read_bytes()
    if hashlib.sha256(module_bytes).hexdigest() != manifest['public_upload.py']:
        raise SystemExit('Module checksum mismatch; no files changed.')
    original = source.read_bytes()
    if hashlib.sha256(original).hexdigest() != expected:
        raise SystemExit('Production source changed; rebase/review required. No files changed.')
    text = original.decode()
    anchor = '        # ── 上传日志 ──\n'
    if text.count(anchor) != 1 or text.count('import urllib.parse\n') != 1:
        raise SystemExit('Unexpected source; no files changed.')
    updated = text.replace('import urllib.parse\n', 'import urllib.parse\nimport public_upload\n', 1)
    updated = updated.replace(anchor, BRANCH + anchor, 1).encode()
    compile(updated, str(source), 'exec')
    compile(module_bytes, str(module), 'exec')
    backup = Path('/root/penlog-backups') / time.strftime('%Y%m%d-%H%M%S')
    backup.mkdir(parents=True, mode=0o700)
    backup.parent.chmod(0o700)
    shutil.copy2(source, backup / 'server.py')
    had_module = module.exists()
    if had_module:
        shutil.copy2(module, backup / 'public_upload.py')
    stat = source.stat()

    def install(path, data):
        temp = path.with_name(path.name + '.public-tmp')
        fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            with os.fdopen(fd, 'wb') as stream:
                stream.write(data)
                stream.flush()
                os.fsync(stream.fileno())
            os.chown(temp, stat.st_uid, stat.st_gid)
            os.chmod(temp, stat.st_mode & 0o777)
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)

    try:
        install(module, module_bytes)
        install(source, updated)
        subprocess.run(['systemctl', 'restart', 'penlog'], check=True, capture_output=True)
        subprocess.run(['systemctl', 'is-active', '--quiet', 'penlog'], check=True)
        for attempt in range(20):
            try:
                with urllib.request.urlopen('http://127.0.0.1:3100/health', timeout=2) as response:
                    if response.status == 200:
                        break
            except OSError:
                pass
            if attempt == 19:
                raise RuntimeError('health failed')
            time.sleep(0.25)
    except Exception:
        install(source, original)
        if had_module:
            install(module, (backup / 'public_upload.py').read_bytes())
        else:
            module.unlink(missing_ok=True)
        subprocess.run(['systemctl', 'restart', 'penlog'], capture_output=True)
        raise SystemExit('Deployment failed; original files restored. Inspect service locally.') from None
    print('Applied additive public upload endpoint. Backup directory:', backup)


if __name__ == '__main__':
    main()
