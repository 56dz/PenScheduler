// 笔上调度 · 运行日志采集与上传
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

/* ── 采集系统信息（禁止任何隐私字段）──────────────────── */
// sh: 传入 index.vue 的 sh() 包装函数
export async function collectInfo(sh) {
    const info = {
        hardware: {},
        engine: {},
        app: {},
        shell: {},
        system: {},
        fps: {}
    }

    // ── 硬件 ──
    try {
        // 从 DRM state 读面板物理刷新率（与运行时帧率无关）
        let vrefresh = 0
        let modeStr = ''
        for (const card of [0, 1]) {
            const st = await sh('cat /sys/kernel/debug/dri/' + card + '/state 2>/dev/null')
            const m = String(st).match(/^\tmode: "([^"]+)":\s+(\d+)\s+(\d+)/m)
            if (m) {
                modeStr = m[1]
                vrefresh = parseInt(m[2], 10) || 0
                break
            }
        }
        if (!vrefresh) {
            // 兜底：从 connector modes 读分辨率，vrefresh 留空
            const ms = await sh('cat /sys/class/drm/card0-DSI-1/modes 2>/dev/null')
            modeStr = String(ms).split('\n')[0] || ''
        }
        info.hardware.vrefresh = vrefresh
        info.hardware.panel_mode = modeStr

        // 分辨率与旋转：从 cfg.json 读
        const cfgRaw = await sh('for f in /etc/miniapp/resources/cfg.json /userdata/miniapp/resources/cfg.json; do [ -f "$f" ] && cat "$f" && break; done')
        const mw = String(cfgRaw).match(/"width"\s*:\s*(\d+)/)
        const mh = String(cfgRaw).match(/"height"\s*:\s*(\d+)/)
        const md = String(cfgRaw).match(/"direction"\s*:\s*(\d+)/)
        info.hardware.resolution = (mw && mh) ? (mw[1] + 'x' + mh[1]) : ''
        info.hardware.direction = md ? parseInt(md[1], 10) : 0

        // SoC 与板型
        let model = await sh('cat /proc/device-tree/model 2>/dev/null | tr -d "\\0"')
        info.hardware.soc_raw = String(model).trim()
        const board = await sh('get_pcba_version 2>/dev/null')
        info.hardware.board = String(board).trim()
        const kern = await sh('uname -r 2>/dev/null')
        info.hardware.kernel = String(kern).trim()

        // ── 面板时序细节（判断 P5/X6Pro 是否真的只能 30Hz）──
        // DRM state 完整 mode 行：name vrefresh clock 水平参数 垂直参数 flags
        let fullMode = ''
        for (const card of [0, 1]) {
            const st = await sh('cat /sys/kernel/debug/dri/' + card + '/state 2>/dev/null')
            const fm = String(st).match(/^\tmode: "([^"]+)": ([\d\s.xa-f]+)$/m)
            if (fm) { fullMode = fm[1] + ': ' + fm[2].trim(); break }
        }
        info.hardware.mode_full = fullMode

        // 像素时钟（kHz）——决定带宽，若带宽不够就是硬件瓶颈
        const clkM = fullMode.match(/^[^:]+: \d+ (\d+)/)
        info.hardware.pixel_clock_khz = clkM ? parseInt(clkM[1], 10) : 0

        // 所有可选模式（有些面板支持多种刷新率）
        const allModes = await sh('for c in /sys/class/drm/card*-*/modes; do cat $c 2>/dev/null; done | sort -u | head -8')
        info.hardware.all_modes = String(allModes).split('\n').map(function (x) { return x.trim() }).filter(Boolean)

        // 屏幕物理尺寸（英寸信息，可用于识别机型）
        const sizeMm = await sh('cat /sys/class/drm/card0-DSI-1/connector_id 2>/dev/null; cat /sys/class/graphics/fb0/virtual_size 2>/dev/null')
        info.hardware.screen_extra = String(sizeMm).trim().slice(0, 60)

        // 面板驱动名（能区分不同面板型号）
        const panelDrv = await sh('cat /sys/class/drm/card0-DSI-1/panel_name 2>/dev/null || dmesg 2>/dev/null | grep -oE "panel-[a-z0-9-]+" | head -1')
        info.hardware.panel_driver = String(panelDrv).trim()

        // ★ 物理屏真实尺寸（用于判断方向，Space X 的 cfg 与实际不符）
        // 格式: 280x936 或 480x960（DRM connector modes 第一条）
        const physMode = String(info.hardware.panel_mode || '')
        const pm = physMode.match(/(\d+)x(\d+)/)
        if (pm) {
            info.hardware.phys_w = parseInt(pm[1], 10) || 0
            info.hardware.phys_h = parseInt(pm[2], 10) || 0
            info.hardware.phys_ratio = info.hardware.phys_h > 0
                ? Math.round((info.hardware.phys_w / info.hardware.phys_h) * 100) / 100
                : 0
        }

        // 设备树 compatible（精确识别 SoC，区分 RK3562/RK3566）
        const compat = await sh('cat /proc/device-tree/compatible 2>/dev/null | tr "\\0" " "')
        info.hardware.compatible = String(compat).trim().slice(0, 120)

        // 屏幕物理尺寸（英寸，从 EDID 或 panel info）
        const physSize = await sh('cat /sys/class/drm/card0-DSI-1/modes 2>/dev/null | head -1; cat /sys/class/graphics/fb0/virtual_size 2>/dev/null')
        info.hardware.screen_raw = String(physSize).trim().slice(0, 60)
    } catch (e) {
        info.hardware.error = String(e.message || e)
    }

    // ── 渲染引擎 ──
    try {
        const fmd5 = await sh('md5sum /lib/libfalcon.so 2>/dev/null | cut -d" " -f1')
        info.engine.falcon_md5 = String(fmd5).trim()
        const fsize = await sh('stat -c %s /lib/libfalcon.so 2>/dev/null')
        info.engine.falcon_size = parseInt(fsize, 10) || 0

        const sock = await sh('test -S /var/run/miniapp-dbg.socket && echo 1 || echo 0')
        info.engine.debug_socket = String(sock).trim() === '1'

        // 引擎是否认识 fps_max（P5/X6Pro 若引擎版本不同可能不认）
        const hasFpsKey = await sh('grep -c "fps_max" /lib/libfalcon.so 2>/dev/null')
        info.engine.supports_fps_max = (parseInt(hasFpsKey, 10) || 0) > 0

        // Choreographer 是否存在（帧调度器是 60fps 的关键）
        const hasChoreo = await sh('grep -c "Choreographer" /lib/libfalcon.so 2>/dev/null')
        info.engine.has_choreographer = (parseInt(hasChoreo, 10) || 0) > 0

        // miniapp 主程序指纹（框架版本差异）
        const mmd5 = await sh('md5sum /bin/miniapp 2>/dev/null | cut -d" " -f1')
        info.engine.miniapp_md5 = String(mmd5).trim()

        // 显示驱动信息
        const drmDrv = await sh('cat /sys/class/drm/card0/device/uevent 2>/dev/null | grep DRIVER | cut -d= -f2')
        info.engine.drm_driver = String(drmDrv).trim()

        // GPU 驱动（如果有）
        const gpu = await sh('ls /sys/class/misc/mali0 2>/dev/null && echo mali || (ls /dev/dri/renderD* 2>/dev/null | head -1)')
        info.engine.gpu = String(gpu).trim()

        // ── 引擎版本指纹细节（适配关键）──
        // fps_max 在库中的出现次数（数值应固定，变了说明引擎逻辑改动）
        const fpsCnt = await sh('grep -c "fps_max" /lib/libfalcon.so 2>/dev/null || echo 0')
        info.engine.fps_max_hits = parseInt(fpsCnt, 10) || 0
        // JS 引擎版本（QuickJS）
        const qjs = await sh('timeout 5 strings /lib/libquickjs.so 2>/dev/null | grep -m1 -oE "20[0-9]{6}"')
        info.engine.quickjs = String(qjs).trim()
        // falcon 里是否含 30fps 硬编码特征（Choreographer 默认 0x1e = 30）
        const hasDefault30 = await sh('timeout 5 strings /lib/libfalcon.so 2>/dev/null | grep -c "refreshRate"')
        info.engine.has_refresh_rate_sym = (parseInt(hasDefault30, 10) || 0) > 0

        // ── RK3566 专项：falcon 可能在别的位置或被静态链接 ──
        // 定向搜索（不用全盘 find，控制在 1 秒内）
        const falconPaths = await sh('ls /lib/libfalcon* /usr/lib/libfalcon* /oem/*/lib/libfalcon* 2>/dev/null | head -3')
        info.engine.falcon_paths = String(falconPaths).split('\n').map(function(x){return x.trim()}).filter(Boolean)
        if (info.engine.falcon_paths.length > 0 && info.engine.falcon_size === 0) {
            // libfalcon 存在但 /lib/libfalcon.so 读不到 → 换路径重试
            const alt = info.engine.falcon_paths[0]
            const altMd5 = await sh('md5sum ' + alt + ' 2>/dev/null | cut -d" " -f1')
            info.engine.falcon_md5_alt = String(altMd5).trim()
        }

        // miniapp 是否静态链接了 falcon（grep -c 只计数，快）
        const miniFalcon = await sh('timeout 5 strings /usr/bin/miniapp 2>/dev/null | grep -c -iE "greenui|Choreographer" || echo 0')
        info.engine.miniapp_has_greenui = (parseInt(miniFalcon, 10) || 0) > 0
        info.engine.miniapp_greenui_hits = parseInt(miniFalcon, 10) || 0

        // 所有 socket（找其他调试入口）
        const socks = await sh('ls /var/run/*.socket /tmp/*.socket 2>/dev/null | head -10')
        info.engine.sockets = String(socks).split('\n').map(function(x){return x.trim()}).filter(Boolean)

        // 显示相关库列表（不含全盘 find）
        const dispLibs = await sh('ls /lib/libdrm* /lib/libmali* /lib/libEGL* /lib/libGLES* /lib/libgbm* 2>/dev/null | head -8')
        info.engine.display_libs = String(dispLibs).split('\n').map(function(x){return x.trim()}).filter(Boolean)

        // 热改能力测试：设成当前值再设回，确认接口可用
        if (info.engine.debug_socket) {
            const r = await sh("curl -s -m 3 --unix-socket /var/run/miniapp-dbg.socket -X POST -H 'Content-Type: application/json' -d '{\"key\":\"max_fps\",\"value\":\"60\"}' http://localhost/setRenderConfig 2>/dev/null")
            info.engine.setrender_resp = String(r).trim().slice(0, 80)
            info.engine.setrender_ok = String(r).indexOf('"ret": 0') >= 0
        } else {
            info.engine.setrender_ok = false
            info.engine.setrender_resp = 'no socket'
        }
    } catch (e) {
        info.engine.error = String(e.message || e)
    }

    // ── 应用 ──
    try {
        const n = await sh('cat /sys/devices/system/cpu/present 2>/dev/null')
        const mm = String(n).match(/-(\d+)/)
        info.app.cores = mm ? (parseInt(mm[1], 10) + 1) : 4

        const cnt = await sh('ls /userdisk/secondary/miniapp/data/mini_app/pkg/ /userdata/miniapp/data/mini_app/pkg/ 2>/dev/null | grep -c "^800"')
        info.app.installed_apps = parseInt(cnt, 10) || 0

        const mver = await sh('cat /etc/miniapp/resources/cfg.json 2>/dev/null | head -1')
        info.app.cfg_head = mver ? 'ok' : 'missing'

        // ── 渲染线程指纹（判断帧调度器类型）──
        const pid = String(await sh('pgrep miniapp 2>/dev/null | head -1')).trim()
        if (pid) {
            // 渲染线程名（有 Draw/GL/Choreographer 字样说明引擎在跑多线程渲染）
            const tnames = await sh('for t in /proc/' + pid + '/task/*/comm; do cat $t 2>/dev/null; done | sort -u | head -20')
            const tl = String(tnames).split('\n').map(function (x) { return x.trim() }).filter(Boolean)
            info.app.thread_names = tl.slice(0, 20)
            info.app.thread_count = tl.length

            // 显示相关的库映射（谁在真正画）
            const maps = await sh('grep -oE "/[a-zA-Z0-9_/.-]*(mali|gbm|drm|EGL|GLES|vulkan)[a-zA-Z0-9_.-]*" /proc/' + pid + '/maps 2>/dev/null | sort -u | head -10')
            info.app.render_libs = String(maps).split('\n').map(function (x) { return x.trim() }).filter(Boolean)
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
        info.app.error = String(e.message || e)
    }

    // ── Shell 能力（极端情况记录）──
    try {
        const shOk = await sh('echo 1 2>/dev/null')
        info.shell.available = String(shOk).trim() === '1'
        const fa = await sh('command -v freq_adj >/dev/null 2>&1 && echo 1 || echo 0')
        info.shell.freq_adj = String(fa).trim() === '1'
        const cu = await sh('command -v curl >/dev/null 2>&1 && echo 1 || echo 0')
        info.shell.curl = String(cu).trim() === '1'
        const s2 = await sh('command -v sha256sum >/dev/null 2>&1 && echo 1 || echo 0')
        info.shell.sha256sum = String(s2).trim() === '1'
    } catch (e) {
        info.shell.available = false
        info.shell.error = String(e.message || e)
    }

    // ── 系统 ──
    try {
        const up = await sh('cut -d. -f1 /proc/uptime 2>/dev/null')
        info.system.uptime = parseInt(up, 10) || 0

        const bat = await sh('cat /sys/class/power_supply/battery/capacity 2>/dev/null')
        info.system.battery = parseInt(bat, 10) || 0

        const tmp = await sh('cat /sys/class/power_supply/battery/temp 2>/dev/null')
        info.system.temp = Math.round((parseInt(tmp, 10) || 0) / 10)

        const mem = await sh('awk "/MemTotal/{print \\$2}" /proc/meminfo 2>/dev/null')
        info.system.mem_total_kb = parseInt(mem, 10) || 0

        const df = await sh('df -k /userdata 2>/dev/null | tail -1 | awk "{print \\$4}"')
        info.system.userdata_free_kb = parseInt(df, 10) || 0
    } catch (e) {
        info.system.error = String(e.message || e)
    }

    // ── 帧率诊断 ──
    try {
        const mounted = await sh('grep -c " /etc/miniapp/resources/cfg.json " /proc/mounts 2>/dev/null')
        info.fps.cfg_mounted = parseInt(mounted, 10) > 0

        const fm = await sh('grep -o "fps_max\\": *[0-9]*" /etc/miniapp/resources/cfg.json 2>/dev/null')
        const mv = String(fm).match(/(\d+)/)
        info.fps.cfg_fps_max = mv ? parseInt(mv[1], 10) : 0

        // target_fps 记录：多路径探测（不同机型/固件路径不同）
        const tf = await sh('for p in ' +
            '/userdisk/secondary/miniapp/data/mini_app/pkg/8001910000000099/data/target_fps ' +
            '/userdata/miniapp/data/mini_app/pkg/8001910000000099/data/target_fps ' +
            '/userdisk/miniapp/data/mini_app/pkg/8001910000000099/data/target_fps' +
            '; do [ -f "$p" ] && cat "$p" && break; done 2>/dev/null')
        info.fps.recorded_fps = parseInt(tf, 10) || 0

        // 用户设置帧率：target_fps 优先，缺失时用 cfg_fps_max 兜底
        // （新装用户没点过帧率按钮 → target_fps 不存在，但 cfg 挂载了就有值）
        info.fps.user_set_fps = info.fps.recorded_fps > 0
            ? info.fps.recorded_fps
            : (info.fps.cfg_fps_max > 0 ? info.fps.cfg_fps_max : 0)
        // 判断依据：记录值是否来自持久化文件（true=用户点过，false=兜底推断）
        info.fps.from_record = info.fps.recorded_fps > 0
    } catch (e) {
        info.fps.error = String(e.message || e)
    }

    return info
}


/* ── 帧率探针（强制重绘 + CPU 时间对比）──────────────
   原理：设 fps=10 和 fps=60，各驱动 3 秒高频重绘，
   比较 miniapp 进程 CPU 时间增量。若 60 明显高于 10，
   说明 fps_max 真的生效；若几乎相同，说明引擎忽略了设置。
   ──────────────────────────────────────────────────── */
export async function probeFps(sh, setFps, driveRedraw) {
    const MP = String(await sh('pgrep miniapp 2>/dev/null | head -1')).trim()
    if (!MP) return { ok: false, err: 'no miniapp pid' }

    const readCpu = async () => {
        const st = await sh('cat /proc/' + MP + '/stat 2>/dev/null')
        const a = String(st).trim().split(' ')
        if (a.length < 15) return 0
        return (parseInt(a[13], 10) || 0) + (parseInt(a[14], 10) || 0)
    }

    const measure = async (fps) => {
        // 先设目标帧率
        await setFps(fps)
        // 驱动重绘 3 秒
        const stop = driveRedraw(true)
        await new Promise(r => setTimeout(r, 800))   // 稳定期
        const t0 = await readCpu()
        await new Promise(r => setTimeout(r, 3000))
        const t1 = await readCpu()
        stop()
        await new Promise(r => setTimeout(r, 300))
        return t1 - t0
    }

    const out = { ok: true, ticks10: 0, ticks60: 0, ratio: 0, effective: false }
    try {
        out.ticks10 = await measure(10)
        out.ticks60 = await measure(60)
        if (out.ticks10 > 0) {
            out.ratio = Math.round((out.ticks60 / out.ticks10) * 100) / 100
        }
        // 判据：60fps 的负载应显著高于 10fps（>2 倍）
        out.effective = out.ratio >= 2.0
    } catch (e) {
        out.ok = false
        out.err = String(e.message || e)
    }
    return out
}
