// 笔上调度 PenScheduler — 系统状态读取与策略控制
// 所有操作走 Shell.exec()（miniapp 框架自带 root shell）

export interface CpuInfo {
  governor: string;
  curFreq: number;      // kHz
  availFreqs: number[]; // kHz
  availGovs: string[];
}

export interface BatteryInfo {
  capacity: number;   // %
  temp: number;       // ℃
  voltage: number;    // V
  current: number;    // mA（正=充电，负=放电）
  status: string;
  health: string;
  remainMin: number;  // 预计剩余分钟，-1 表示未知/充电中
}

export interface SysInfo {
  cpu: CpuInfo;
  battery: BatteryInfo;
  fps: number;        // 当前设定的目标帧率
  hasFreqAdj: boolean;
  hasDbgSock: boolean;
  cfgMounted: boolean;
}

// ---------- 底层执行 ----------

async function sh(cmd: string): Promise<string> {
  try {
    const out = await Shell.exec(cmd);
    return (out || '').trim();
  } catch (e: any) {
    return '';
  }
}

async function shNum(cmd: string, def = -1): Promise<number> {
  const s = await sh(cmd);
  const n = parseInt(s, 10);
  return isNaN(n) ? def : n;
}

// ---------- 读取 CPU ----------

export async function readCpu(): Promise<CpuInfo> {
  const [govRaw, freqRaw, availRaw, govsRaw] = await Promise.all([
    sh('cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor'),
    sh('cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq'),
    sh('cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_available_frequencies'),
    sh('cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_available_governors'),
  ]);
  return {
    governor: govRaw || 'unknown',
    curFreq: parseInt(freqRaw, 10) || 0,
    availFreqs: (availRaw || '').split(/\s+/).map(s => parseInt(s, 10)).filter(n => n > 0),
    availGovs: (govsRaw || '').split(/\s+/).filter(Boolean),
  };
}

// ---------- 读取电池 ----------

export async function readBattery(): Promise<BatteryInfo> {
  const [cap, temp, volt, cur, status, health, full, chgCnt, acStat] = await Promise.all([
    shNum('/sys/class/power_supply/battery/capacity'),
    shNum('/sys/class/power_supply/battery/temp'),
    shNum('/sys/class/power_supply/battery/voltage_now'),
    shNum('/sys/class/power_supply/battery/current_now'),
    sh('cat /sys/class/power_supply/battery/status'),
    sh('cat /sys/class/power_supply/battery/health'),
    shNum('/sys/class/power_supply/battery/charge_full'),
    shNum('/sys/class/power_supply/battery/charge_counter'),
    sh('cat /sys/class/power_supply/ac/status'),
  ]);

  const mA = cur / 1000;                 // µA → mA
  const charging = status === 'Charging' || acStat === 'Charging';
  let remainMin = -1;
  if (!charging && mA < -10 && cap > 0 && full > 0) {
    // (剩余容量 mAh) / (放电电流 mA) * 60
    const remainMah = (full / 1000) * (cap / 100);
    remainMin = Math.round((remainMah / Math.abs(mA)) * 60);
  }

  return {
    capacity: cap,
    temp: temp / 10,
    voltage: volt / 1e6,
    current: mA,
    status: status || 'Unknown',
    health: health || '-',
    remainMin,
  };
}

// ---------- 读取系统概览 ----------

export async function readSys(): Promise<SysInfo> {
  const [cpu, battery, hasFreqAdj, hasDbgSock, cfgMounted] = await Promise.all([
    readCpu(),
    readBattery(),
    sh('command -v freq_adj >/dev/null 2>&1 && echo 1 || echo 0'),
    sh('test -S /var/run/miniapp-dbg.socket && echo 1 || echo 0'),
    sh('grep -q " /etc/miniapp/resources/cfg.json " /proc/mounts && echo 1 || echo 0'),
  ]);

  // 当前目标帧率：从 cfg 挂载或持久化配置读
  let fps = 30;
  const cfgFps = await sh('grep -o \'"fps_max": *[0-9]*\' /etc/miniapp/resources/cfg.json 2>/dev/null | grep -o "[0-9]*$"');
  if (cfgFps) fps = parseInt(cfgFps, 10) || 30;
  const savedFps = await shNum('/userdisk/penscheduler/target_fps');
  if (savedFps > 0) fps = savedFps;

  return {
    cpu,
    battery,
    fps,
    hasFreqAdj: hasFreqAdj === '1',
    hasDbgSock: hasDbgSock === '1',
    cfgMounted: cfgMounted === '1',
  };
}

// ---------- 帧率控制（热改，不重启） ----------

export async function setFps(fps: number): Promise<boolean> {
  const body = `{"key":"max_fps","value":"${fps}"}`;
  const r = await sh(
    `curl -s -m 3 --unix-socket /var/run/miniapp-dbg.socket -X POST ` +
    `-H "Content-Type: application/json" -d '${body}' ` +
    `http://localhost/setRenderConfig`
  );
  const ok = r.indexOf('"ret": 0') >= 0 || r.indexOf('"ret":0') >= 0;
  if (ok) {
    await sh(`echo ${fps} > /userdisk/penscheduler/target_fps`);
  }
  return ok;
}

// 持久化帧率：重建 cfg.json 并挂载
export async function persistFps(fps: number): Promise<boolean> {
  const script = [
    'D=/userdisk/penscheduler',
    'T=/etc/miniapp/resources/cfg.json',
    'mkdir -p $D',
    '# 先取原始 cfg（若已挂载则先卸）',
    'grep -q " $T " /proc/mounts && umount $T 2>/dev/null',
    'sed "s/\\"fps_max\\": *[0-9]*/\\"fps_max\\": ' + fps + '/" $T > $D/cfg.json.tmp 2>/dev/null',
    'if ! grep -q "fps_max" $D/cfg.json.tmp 2>/dev/null; then',
    '  sed "s/\\"screen\\": {/\\"screen\\": {\\n        \\"fps_max\\": ' + fps + ',/" $T > $D/cfg.json.tmp',
    'fi',
    'mv $D/cfg.json.tmp $D/cfg.json',
    'mount --bind $D/cfg.json $T',
    'echo ' + fps + ' > $D/target_fps',
  ].join('; ');
  const out = await sh(script);
  const check = await sh('grep -o "[0-9]*" <<< "$(grep fps_max /etc/miniapp/resources/cfg.json)"');
  return check.indexOf(String(fps)) >= 0;
}

// ---------- CPU 策略控制 ----------

export type CpuPolicy = 'performance' | 'ondemand' | 'low';

export async function setCpuPolicy(policy: CpuPolicy): Promise<boolean> {
  const hasFreqAdj = (await sh('command -v freq_adj >/dev/null 2>&1 && echo 1 || echo 0')) === '1';
  if (hasFreqAdj) {
    // 设备自带工具优先：会同时处理 DDR/NPU
    const arg = policy === 'low' ? 'low' : (policy === 'performance' ? 'high' : 'ondemand');
    await sh(`freq_adj ${arg}`);
  } else {
    // 兜底：直接写 sysfs
    if (policy === 'low') {
      await sh('for c in 0 1 2 3; do echo userspace > /sys/devices/system/cpu/cpu$c/cpufreq/scaling_governor; echo 408000 > /sys/devices/system/cpu/cpu$c/cpufreq/scaling_setspeed; done');
    } else {
      await sh(`for c in 0 1 2 3; do echo ${policy} > /sys/devices/system/cpu/cpu$c/cpufreq/scaling_governor; done`);
    }
  }
  const now = await sh('cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor');
  const expect = policy === 'low' ? 'userspace' : policy;
  return now === expect;
}

// 固定到某个频率
export async function setCpuFreq(freqKhz: number): Promise<boolean> {
  await sh(
    `for c in 0 1 2 3; do ` +
    `echo userspace > /sys/devices/system/cpu/cpu$c/cpufreq/scaling_governor; ` +
    `echo ${freqKhz} > /sys/devices/system/cpu/cpu$c/cpufreq/scaling_setspeed; done`
  );
  const now = await shNum('cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq');
  return Math.abs(now - freqKhz) < 50000;
}

// ---------- 电池策略 ----------

export async function setChargeCurrent(ua: number): Promise<boolean> {
  await sh(`echo ${ua} > /sys/class/power_supply/ac/current_max 2>/dev/null`);
  await sh(`echo ${Math.round(ua / 1000)} > /sys/class/power_supply/usb/current_max 2>/dev/null`);
  const now = await shNum('cat /sys/class/power_supply/ac/current_max');
  return Math.abs(now - ua) < 100000;
}

// 休眠时间（秒，0=永不）
export async function setSuspendSec(sec: number): Promise<boolean> {
  const f = '/userdata/cfg/input-event-daemon.conf';
  await sh(`cp ${f} /userdisk/penscheduler/backup/input-event-daemon.conf.bak 2>/dev/null`);
  if (sec === 0) {
    await sh(`sed -i '/^[0-9]*s = system_sleep_wakeup$/d' ${f}`);
  } else {
    // 替换已有的 system_sleep_wakeup 行
    const out = await sh(`grep -c "^[0-9]*s = system_sleep_wakeup" ${f}`);
    if (parseInt(out, 10) > 0) {
      await sh(`sed -i "s/^[0-9]*s = system_sleep_wakeup/${sec}s = system_sleep_wakeup/" ${f}`);
    } else {
      await sh(`sed -i "/\\[Idle\\]/a\\\\${sec}s = system_sleep_wakeup" ${f}`);
    }
  }
  await sh('killall input-event-daemon 2>/dev/null; sleep 1; setsid input-event-daemon >/dev/null 2>&1 &');
  const chk = await sh(`grep "^[0-9]*s = system_sleep_wakeup" ${f}`);
  if (sec === 0) return chk === '';
  return chk.indexOf(String(sec)) === 0;
}

export async function readSuspendSec(): Promise<number> {
  const s = await sh('grep "^[0-9]*s = system_sleep_wakeup" /userdata/cfg/input-event-daemon.conf 2>/dev/null');
  if (!s) return -1;
  const m = s.match(/^(\d+)s/);
  return m ? parseInt(m[1], 10) : -1;
}

// ---------- 持久化 ----------

export interface SavedConfig {
  fps: number;
  cpuPolicy: CpuPolicy;
  persistent: boolean;
}

export async function saveConfig(cfg: SavedConfig): Promise<void> {
  const json = JSON.stringify(cfg);
  await sh(`mkdir -p /userdisk/penscheduler/backup`);
  await sh(`printf '%s' '${json}' > /userdisk/penscheduler/config.json`);
  await writeBootScript(cfg);
}

export async function loadConfig(): Promise<SavedConfig | null> {
  const s = await sh('cat /userdisk/penscheduler/config.json 2>/dev/null');
  if (!s) return null;
  try {
    return JSON.parse(s) as SavedConfig;
  } catch {
    return null;
  }
}

// 生成开机脚本 + 装钩子
async function writeBootScript(cfg: SavedConfig): Promise<void> {
  const policyArg = cfg.cpuPolicy === 'low' ? 'low'
    : (cfg.cpuPolicy === 'performance' ? 'high' : 'ondemand');
  const lines = [
    '#!/bin/sh',
    '# 笔上调度 PenScheduler 开机脚本（自动生成，勿手改）',
    'D=/userdisk/penscheduler',
    'T=/etc/miniapp/resources/cfg.json',
    '# 1) 挂载帧率配置',
    '[ -f $D/cfg.json ] && mount --bind $D/cfg.json $T 2>/dev/null',
    '# 2) CPU 策略',
    'command -v freq_adj >/dev/null 2>&1 && freq_adj ' + policyArg,
    '# 3) 等 miniapp 起好后热改帧率（只改不重启）',
    'i=0',
    'while [ $i -lt 60 ]; do',
    '  R=$(curl -s -m 2 --unix-socket /var/run/miniapp-dbg.socket -X POST \\',
    '      -H "Content-Type: application/json" \\',
    '      -d \'{"key":"max_fps","value":"' + cfg.fps + '"}\' \\',
    '      http://localhost/setRenderConfig 2>/dev/null)',
    '  case "$R" in *\'"ret": 0\'*) break;; esac',
    '  i=$((i+1)); sleep 1',
    'done',
  ];
  const script = lines.join('\n') + '\n';
  // 用 base64 传，避免引号地狱
  const b64 = btoa(unescape(encodeURIComponent(script)));
  await sh(`mkdir -p /userdisk/penscheduler`);
  await sh(`echo '${b64}' | base64 -d > /userdisk/penscheduler/boot.sh`);
  await sh('chmod 755 /userdisk/penscheduler/boot.sh');

  if (cfg.persistent) {
    // 装钩子（探测式，不硬编码）
    await sh([
      'H=/userdisk/skip_re/skip_login.sh',
      'if [ -f "$H" ]; then',
      '  grep -q penscheduler/boot.sh "$H" || {',
      '    chattr -i "$H" 2>/dev/null',
      '    printf "\\n# [笔上调度]\\n[ -x /userdisk/penscheduler/boot.sh ] && /userdisk/penscheduler/boot.sh &\\n" >> "$H"',
      '    chattr +i "$H" 2>/dev/null',
      '  }',
      'fi',
    ].join('; '));
  } else {
    await sh([
      'H=/userdisk/skip_re/skip_login.sh',
      'if [ -f "$H" ] && grep -q penscheduler/boot.sh "$H"; then',
      '  chattr -i "$H" 2>/dev/null',
      '  sed -i "/penscheduler\\/boot.sh/d" "$H"',
      '  sed -i "/# \\[笔上调度\\]/d" "$H"',
      '  chattr +i "$H" 2>/dev/null',
      'fi',
    ].join('; '));
  }
}
