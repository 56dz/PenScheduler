import aboutIconImg from '../../../images/about_icon.png'
import { collectInfo, hmacSha256, toHex, utf8, probeFps } from '../../lib/report.js'

const APP_VERSION = '__VERSION__'
const RELEASE = '2026-12-13'
const LEVELS = [60,48,45,30,20,10]
const HINT = '上传前可补充说明或取消'
const UNAVAILABLE = '设备未接受调帧请求。可以在工具中上传诊断信息。'
const HOST = 'https://log.676767767.xyz'
const RESOLVE = '--resolve log.676767767.xyz:443:45.158.230.37'
const SOCKET = '/var/run/miniapp-dbg.socket'
const TARGET = 'http://localhost/setRenderConfig'
const MODES = [{id:'auto',name:'自动识别',tip:'根据设备方向调整'}, {id:'landscape',name:'横屏模式',tip:'左右滑动，适合词典笔'}, {id:'portrait',name:'竖屏模式',tip:'上下滑动，适合长屏设备'}]
const CONFIRM = {
    clean:['清理旧日志？','仅清理已轮转的 YD_PEN_APP 日志，保留当前日志和其他应用文件。'],
    reboot:['重启设备？','未保存的内容可能丢失。确认后立即重启。'],
    poweroff:['关闭设备？','确认后立即关机，需按电源键重新开机。'],
    reset:['还原帧率设置？','关闭本应用的开机保持并请求 30 FPS。布局和公告记录将保留。']
}

// Bridge 的绑定依赖页面作用域。空输出不表示成功。
async function sh(cmd) {
    try {
        const r = await require('bridge').Shell.execAsync(cmd)
        return String((r && r.output) || '').trim()
    } catch (_) { return '' }
}
function dataPath() {
    let dir = typeof $dataDir !== 'undefined' && $dataDir ? String($dataDir) : ''
    if (!dir && typeof $workspace !== 'undefined' && $workspace) dir = String($workspace).replace(/\/+$/, '').replace(/\/[ab]$/, '') + '/data'
    if (!dir && typeof $appid !== 'undefined' && String($appid)==='8001910000000099') dir='/userdata/miniapp/data/mini_app/pkg/8001910000000099/data'
    dir = dir.replace(/\/{2,}/g,'/').replace(/\/+$/, '')
    return /^\/(?:userdisk|userdata)\/(?:secondary\/)?miniapp\/data\/mini_app\/pkg\/8001910000000099\/data$/.test(dir) ? dir : ''
}
function quote(text) { return "'" + String(text).replace(/'/g, "'\\''") + "'" }
async function save(dir, file, text) {
    if (!dir || !['target_fps','ann_seen','layout_mode','upload.json'].includes(file)) return false
    const path = dir + '/' + file
    const tmp = path + '.new.' + Date.now()
    return await sh('umask 077; (set -C; printf %s ' + quote(text) + ' > ' + tmp + ') && mv -f ' + tmp + ' ' + path + ' && echo SAVED') === 'SAVED'
}
async function load(dir, file) { return dir ? sh('cat ' + dir + '/' + file + ' 2>/dev/null') : '' }
let _fpsctl = undefined
let renderRoute = ''
function fpsctl() {
    if (_fpsctl !== undefined) return _fpsctl
    try {
        const m = require('fpsctl')
        _fpsctl = m && typeof m.setFps === 'function' ? m : null
    } catch (_) { _fpsctl = null }
    return _fpsctl
}
function probeNativeFps() {
    const m = fpsctl()
    if (!m || typeof m.probe !== 'function') return null
    try {
        const r = JSON.parse(m.probe())
        return r && r.ok ? r : null
    } catch (_) { return null }
}
function setNativeFps(f) {
    const m = fpsctl()
    if (!m) return false
    try {
        const r = JSON.parse(m.setFps(f))
        return !!(r && r.ok)
    } catch (_) { return false }
}
async function setLevel(f) {
    if (!LEVELS.includes(f)) return false
    if (renderRoute !== 'fpsctl') {
        const payload = JSON.stringify({key:'max_fps', value:String(f)})
        const r = await sh('curl -s -m 3 --unix-socket ' + SOCKET + " -X POST -H 'Content-Type: application/json' -d " + quote(payload) + ' ' + TARGET)
        try {
            if (JSON.parse(r).ret === 0) {
                renderRoute = 'dbg'
                return true
            }
        } catch (_) {}
        if (renderRoute === 'dbg') return false
    }
    if (setNativeFps(f)) {
        renderRoute = 'fpsctl'
        return true
    }
    return false
}
function readScreen(raw) {
    let s
    try { s = JSON.parse(raw).screen } catch (_) {}
    if (!s) {
        const part = (raw.match(/"screen"\s*:\s*\{[^}]*\}/) || [''])[0]
        s = {}
        for (const k of ['width','height','direction','fps_max']) s[k] = (part.match(new RegExp('"'+k+'"\\s*:\\s*"?(\\d+)')) || [])[1]
    }
    const valid = v => Number.isInteger(+v) && +v >= 200 && +v <= 8192
    return {w:valid(s.width)? +s.width :936, h:valid(s.height)? +s.height :280, direction:Number(s.direction)||0, fps:LEVELS.includes(+s.fps_max)? +s.fps_max :30}
}
const MONITOR = 'for i in 0 1 2 3 4 5 6 7; do f=/sys/devices/system/cpu/cpu$i/cpufreq/scaling_cur_freq; if [ -r "$f" ]; then read v < "$f" && echo C$i=$v; fi; done; for k in capacity temp voltage_now current_now; do f=/sys/class/power_supply/battery/$k; if [ -r "$f" ]; then read v < "$f" && echo $k=$v; fi; done'
function readings(raw) {
    const cores = [], b = {capacity:'–',temp:'–',voltage:'–',current:'–'}
    for (const line of raw.split('\n')) {
        const m = /^(C[0-7]|capacity|temp|voltage_now|current_now)=(-?\d+)$/.exec(line.trim())
        if (!m) continue
        const k=m[1], n=Number(m[2])
        if (k[0]==='C' && n>0) cores.push({id:k[1],ghz:(n/1e6).toFixed(2)})
        if (k==='capacity' && n>=0 && n<=100) b.capacity=n
        if (k==='temp') b.temp=Math.round(n/10)
        if (k==='voltage_now') b.voltage=(n/1e6).toFixed(2)
        if (k==='current_now') b.current=Math.round(n/1000)
    }
    return {cores,b}
}
function sizeText(kb) { return kb >= 1024 ? (kb/1024).toFixed(1)+' MB' : kb+' KB' }
const LOG_FILES = 'for f in /userdata/applog/YD_PEN_APP.log.[0-9]*; do [ -f "$f" ] && [ ! -L "$f" ] || continue; case "${f##*/YD_PEN_APP.log.}" in *[!0-9]*) continue;; esac; '
async function logKB() {
    const r = await sh('[ -d /userdata/applog ] || exit 1; '+LOG_FILES+'du -k "$f" || exit 1; done; echo END')
    if (!r.endsWith('END')) return null
    return r.split('\n').reduce((t,s)=> t + (parseInt(s,10)||0),0)
}
