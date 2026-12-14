// 笔上调度 PenScheduler —— 系统状态与控制
// 通过 bridge.Shell 执行 root 命令

function getShell() {
    const b = require('bridge')
    return b && b.Shell
}

// 同步等待 shell 输出
async function sh(cmd) {
    try {
        const S = getShell()
        if (!S) return ''
        const r = await S.execAsync(cmd)
        return ((r && r.output) || '').replace(/\n$/, '')
    } catch (e) {
        return ''
    }
}

async function shNum(cmd, def = -1) {
    const s = await sh(cmd)
    const n = parseInt(s, 10)
    return isNaN(n) ? def : n
}

// 批量读多个值（一次 shell 调用，减少往返）
async function shBatch(cmds) {
    const script = cmds.map((c, i) => `echo "__${i}__"; ${c}`).join(' ; ')
    const out = await sh(script)
    const result = {}
    const parts = out.split(/__(\d+)__/)
    for (let i = 1; i < parts.length; i += 2) {
        result[parseInt(parts[i], 10)] = (parts[i + 1] || '').trim()
    }
    return cmds.map((_, i) => result[i] || '')
}

export async function readAll() {
    const v = await shBatch([
        'cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor',
        'cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq',
        'cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_available_frequencies',
        'cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_available_governors',
        'cat /sys/class/power_supply/battery/capacity',
        'cat /sys/class/power_supply/battery/temp',
        'cat /sys/class/power_supply/battery/voltage_now',
        'cat /sys/class/power_supply/battery/current_now',
        'cat /sys/class/power_supply/battery/status',
        'cat /sys/class/power_supply/battery/charge_full',
        'cat /userdisk/penscheduler/target_fps',
        'grep -c penscheduler/boot.sh /userdisk/skip_re/skip_login.sh',
        'cat /tmp/app_crash_count',
    ])

    const gov = v[0] || 'unknown'
    const cur = parseInt(v[1], 10) || 0
    const avF = (v[2] || '').split(/\s+/).map(x => parseInt(x, 10)).filter(x => x > 0)
    const avG = (v[3] || '').split(/\s+/).filter(Boolean)

    const cap = parseInt(v[4], 10) || 0
    const temp = (parseInt(v[5], 10) || 0) / 10
    const volt = (parseInt(v[6], 10) || 0) / 1e6
    const curMa = (parseInt(v[7], 10) || 0) / 1000
    const status = v[8] || '-'
    const full = parseInt(v[9], 10) || 0

    let remainMin = -1
    const charging = status === 'Charging' || status === 'Full'
    if (!charging && curMa < -10 && cap > 0 && full > 0) {
        const remainMah = (full / 1000) * (cap / 100)
        remainMin = Math.round((remainMah / Math.abs(curMa)) * 60)
    }

    let policy = 'performance'
    if (gov === 'userspace') policy = 'low'
    else if (gov === 'ondemand') policy = 'ondemand'

    const savedFps = parseInt(v[10], 10)
    const persistent = parseInt(v[11], 10) > 0
    const crashCount = parseInt(v[12], 10)

    return {
        cpu: { governor: gov, curFreq: cur, availFreqs: avF, availGovs: avG, policy },
        battery: { capacity: cap, temp, voltage: volt.toFixed(2), current: Math.round(curMa), status, remainMin },
        fps: savedFps > 0 ? savedFps : 60,
        persistent,
        crashCount: isNaN(crashCount) ? 0 : crashCount,
    }
}

// ---------- 控制 ----------

export async function setFps(fps) {
    const body = '{"key":"max_fps","value":"' + fps + '"}'
    const out = await sh(
        "curl -s -m 3 --unix-socket /var/run/miniapp-dbg.socket -X POST " +
        "-H 'Content-Type: application/json' -d '" + body + "' " +
        "http://localhost/setRenderConfig"
    )
    const ok = out.indexOf('"ret": 0') >= 0 || out.indexOf('"ret":0') >= 0
    if (ok) {
        await sh(`mkdir -p /userdisk/penscheduler; echo ${fps} > /userdisk/penscheduler/target_fps`)
    }
    return ok
}

export async function setCpuPolicy(policy) {
    const arg = policy === 'performance' ? 'high' : (policy === 'low' ? 'low' : 'ondemand')
    const has = await sh('command -v freq_adj >/dev/null 2>&1 && echo 1 || echo 0')
    if (has === '1') {
        await sh('freq_adj ' + arg)
    } else if (policy === 'low') {
        await sh('for c in 0 1 2 3; do echo userspace > /sys/devices/system/cpu/cpu$c/cpufreq/scaling_governor; echo 408000 > /sys/devices/system/cpu/cpu$c/cpufreq/scaling_setspeed; done')
    } else {
        await sh('for c in 0 1 2 3; do echo ' + policy + ' > /sys/devices/system/cpu/cpu$c/cpufreq/scaling_governor; done')
    }
    await sh(`mkdir -p /userdisk/penscheduler; echo ${policy} > /userdisk/penscheduler/policy`)
    const now = await sh('cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor')
    const expect = policy === 'low' ? 'userspace' : policy
    return now === expect
}

export async function setPersistent(on, fps, policy) {
    const H = '/userdisk/skip_re/skip_login.sh'
    if (on) {
        const arg = policy === 'performance' ? 'high' : (policy === 'low' ? 'low' : 'ondemand')
        const script = [
            '#!/bin/sh',
            'D=/userdisk/penscheduler',
            'T=/etc/miniapp/resources/cfg.json',
            '[ -f $D/cfg.json ] && mount --bind $D/cfg.json $T 2>/dev/null',
            'command -v freq_adj >/dev/null 2>&1 && freq_adj ' + arg,
            'i=0',
            'while [ $i -lt 60 ]; do',
            "  R=$(curl -s -m 2 --unix-socket /var/run/miniapp-dbg.socket -X POST \\",
            "      -H 'Content-Type: application/json' \\",
            '      -d \'{"key":"max_fps","value":"' + fps + '"}\' \\',
            '      http://localhost/setRenderConfig 2>/dev/null)',
            '  case "$R" in *\'"ret": 0\'*) break;; esac',
            '  i=$((i+1)); sleep 1',
            'done',
        ].join('\n') + '\n'
        const b64 = btoa(unescape(encodeURIComponent(script)))
        await sh(`mkdir -p /userdisk/penscheduler; echo '${b64}' | base64 -d > /userdisk/penscheduler/boot.sh; chmod 755 /userdisk/penscheduler/boot.sh`)

        const has = await sh(`test -f ${H} && echo 1 || echo 0`)
        if (has === '1') {
            const already = await sh(`grep -c "penscheduler/boot.sh" ${H} 2>/dev/null`)
            if (!(parseInt(already, 10) > 0)) {
                await sh(`chattr -i ${H} 2>/dev/null`)
                await sh(`printf '\\n# [笔上调度]\\n[ -x /userdisk/penscheduler/boot.sh ] && /userdisk/penscheduler/boot.sh &\\n' >> ${H}`)
                await sh(`chattr +i ${H} 2>/dev/null`)
            }
        }
    } else {
        await sh(`chattr -i ${H} 2>/dev/null`)
        await sh(`sed -i '/penscheduler\\/boot.sh/d' ${H} 2>/dev/null`)
        await sh(`sed -i '/# \\[笔上调度\\]/d' ${H} 2>/dev/null`)
        await sh(`chattr +i ${H} 2>/dev/null`)
    }
    return true
}

export async function setBrightTime(sec) {
    await sh(`hal-screen bright_time ${sec}`)
    const v = await shNum('hal-screen bright_time 2>&1 | grep -o "[0-9]*$"')
    return v === sec
}
