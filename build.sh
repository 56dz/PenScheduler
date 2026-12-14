#!/bin/sh
set -eu
cd "$(dirname "$0")"
export TMPDIR=/tmp
node tests/page.cjs
node tests/report.mjs
python3 tools/assemble.py
python3 tools/preview.py
# 避免 CLI 异常退出后捡到上次的中间包。
python3 -c 'import json,pathlib;p=json.load(open("package.json"));pathlib.Path(p["appid"]+"."+p["version"].replace(".","_")+".amr").unlink(missing_ok=True)'
node_modules/.bin/aiot-cli -c -q -p
if [ -n "${BRIDGE_SO:-}" ]; then
    sh pack.sh
else
    echo 'UI bytecode build complete. Native Bridge not distributed; set BRIDGE_SO for complete AMR.'
fi
