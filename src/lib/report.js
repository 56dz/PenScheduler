// 笔上调度 · 本地诊断与签名
// 纯 JS 实现 HMAC-SHA256（QuickJS 无 crypto 模块，无 openssl）

/* ── SHA-256（32 位整数实现，无需 BigInt）─────────────── */
const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]

function rotr(x, n) { return ((x >>> n) | (x << (32 - n))) >>> 0 }

// input: Uint8Array  ->  output: Uint8Array(32)
export function sha256(input) {
    const len = input.length
    const bitLen = len * 8
    // padding: 1 bit + zeros + 64-bit length
    const withPad = new Uint8Array((((len + 8) >> 6) + 1) << 6)
    withPad.set(input)
    withPad[len] = 0x80
    // 写入 64 位长度（高 32 位必为 0，我们只处理 < 512MB 数据）
    const dv = new DataView(withPad.buffer)
    dv.setUint32(withPad.length - 4, bitLen >>> 0)
    dv.setUint32(withPad.length - 8, Math.floor(bitLen / 4294967296))

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19

    const w = new Int32Array(64)
    for (let off = 0; off < withPad.length; off += 64) {
        for (let i = 0; i < 16; i++) {
            w[i] = dv.getInt32(off + i * 4)
        }
        for (let i = 16; i < 64; i++) {
            const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0
            const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0
        }
        let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7
        for (let i = 0; i < 64; i++) {
            const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0
            const ch = ((e & f) ^ (~e & g)) >>> 0
            const t1 = (h + S1 + ch + K[i] + w[i]) | 0
            const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0
            const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0
            const t2 = (S0 + maj) | 0
            h = g; g = f; f = e
            e = (d + t1) | 0
            d = c; c = b; b = a
            a = (t1 + t2) | 0
        }
        h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0
        h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0
    }

    const out = new Uint8Array(32)
    const odv = new DataView(out.buffer)
    odv.setInt32(0, h0); odv.setInt32(4, h1); odv.setInt32(8, h2); odv.setInt32(12, h3)
    odv.setInt32(16, h4); odv.setInt32(20, h5); odv.setInt32(24, h6); odv.setInt32(28, h7)
    return out
}

/* ── HMAC-SHA256 ──────────────────────────────────────── */
export function hmacSha256(keyBytes, msgBytes) {
    let k = keyBytes
    if (k.length > 64) k = sha256(k)
    const kp = new Uint8Array(64)
    kp.set(k)

    const ipad = new Uint8Array(64 + msgBytes.length)
    const opad = new Uint8Array(64 + 32)
    for (let i = 0; i < 64; i++) {
        ipad[i] = kp[i] ^ 0x36
        opad[i] = kp[i] ^ 0x5c
    }
    ipad.set(msgBytes, 64)
    const inner = sha256(ipad)
    opad.set(inner, 64)
    return sha256(opad)
}

export function toHex(bytes) {
    let s = ''
    for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i]
        s += (b < 16 ? '0' : '') + b.toString(16)
    }
    return s
}

// UTF-8 编码（QuickJS 有 TextEncoder 吗？不一定，自己写）
export function utf8(str) {
    const out = []
    for (let i = 0; i < str.length; i++) {
        let c = str.charCodeAt(i)
        if (c < 0x80) out.push(c)
        else if (c < 0x800) {
            out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f))
        } else if (c >= 0xd800 && c <= 0xdbff) {
            const c2 = str.charCodeAt(++i)
            const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00)
            out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f),
                0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
        } else {
            out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f))
        }
    }
    return new Uint8Array(out)
}

// 固定只读查询。先在设备端筛掉无关内容，再由 JS 校验范围并重建返回值。
const DISPLAY = [
    'for f in /sys/kernel/debug/dri/0/state /sys/kernel/debug/dri/1/state; do',
    '  [ -r "$f" ] || continue',
    `  grep -Eo 'mode: "[0-9]+x[0-9]+":[[:blank:]]+[0-9]+[[:blank:]]+[0-9]+' "$f" 2>/dev/null | head -n 2`,
    'done',
    'for f in /sys/class/drm/card*-*/modes; do',
    '  [ -r "$f" ] && head -n 8 "$f" 2>/dev/null',
    'done | head -n 16'
].join('\n')

const CONFIG = [
    'for f in /etc/miniapp/resources/cfg.json /userdata/miniapp/resources/cfg.json; do',
    '  [ -r "$f" ] || continue',
    `  grep -Eo '"(width|height|direction|fps_max)"[[:blank:]]*:[[:blank:]]*[0-9]+' "$f" 2>/dev/null | head -n 12`,
    '  break',
    'done',
    'if [ -r /proc/mounts ]; then',
    `  if grep -q ' /etc/miniapp/resources/cfg.json ' /proc/mounts 2>/dev/null; then echo MOUNT=1; else echo MOUNT=0; fi`,
    'fi',
    'for d in /userdisk/secondary /userdata /userdisk; do',
    '  f="$d/miniapp/data/mini_app/pkg/8001910000000099/data/target_fps"',
    '  [ -f "$f" ] && [ -r "$f" ] || continue',
    '  echo "TARGET=$(head -c 16 "$f" 2>/dev/null)"',
    '  break',
    'done'
].join('\n')

const PLATFORM = [
    'get_pcba_version 2>/dev/null | head -n 1',
    'echo OK=1',
    `tr '\\000' '\\n' 2>/dev/null < /proc/device-tree/compatible | grep -ixE 'rockchip,(rk[0-9]{4}|rv[0-9]{4})' | head -n 1`,
    'if [ -S /var/run/miniapp-dbg.socket ]; then echo DBG=1; else echo DBG=0; fi',
    'if [ -s /lib/libfalcon.so ] || [ -s /usr/lib/libfalcon.so ]; then echo FALCON=1; else echo FALCON=0; fi',
    'if [ -S /run/wayland-0 ] || [ -S /tmp/wayland-0 ]; then echo WL=1; else echo WL=0; fi',
    'echo "CPU=$(head -c 32 /sys/devices/system/cpu/present 2>/dev/null)"',
    'd=/sys/devices/system/cpu/cpu0/cpufreq',
    'echo "MAX=$(head -c 16 "$d/cpuinfo_max_freq" 2>/dev/null)"',
    'echo "CUR=$(head -c 16 "$d/scaling_cur_freq" 2>/dev/null)"',
    'echo "TEMP=$(head -c 16 /sys/class/thermal/thermal_zone0/temp 2>/dev/null)"'
].join('\n')

function number(text, max, min = 1) {
    if (!/^\d{1,9}$/.test(text)) return null
    const n = Number(text)
    return n >= min && n <= max ? n : null
}

function size(w, h) {
    return number(w, 16384, 16) && number(h, 16384, 16) ? Number(w) + 'x' + Number(h) : ''
}

function display(text) {
    const hw = { vrefresh: 0, panel_mode: '', pixel_clock_khz: 0, all_modes: [] }
    for (const line of text.split('\n')) {
        const m = line.trim().match(/^mode: "(\d+)x(\d+)":\s+(\d+)\s+(\d+)$/)
        if (m && !hw.panel_mode && size(m[1], m[2]) && number(m[3], 480)) {
            hw.panel_mode = size(m[1], m[2])
            hw.vrefresh = Number(m[3])
            hw.pixel_clock_khz = number(m[4], 5000000) || 0
        }
        const p = line.trim().match(/^(\d+)x(\d+)$/)
        const mode = p && size(p[1], p[2])
        if (mode && hw.all_modes.length < 8 && hw.all_modes.indexOf(mode) < 0) hw.all_modes.push(mode)
    }
    hw.panel_mode = hw.panel_mode || hw.all_modes[0] || ''
    if (hw.panel_mode) {
        const dims = hw.panel_mode.split('x')
        hw.phys_w = Number(dims[0])
        hw.phys_h = Number(dims[1])
        hw.phys_ratio = Math.round(100 * hw.phys_w / hw.phys_h) / 100
    }
    return hw
}

// 限制等待时间，不能取消底层调用。切档超时与恢复由页面控制。
async function bounded(value, ms) {
    let timer
    try {
        return await Promise.race([
            value,
            new Promise((_, reject) => { timer = setTimeout(() => reject(Error('timeout')), ms) })
        ])
    } finally { if (timer !== undefined) clearTimeout(timer) }
}

async function query(sh, cmd, until) {
    try {
        const remaining=until ? until-Date.now() : 2000
        if(remaining<=0)return ''
        const text = await bounded(sh(cmd),remaining)
        if (typeof text === 'string' && text.length <= 2048) return text.trim().replace(/\r/g, '')
    } catch (_) { /* 各组独立降级，异常内容不入报告 */ }
    return ''
}

async function overview(sh,until) {
    const rawDisplay = await query(sh, DISPLAY,until)
    const hardware = display(rawDisplay)
    const cfg = await query(sh, CONFIG,until)
    const platform = await query(sh, PLATFORM,until)
    const fields = Object.create(null)
    for (const line of (cfg + '\n' + platform).split('\n')) {
        const pair = line.match(/^(?:"([a-z_]+)"\s*:\s*|([A-Z]+)=)([0-9-]+)$/)
        if (pair) {
            const key = pair[1] || pair[2]
            if (fields[key] === undefined) fields[key] = pair[3]
        }
    }
    const flag = key => fields[key] === '1' ? true : fields[key] === '0' ? false : null
    const soc = platform.match(/^rockchip,(rk3562|rk3566|rk3568|rk3588|rk3326|rv1103|rv1106|rv1126)$/im)
    hardware.soc = soc ? soc[1].toLowerCase() : ''
    hardware.board = boardCode(platform.split('\n')[0])
    hardware.resolution = size(fields.width, fields.height)
    hardware.direction = number(fields.direction, 359, 0)
    const cpu = /^0-(\d{1,3})$/.exec(fields.CPU)
    const recorded = number(fields.TARGET, 480) || 0
    const configured = number(fields.fps_max, 480, 0) || 0
    return {
        diagnostics:{missing_groups:[!rawDisplay && 'display', !cfg && 'config', !platform && 'platform'].filter(Boolean)},
        hardware,
        engine: {
            debug_socket: flag('DBG'), falcon_present: flag('FALCON'),
            wayland_socket: flag('WL'),
            display_backend: flag('WL') ? 'wayland(?)' : hardware.panel_mode ? 'direct-drm(?)' : 'unknown'
        },
        app: {
            cores: fields.CPU === '0' ? 1 : cpu && Number(cpu[1]) < 256 ? Number(cpu[1]) + 1 : null,
            cpu_max_freq: number(fields.MAX, 10000000),
            cpu_cur_freq: number(fields.CUR, 10000000),
            thermal_temp: number(fields.TEMP, 150000, 0)
        },
        shell: { available: fields.OK === '1' },
        system: {},
        fps: {
            cfg_mounted: flag('MOUNT'), cfg_fps_max: configured, recorded_fps: recorded,
            user_set_fps: recorded || configured, from_record: recorded > 0
        }
    }
}


function metric(v){return v!==undefined && /^-?\d+$/.test(String(v).trim())?Number(v):null}
function boardCode(raw) {
    const name=String(raw||'').trim().split(/\s+/)[0]
    if(!/^[A-Za-z0-9][A-Za-z0-9_.+-]{1,62}$/.test(name) || /\d{9}|^[a-f0-9]{12,}$/i.test(name))return ''
    return name
}
function technical(raw,n=120){
    return String(raw||'').replace(/[\x00-\x1f]/g,' ').trim().slice(0,n)
      .replace(/[\w.+-]+@[\w.-]+|(?:[\da-f]{2}[:-]){5}[\da-f]{2}|\b\d{10,}\b|(?:serial(?:no)?|imei|token|password|account)\s*[:= ]\s*\S+/ig,'[redacted]')
}
// 每次手动上传都执行详细查询。各组独立降级，采集不修改运行档位。
export async function collectInfo(read,active=()=>true,deadline=Date.now()+20000){
    const started=Date.now()
    // 共用截止时刻，预留两次预热、采样和恢复请求的时间。
    const until=deadline-8000
    const info=await overview(cmd=>active()?read(cmd):'',until)
    const diag=info.diagnostics
    diag.profile='detailed-v2';diag.timeouts=[];diag.failed=[]
    let section='hardware'
    async function sh(cmd){
        if(!active())throw Error('cancelled')
        const budget=until-Date.now()
        if(budget<=0){diag.budget_exceeded=true;throw Error('deadline')}
        try {
            const command=cmd.replace(/__SECONDS__/g,String(Math.max(1,Math.floor(budget/1000))))
            const data=await bounded(read(command),budget)
            return typeof data==='string'?data.slice(0,12288).trim():''
        }catch(e){
            const field=e && e.message==='timeout'?'timeouts':'failed'
            if(!diag[field].includes(section))diag[field].push(section)
            throw Error('incomplete')
        }
    }
    try {
        const ids = await sh(
            'echo "=DT="; cat /proc/device-tree/model 2>/dev/null | tr -d "\\000"; echo; '+
            'echo "=COMPAT="; cat /proc/device-tree/compatible 2>/dev/null | tr "\\000" " "; echo; '+
            'echo "=OEM="; getprop ro.product.model 2>/dev/null; cat /proc/device-tree/model_number 2>/dev/null | tr -d "\\000"; echo; '+
            'echo "=HWV="; get_pcba_version 2>/dev/null; cat /proc/device-tree/hw_version 2>/dev/null | tr -d "\\000"; echo; '+
            'echo "=KERNEL="; uname -r; echo "=FB="; cat /sys/class/graphics/fb0/virtual_size 2>/dev/null; echo; '+
            'echo "=PANEL="; cat /sys/class/drm/card*-*/panel_name 2>/dev/null | head -1; echo; '+
            'echo "=MODE="; for f in /sys/kernel/debug/dri/0/state /sys/kernel/debug/dri/1/state; do grep -m1 "mode: " "$f" 2>/dev/null; done')
        const idsStr=String(ids)
        function cleanErr(t) {
            return String(t).split('\n').filter(function (x) {
                return x.indexOf('No such file') < 0 && x.indexOf('cat:') < 0 && x.indexOf('Permission denied') < 0
            }).join(' ').trim()
        }
        function segM(name) {
            const re = new RegExp('=' + name + '=[\\s\\S]*?(?==[A-Z0-9_]+=|$)')
            const m = idsStr.match(re)
            if (!m) return ''
            return technical(cleanErr(m[0].replace('=' + name + '=', '')),200)
        }
        info.hardware.dt_model = segM('DT')
        info.hardware.dt_compatible = segM('COMPAT')
        info.hardware.oem_model = segM('OEM')
        info.hardware.hw_version = segM('HWV')

        const hw=info.hardware
        hw.board=boardCode(hw.hw_version)||hw.board
        hw.hw_version=hw.board
        hw.compatible=hw.dt_compatible;hw.soc_raw=hw.dt_model
        hw.kernel=segM('KERNEL');hw.panel_driver=segM('PANEL')
        const mode=segM('MODE').match(/mode:\s*"(\d+x\d+)":\s*([\d a-fx.]+)/i)
        hw.mode_full=mode?mode[1]+': '+mode[2].trim():''
        hw.screen_extra=segM('FB');hw.screen_raw=(hw.panel_mode+' '+hw.screen_extra).trim()
        if(!hw.soc){const soc=hw.dt_compatible.match(/(?:^|,|\s)((?:rk|rv|mt|sm)\d{4}[a-z]?)(?:\s|$)/i);if(soc)hw.soc=soc[1].toLowerCase()}
    }catch(_){info.hardware.error='incomplete'}
    section='system'
    // ── 系统 ──
    try {
        const up = await sh('cut -d. -f1 /proc/uptime 2>/dev/null')
        info.system.uptime = metric(up)

        const bat = await sh('cat /sys/class/power_supply/battery/capacity 2>/dev/null')
        info.system.battery = metric(bat)

        const tmp = await sh('cat /sys/class/power_supply/battery/temp 2>/dev/null')
        info.system.temp = metric(tmp)===null?null:Math.round(metric(tmp)/10)

        const mem = await sh('awk "/MemTotal/{print \\$2}" /proc/meminfo 2>/dev/null')
        info.system.mem_total_kb = metric(mem)

        const df = await sh('df -k /userdata 2>/dev/null | tail -1 | awk "{print \\$4}"')
        info.system.userdata_free_kb = metric(df)

        // 固件和系统资源
        const dev = await sh(
            'echo FW1=$(cat /etc/version 2>/dev/null | head -1);' +
            ' echo FW2=$(cat /etc/os-release 2>/dev/null | grep -m1 PRETTY);' +
            ' echo FW3=$(uname -srm);' +
            ' echo MEMFREE=$(awk "/MemAvailable/{print \\$2}" /proc/meminfo 2>/dev/null);' +
            ' echo LOADAVG=$(cut -d" " -f1-3 /proc/loadavg 2>/dev/null);' +
            ' echo ZRAM=$(ls /sys/block/zram0 2>/dev/null | wc -l);' +
            ' echo SWAP=$(awk "/SwapTotal/{print \\$2}" /proc/meminfo 2>/dev/null);' +
            ' echo APP_COUNT=$(ls /userdata/miniapp/data/mini_app/pkg/ 2>/dev/null | grep -cE "^[0-9]+$" || ls /userdisk/secondary/miniapp/data/mini_app/pkg/ 2>/dev/null | grep -cE "^[0-9]+$");' +
            ' echo PKG_DIR=$(ls -d /userdata/miniapp/data/mini_app/pkg 2>/dev/null || ls -d /userdisk/secondary/miniapp/data/mini_app/pkg 2>/dev/null);' +
            ' echo INIT_VER=$(ls /etc/init.d/ 2>/dev/null | grep -c "^S");' +
            ' echo CHROOT=$(ls /oem 2>/dev/null | wc -l);'
        )
        const dv = {}
        String(dev).split('\n').forEach(function (line) {
            const i = line.indexOf('=')
            if (i > 0) dv[line.slice(0, i).trim()] = line.slice(i + 1).trim()
        })
        info.system.firmware = technical([dv.FW1,dv.FW2].filter(Boolean).join(' | '))
        info.system.kernel_full = dv.FW3 || ''
        info.system.mem_available_kb = metric(dv.MEMFREE)
        info.system.loadavg = dv.LOADAVG || ''
        info.system.has_zram = (metric(dv.ZRAM)) > 0
        info.system.swap_kb = metric(dv.SWAP)
        info.system.installed_apps = metric(dv.APP_COUNT)
        info.system.pkg_dir = dv.PKG_DIR || ''
        info.system.init_scripts = metric(dv.INIT_VER)
    } catch (e) {
        info.system.error = 'incomplete'
    }
    section='app'
    // ── 应用 ──
    try {
        const mver = await sh('cat /etc/miniapp/resources/cfg.json 2>/dev/null | head -1')
        info.app.cfg_head = mver ? 'ok' : 'missing'
        info.app.installed_apps=info.system.installed_apps
        const pid=await getPid(sh)
        if(!pid)info.diagnostics.missing_groups.push('runtime_process')
        if (pid) {
            // 渲染线程名（有 Draw/GL/Choreographer 字样说明引擎在跑多线程渲染）
            const tnames = await sh('for t in /proc/' + pid + '/task/*/comm; do cat $t 2>/dev/null; done | sort -u | head -20')
            const tl = String(tnames).split('\n').map(function (x) { return x.trim() }).filter(Boolean)
            info.app.thread_names = tl.filter(x=>/render|frame|choreo|draw|vsync|compose|wayland|mali|falcon|greenui|gpu|drm|miniapp/i.test(x)).map(x=>technical(x,24))
            info.app.thread_count = tl.length

            // 显示相关的库映射（谁在真正画）
            const maps = await sh('grep -oE "/[a-zA-Z0-9_/.-]*(mali|gbm|drm|EGL|GLES|vulkan)[a-zA-Z0-9_.-]*" /proc/' + pid + '/maps 2>/dev/null | sort -u | head -10')
            info.app.render_libs = String(maps).split('\n').map(function (x) { return x.trim() }).filter(Boolean)

            info.app.render_libs=info.app.render_libs.map(x=>technical(x.split('/').pop()))
            const diag = await sh(
                'P=' + pid + ';' +
                // ① 帧调度器是否存在（线程名/符号）
                ' echo FRAME_THREADS=$(ls /proc/$P/task 2>/dev/null | while read t; do cat /proc/$P/task/$t/comm 2>/dev/null; done | grep -icE "render|frame|choreo|draw|vsync|compose");' +
                // ② 进程是否持有 DRM/fb 设备
                ' echo HAS_DRM_FD=$(ls -l /proc/$P/fd 2>/dev/null | grep -c "dri\\|fb0");' +
                // ③ 进程的 fd 总数（判断是否正常初始化）
                ' echo FD_COUNT=$(ls /proc/$P/fd 2>/dev/null | wc -l);' +
                // ④ 是否链接 libwayland（Wayland 后端的铁证）
                ' echo WLD=$(grep -c "libwayland" /proc/$P/maps 2>/dev/null);' +
                // ⑤ 是否链接 libmali（GPU 加速是否启用）
                ' echo MALI=$(grep -c "libmali\\|/dev/mali" /proc/$P/maps 2>/dev/null);' +
                // ⑥ 是否链接 libfalcon（引擎形态）
                ' echo FALCON=$(grep -c "libfalcon" /proc/$P/maps 2>/dev/null);' +
                // ⑦ 是否链接 greenui（RK3562 系标志）
                ' echo GREENUI=$(grep -c "greenui" /proc/$P/maps 2>/dev/null);' +
                // ⑧ 线程总数
                ' echo THREADS=$(ls /proc/$P/task 2>/dev/null | wc -l);' +
                // ⑨ CPU 核数与频率上限
                ' echo NR_CPU=$(cat /sys/devices/system/cpu/present 2>/dev/null);' +
                ' echo MAXFREQ=$(cat /sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq 2>/dev/null);' +
                ' echo CURFREQ=$(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq 2>/dev/null);' +
                ' echo GOV=$(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor 2>/dev/null);' +
                // ⑩ GPU 频率（可用说明 GPU 在工作）
                ' echo GPU_FREQ=$(cat /sys/class/devfreq/*mali*/cur_freq 2>/dev/null | head -1);' +
                ' echo GPU_GOV=$(cat /sys/class/devfreq/*mali*/governor 2>/dev/null | head -1);' +
                // ⑪ 温度（降频线索）
                ' echo TEMP=$(cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null);' +
                // ⑫ 是否超频/限频
                ' echo CPOLICY=$(ls /sys/devices/system/cpu/cpufreq/ 2>/dev/null | tr "\\n" ",")' 
            )
            const dm = {}
            String(diag).split('\n').forEach(function (line) {
                const i = line.indexOf('=')
                if (i > 0) dm[line.slice(0, i).trim()] = line.slice(i + 1).trim()
            })
            info.app.frame_threads = metric(dm.FRAME_THREADS)
            info.app.has_drm_fd = metric(dm.HAS_DRM_FD)
            info.app.fd_count = metric(dm.FD_COUNT)
            info.app.link_wayland = metric(dm.WLD)
            info.app.link_mali = metric(dm.MALI)
            info.app.link_falcon = metric(dm.FALCON)
            info.app.link_greenui = metric(dm.GREENUI)
            info.app.thread_total = metric(dm.THREADS)
            info.app.cpu_present = dm.NR_CPU || ''
            if(metric(dm.MAXFREQ)!==null)info.app.cpu_max_freq = metric(dm.MAXFREQ)
            if(metric(dm.CURFREQ)!==null)info.app.cpu_cur_freq = metric(dm.CURFREQ)
            info.app.cpu_governor = dm.GOV || ''
            info.app.gpu_cur_freq = metric(dm.GPU_FREQ)
            info.app.gpu_governor = dm.GPU_GOV || ''
            if(metric(dm.TEMP)!==null)info.app.thermal_temp = metric(dm.TEMP)
            info.app.cpufreq_policy = dm.CPOLICY || ''
        }

        // ── DRM 细节（多卡片机型）──
        const cards = await sh('ls /sys/class/drm/ 2>/dev/null | grep -E "^card[0-9]" | head -5')
        info.app.drm_cards = String(cards).split('\n').map(function (x) { return x.trim() }).filter(Boolean)

        // 各 connector 的状态与模式（P5/X6Pro 可能有多屏）
        const conns = await sh('for c in /sys/class/drm/card*/card*-*/; do n=$(basename $c); s=$(cat $c/status 2>/dev/null); m=$(cat $c/modes 2>/dev/null | head -1); [ "$s" = "connected" ] && echo "$n|$s|$m"; done 2>/dev/null')
        info.app.connectors = String(conns).split('\n').filter(function (x) { return x.indexOf('|') > 0 }).map(function (line) {
            const p = line.split('|')
            return { name: p[0], status: p[1], mode: p[2] || '' }
        })

        // debugfs 是否可读（决定能否读到 vrefresh）
        const dfs = await sh('cat /sys/kernel/debug/dri/0/state 2>/dev/null | head -1')
        info.app.debugfs_ok = String(dfs).length > 0
    } catch (e) {
        info.app.error = 'incomplete'
    }
    section='shell'
    // ── Shell 能力（极端情况记录）—— 合并为一条命令 ──
    try {
        const sc = await sh(
            'echo OK=$(echo 1 2>/dev/null);' +
            ' echo FA=$(command -v freq_adj >/dev/null 2>&1 && echo 1 || echo 0);' +
            ' echo CU=$(command -v curl >/dev/null 2>&1 && echo 1 || echo 0);' +
            ' echo SH=$(command -v sha256sum >/dev/null 2>&1 && echo 1 || echo 0);' +
            ' echo PP=$(command -v pidof >/dev/null 2>&1 && echo 1 || echo 0);' +
            ' echo MO=$(command -v mount >/dev/null 2>&1 && echo 1 || echo 0);' +
            ' echo CH=$(command -v chattr >/dev/null 2>&1 && echo 1 || echo 0)'
        )
        if(sc.length>512)throw Error()
        const sm = {}
        String(sc).split('\n').forEach(function (line) {
            const i = line.indexOf('=')
            if (i > 0) sm[line.slice(0, i).trim()] = line.slice(i + 1).trim()
        })
        info.shell.available = sm.OK === '1'
        info.shell.freq_adj = sm.FA === '1'
        info.shell.curl = sm.CU === '1'
        info.shell.sha256sum = sm.SH === '1'
        info.shell.pidof = sm.PP === '1'
        info.shell.mount = sm.MO === '1'
        info.shell.chattr = sm.CH === '1'
    } catch (e) {
        info.shell.available = false
        info.shell.error = 'incomplete'
    }

    section='graphics'
    try {
        const drmDrv = await sh('cat /sys/class/drm/card0/device/uevent 2>/dev/null | grep DRIVER | cut -d= -f2')
        info.engine.drm_driver = String(drmDrv).trim()

        // GPU 驱动（如果有）
        const gpu = await sh('test -e /sys/class/misc/mali0 && echo mali || (ls /dev/dri/renderD* 2>/dev/null | head -1)')
        info.engine.gpu = String(gpu).trim()

        // ★ 1.0.4：显示后端判定（社区 Skill 定义的 4 类：direct-drm / wayland / cvi-fb / falcon-rgb565）
        // wayland 存在的三个标志：wayland socket、Xwayland、weston
        const wl = await sh(
            'echo "=WL="; ls /run/wayland-* /tmp/wayland-* /run/user/*/wayland-* 2>/dev/null | head -3; ' +
            'echo "=WESTON="; which weston 2>/dev/null; ls /usr/bin/weston* /usr/lib/weston/* 2>/dev/null | head -2; ' +
            'echo "=WLSO="; ls /usr/lib/*wayland* /usr/lib/libwayland* 2>/dev/null | head -4; ' +
            'echo "=GST="; command -v gst-inspect-1.0 2>/dev/null; ls /usr/lib/gstreamer-1.0/gst-plugin-* /usr/lib/gstreamer-1.0/libgst* 2>/dev/null | head -3; ' +
            'echo "=COMPOSITOR="; for p in weston wayland-compositor; do pidof "$p" >/dev/null 2>&1 && echo "$p"; done'
        )
        const wlStr = String(wl)
        function segW(n) {
            const re = new RegExp('=' + n + '=[\\s\\S]*?(?==[A-Z]+=|$)')
            const m = wlStr.match(re)
            if (!m) return []
            return m[0].replace('=' + n + '=', '').trim().split('\n')
                .map(function (x) { return x.trim() }).filter(Boolean)
        }
        info.engine.wayland_sock = segW('WL').slice(0, 3)
        info.engine.weston_bin = segW('WESTON').slice(0, 2).join(' ') || ''
        info.engine.wayland_libs = segW('WLSO').slice(0, 4)
        info.engine.gst_available = segW('GST').length > 0
        info.engine.gst_bins = segW('GST').slice(0, 3)
        info.engine.compositor_proc = segW('COMPOSITOR').slice(0, 3).join(' ') || ''
        // 后端判定（4 类：wayland / direct-drm / cvi-fb / unknown）
        // 判据：weston/wayland socket 存在 → wayland；有 DRM 且有 falcon → direct-drm
        const hasWayland = (info.engine.weston_bin && info.engine.weston_bin.length > 0)
            || (info.engine.wayland_sock && info.engine.wayland_sock.length > 0)
            || (info.engine.compositor_proc && info.engine.compositor_proc.length > 0)
        if (hasWayland) {
            info.engine.display_backend = 'wayland'
        } else if (info.hardware && info.hardware.mode_full) {
            info.engine.display_backend = 'direct-drm'
        } else if (info.hardware && info.hardware.all_modes && info.hardware.all_modes.length > 0) {
            info.engine.display_backend = 'direct-drm(?)'
        } else {
            info.engine.display_backend = 'unknown'
        }

        // 显示相关库列表（不含全盘 find）
        const dispLibs = await sh('ls /lib/libdrm* /lib/libmali* /lib/libEGL* /lib/libGLES* /lib/libgbm* 2>/dev/null | head -8')
        info.engine.display_libs = String(dispLibs).split('\n').map(function(x){return x.trim()}).filter(Boolean)
        const drmRaw = await sh(
            'for c in /sys/kernel/debug/dri/0/state /sys/kernel/debug/dri/1/state; do ' +
            '[ -r "$c" ] && { echo "== $c =="; head -c 900 "$c"; echo; }; done 2>/dev/null | head -c 1800; ' +
            'echo "=SYSFS="; ' +
            'for d in /sys/class/drm/card*/; do ' +
            'n=$(basename "$d"); echo -n "$n:"; ' +
            'cat "$d/status" 2>/dev/null | tr -d "\\n"; echo -n "/"; ' +
            'cat "$d/modes" 2>/dev/null | head -1 | tr -d "\\n"; echo -n "/"; ' +
            'cat "$d/enabled" 2>/dev/null | tr -d "\\n"; echo; ' +
            'done 2>/dev/null | head -8'
        )
        const drmStr = String(drmRaw).trim()
        const sysfsIdx = drmStr.indexOf('=SYSFS=')
        if (sysfsIdx >= 0) {
            info.engine.drm_state_raw = drmStr.slice(0, sysfsIdx).trim().slice(0, 1700)
            info.engine.drm_sysfs = drmStr.slice(sysfsIdx + 8).trim().split('\n')
                .map(function (x) { return x.trim() }).filter(Boolean).slice(0, 8)
        } else {
            info.engine.drm_state_raw = drmStr.slice(0, 1900)
            info.engine.drm_sysfs = []
        }

        const e=info.engine
        e.drm_state_raw=e.drm_state_raw.split('\n').map(l=>l.trim()).filter(l=>/^(?:mode:|active=|enable=|crtc\[|connector\[|plane\[|format=|size=|rotation=|crtc=)/i.test(l)).map(l=>technical(l,200)).join('\n')
        e.miniapp_maps=info.app.render_libs||[]
        e.threads2=info.app.thread_names||[]
        e.libs_usr=String(await sh('ls /usr/lib/*drm* /usr/lib/*mali* /usr/lib/*gbm* /usr/lib/*falcon* /usr/lib/libEGL* /usr/lib/libGLES* 2>/dev/null | head -20')).split('\n').filter(Boolean)
        if(e.compositor_proc || (e.wayland_sock.length && info.app.link_wayland)) e.display_backend='wayland'
        else if(info.app.has_drm_fd && !info.app.link_wayland) e.display_backend='direct-drm'
        else if(e.display_backend==='wayland') e.display_backend='wayland(?)'
    } catch(_){info.engine.graphics_error='incomplete'}
    section='engine'
    try {
        const e=info.engine
        const scan=await sh([
            'lib=; for f in /lib/libfalcon.so /usr/lib/libfalcon.so /oem/*/lib/libfalcon.so /lib/libfalcon.so.* /usr/lib/libfalcon.so.*; do',
            ' [ -s "$f" ] || continue; echo "PATHF=$f"; if [ -z "$lib" ]; then lib=$f; fi',
            'done',
            'if [ -n "$lib" ]; then',
            ' echo "SIZE=$(stat -c %s "$lib" 2>/dev/null)"',
            ' echo "HASH=$(md5sum "$lib" 2>/dev/null | cut -d" " -f1)"',
            ' if command -v timeout >/dev/null && command -v strings >/dev/null; then',
            '  (timeout __SECONDS__ strings "$lib" 2>/dev/null; echo "RC=$?") | LC_ALL=C grep -oE "fps_max|setRenderConfig|refreshRate|Choreographer|DbgCmdMod|DbgLoader|CmdSrv|miniapp-dbg|DbgCmd|Performance|^RC=[0-9]+$"',
            ' elif command -v timeout >/dev/null; then',
            '  LC_ALL=C timeout __SECONDS__ grep -aoE "fps_max|setRenderConfig|refreshRate|Choreographer|DbgCmdMod|DbgLoader|CmdSrv|miniapp-dbg|DbgCmd|Performance" "$lib" 2>/dev/null; echo "RC=$?"',
            ' fi',
            'fi'
        ].join('\n'))
        const lines=scan.split('\n')
        const val=k=>(lines.find(x=>x.startsWith(k+'='))||'').slice(k.length+1)
        e.falcon_paths=lines.filter(x=>x.startsWith('PATHF=')).slice(0,4).map(x=>technical(x.slice(6)))
        e.falcon_size=number(val('SIZE'),1e9);e.falcon_md5=/^[a-f0-9]{32}$/.test(val('HASH'))?val('HASH'):''
        if(e.falcon_paths.length)e.falcon_present=true
        const complete=['0','1'].includes(val('RC'))
        const count=k=>complete?lines.filter(x=>x===k).length:null
        const has=k=>complete?count(k)>0:null
        e.supports_fps_max=has('fps_max');e.fps_max_hits=count('fps_max')
        e.has_choreographer=has('Choreographer');e.has_setrender_route=has('setRenderConfig')
        e.has_refresh_rate_sym=has('refreshRate')
        e.sym_dbgcmd=count('DbgCmdMod');e.sym_dbgloader=count('DbgLoader');e.sym_cmdsrv=count('CmdSrv')
        e.sym_dbgsock=count('miniapp-dbg');e.sym_dbgcmd2=count('DbgCmd');e.sym_perf=count('Performance')
        if(!complete)diag.missing_groups.push('falcon_symbols')
    }catch(_){info.engine.error='incomplete'}
    section='runtime'
    try {
        const e=info.engine
        const raw=await sh('for f in /usr/bin/miniapp /bin/miniapp; do [ -s "$f" ] || continue; echo "$f"; md5sum "$f" 2>/dev/null | cut -d" " -f1; timeout __SECONDS__ grep -aocE "greenui|Choreographer" "$f" 2>/dev/null; break; done')
        const lines=raw.split('\n')
        e.miniapp_bin=/^\/(usr\/)?bin\/miniapp$/.test(lines[0])?lines[0]:''
        e.miniapp_md5=/^[a-f0-9]{32}$/.test(lines[1])?lines[1]:''
        e.miniapp_greenui_hits=number(lines[2],1e7,0)
        e.miniapp_has_greenui=e.miniapp_greenui_hits===null?null:e.miniapp_greenui_hits>0
        const q=await sh('for f in /lib/libquickjs.so /usr/lib/libquickjs.so; do [ -s "$f" ] || continue; timeout __SECONDS__ strings "$f" 2>/dev/null | grep -m1 -oE "20[0-9]{6}"; break; done')
        e.quickjs=/^20\d{6}$/.test(q)?q:''
    }catch(_){info.engine.runtime_error='incomplete'}
    for(const key of ['system','app','hardware','engine','shell'])if(info[key].error&&!diag.failed.includes(key))diag.failed.push(key)
    if(Date.now()>=until)diag.budget_exceeded=true
    diag.duration_ms=Date.now()-started
    diag.unavailable=[]
    for(const g of ['hardware','app','engine','system','fps','shell'])for(const k of Object.keys(info[g])){
        const v=info[g][k]
        if(v==null||v===''||(Array.isArray(v)&&!v.length))diag.unavailable.push(g+'.'+k)
    }
    return info
}
async function getPid(read){
    let pid=await query(read,'pidof miniapp 2>/dev/null')
    if(!pid)pid=await query(read,'pgrep miniapp 2>/dev/null')
    return /^[1-9]\d{0,6}$/.test(pid) && Number(pid)<=4194304?pid:''
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// 第 2 字段 comm 可含空格、括号。按最后一个右括号定位 stat 的 14、15、22 字段。
function sample(text, pid) {
    const end = text.lastIndexOf(') ')
    if (!text.startsWith(pid + ' (') || end < 0) return null
    const fields = text.slice(end + 2).split(/\s+/)
    const valid = v => /^\d+$/.test(v) && Number.isSafeInteger(Number(v))
    if (!valid(fields[11]) || !valid(fields[12]) || !valid(fields[19])) return null
    const ticks = Number(fields[11]) + Number(fields[12])
    return Number.isSafeInteger(ticks) ? { ticks, start: fields[19] } : null
}

async function readSample(sh, pid) {
    return sample(await query(sh, 'cat /proc/' + pid + '/stat 2>/dev/null'), pid)
}

async function stopDriver(stop, driveRedraw) {
    if (typeof stop === 'function') {
        try { if (await bounded(stop(), 500) !== false) return } catch (_) { /* 由旧接口兜底 */ }
    }
    if (await bounded(driveRedraw(false), 500) === false) throw Error('stop_failed')
}

// CPU ticks 负载代理。页面负责串行调用、退出清理和 finally 恢复原档位。
export async function probeFps(sh, setFps, driveRedraw) {
    const out = { ok: false, ticks10: 0, ticks60: 0, ratio: null, effective: false }
    let stage = 'pid_unavailable'
    let start
    try {
        const pid = await getPid(sh)
        if (!/^[1-9]\d{0,6}$/.test(pid) || Number(pid) > 4194304) return { ...out, err: stage }
        for (const fps of [10, 60]) {
            stage = 'set_failed'
            const result = await setFps(fps)
            out['accepted'+fps]=result===true
            // false 表示接口未接受。保留两个等长观测窗口，结果单独标注。null 表示页面取消。
            if (result !== true && result !== false && result !== undefined) return { ...out, err: stage }
            if(result===false)out.referenceOnly=true
            let stop
            let ticks
            try {
                stage = 'drive_failed'
                stop = await bounded(driveRedraw(true), 500)
                if (stop === false) return { ...out, err: stage }
                await wait(400)
                stage = 'sample_invalid'
                const first = await readSample(sh, pid)
                if (!first || (start !== undefined && first.start !== start)) return { ...out, err: stage }
                start = first.start
                const begin=Date.now()
                await wait(1800)
                const last = await readSample(sh, pid)
                if (!last || last.start !== start || last.ticks <= first.ticks) return { ...out, err: stage }
                ticks = last.ticks - first.ticks
                out['ms'+fps]=Date.now()-begin
            } finally {
                const previous = stage
                stage = 'stop_failed'
                await stopDriver(stop, driveRedraw)
                stage = previous
            }
            out['ticks' + fps] = ticks
            if (fps === 10) await wait(200)
        }
        if(out.ms10<1600 || out.ms60<1600 || out.ms10>2200 || out.ms60>2200 || Math.abs(out.ms60-out.ms10)>180)return {...out,err:'timing_unstable'}
        out.ratio = Math.round(100 * out.ticks60 / out.ticks10) / 100
        out.effective = !out.referenceOnly && out.accepted10 && out.accepted60 && out.ticks60 >= 2 * out.ticks10
        if(out.referenceOnly)out.reason='set_unconfirmed' 
        out.ok = true
    } catch (_) { out.err = stage }
    return out
}
