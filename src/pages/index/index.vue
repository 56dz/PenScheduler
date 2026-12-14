<template>
<div class="page" :style="pageStyle">
  <div class="bar" :style="barStyle">
    <div class="row"><div class="brand"><div class="stroke short"></div><div class="stroke tall"></div><div class="stroke mid"></div></div><text class="name">笔上调度</text></div>
    <text v-if="sw > 420" class="hint">{{ isPortraitV ? '上下滑动浏览' : '左右滑动浏览' }}</text>
    <div class="row"><text class="readout">{{ sw > 375 ? '帧率档位  ' : '' }}{{ fps }} FPS</text><div class="divider"></div><div class="battery"><div class="fill" :style="chargeStyle"></div></div><text class="readout"> {{ battery.capacity }}%</text></div>
  </div>
  <scroller class="rail" :style="railStyle" :scroll-direction="isPortraitV ? 'vertical' : 'horizontal'" :scrollable="!modal" show-scrollbar="false">
    <div class="strip" :style="stripStyle">
      <div class="card" :style="cardStyle(0)">
        <div class="between"><text class="caption">工具</text><text class="small">旧日志 {{ logSizeText }}</text></div>
        <div class="between"><div class="btn half" :style="tapSize" @click="askConfirm('clean')"><text class="label">清理日志</text></div><div class="btn half" :style="tapSize" @click="chooseLayout"><text class="label">布局 · {{ layoutLabel }}</text></div></div>
        <div class="between"><div class="btn long" :style="tapSize" :class="busy === 'upload' ? 'press' : ''" @click="doUploadLog"><text class="label">上传运行日志</text></div><div class="btn third" :class="annLoading ? 'press' : ''" :style="tapSize" @click="announcement(false)"><text class="label">公告</text></div></div>
        <text class="note">{{ uploadText }}</text>
        <div class="between"><div class="btn half neutral" :style="tapSize" @click="askConfirm('reboot')"><text class="label">重启</text></div><div class="btn half rose" :style="tapSize" @click="askConfirm('poweroff')"><text class="label red">关机</text></div></div>
      </div>
      <div class="card hero" :style="cardStyle(1)">
        <div class="between"><text class="caption sky">屏幕帧率</text><text class="small sky">目标档位</text></div>
        <div class="between">
          <div class="row"><text class="digits">{{ fps }}</text><text class="unit">FPS</text></div>
          <div class="scale"><div v-for="n in 12" :key="n" class="tick" :class="n * 5 <= fps ? 'lit' : ''" :style="{height: (6+n*2)+'px'}"></div></div>
        </div>
        <div v-for="(group,g) in options" :key="g" class="between">
          <div v-for="v in group" :key="v" class="chip" :class="fps === v ? 'selected' : ''" :style="tapSize" @click="pickFps(v)"><text class="chipLabel" :class="fps === v ? 'ink' : ''">{{ v }}</text></div>
        </div>
        <div class="chip test" :style="tapSize" @click="doCheckFpsCapability"><text class="chipLabel">检测可用性{{ checkBadge ? '   ·   ' + checkBadge : '' }}</text></div>
      </div>
      <div class="card" :style="cardStyle(2)">
        <div class="between"><text class="caption">开机保持帧率</text><div class="row"><div class="led" :class="persistent ? 'green' : ''"></div><text class="small">{{ persistState }}</text></div></div>
        <div class="feature" :class="persistent ? 'mint' : ''" @click="togglePersist">
          <div class="between"><text class="featureTitle">{{ persistState === '未知' ? '状态未知' : (persistent ? '保持 ' + fps + ' FPS' : '跟随系统') }}</text><div class="track" :class="persistent ? 'green' : ''"><div class="knob" :class="persistent ? 'slide' : ''"></div></div></div>
          <text class="note">{{ persistState === '未知' ? '刷新后再试' : (persistent ? '下次启动时请求当前档位' : '仅在本次运行中调节') }}</text>
        </div>
        <div class="between"><div class="btn half" :style="tapSize" :class="flash === 'refresh' ? 'press' : ''" @click="refresh"><text class="label">刷新状态</text></div><div class="btn half rose" :style="tapSize" @click="askConfirm('reset')"><text class="label red">全部还原</text></div></div>
        <text class="small">{{ persistNote }}</text>
      </div>
      <div class="card" :style="cardStyle(3)">
        <div class="between"><text class="caption">状态监控</text><text class="small">{{ cores.length ? '每 2 秒刷新' : '等待读数' }}</text></div>
        <div class="between"><text class="kicker">CPU 频率</text><text class="small">GHz</text></div>
        <div class="cores"><div v-for="c in cores" :key="c.id" class="core"><text class="small">C{{ c.id }}</text><text class="num">{{ c.ghz }}</text></div><text v-if="!cores.length" class="small">暂未读取到频率</text></div>
        <div class="between"><text class="kicker">电池状态</text><text class="power">{{ battery.capacity }}%</text></div>
        <div class="meter"><div class="fill" :style="chargeStyle"></div></div>
        <div class="between"><div v-for="m in metrics" :key="m.k" class="stat"><text class="small">{{ m.t }}</text><text class="num">{{ battery[m.k] }}{{ m.u }}</text></div></div>
      </div>
      <div class="card about" :style="cardStyle(4)">
        <div class="aboutWrap">
            <div class="aboutRow">
                <div class="aboutIcon" :style="aboutStyle('aboutIcon')">
                    <image class="aboutIconImg" :style="aboutStyle('aboutIconImg')" :src="aboutIcon"></image>
                </div>
                <div class="aboutMain">
                    <text class="aboutName" :style="aboutStyle('aboutName')">笔上调度</text>
                    <text class="aboutVer">版本号：{{ appVersion }}</text>
                </div>
            </div>
            <div class="aboutMeta" :style="aboutStyle('aboutMeta')">
                <div class="metaItem" :style="aboutStyle('metaItem')">
                    <text class="metaLabel">作者</text>
                    <text class="metaValue" :style="aboutStyle('metaValue')">VFearlE</text>
                </div>
                <div class="metaItem" :style="aboutStyle('metaItem')">
                    <text class="metaLabel">发行日期</text>
                    <text class="metaValue" :style="aboutStyle('metaValue')">{{ release }}</text>
                </div>
            </div>
            <text class="aboutContact" :style="aboutStyle('aboutContact')">开源项目：VFearIE / PenScheduler</text>
        </div>
      </div>
    </div>
  </scroller>
  <div class="mask" v-if="modal" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
    <div class="sheet" :style="sheetStyle" :class="entered ? 'entered' : ''">
      <div class="between"><text class="title">{{ title }}</text><text v-if="modal === 'ann'" class="badge" :class="annIsNew ? 'green' : ''">{{ annIsNew ? '有更新' : '已阅读' }}</text></div>
      <scroller class="body" :style="bodyStyle" scroll-direction="vertical" show-scrollbar="true">
        <div v-if="modal === 'layout'">
          <div v-for="m in layouts" :key="m.id" class="choice" :class="layoutMode === m.id ? 'currentChoice' : ''" @click="setLayoutMode(m.id)"><text class="label">{{ m.name }}</text><text class="small">{{ m.tip }}</text></div>
        </div>
        <div v-if="modal === 'ann'"><text class="small">{{ annLoading ? '正在刷新…' : annTime }}</text><text class="desc">{{ annText || '暂无公告' }}</text><text v-if="annError" class="note red">{{ annError }}</text></div>
        <div v-if="modal === 'note'"><text class="note">发送机型、固件、渲染引擎、系统状态和帧率诊断。请勿填写个人信息。</text><div class="input" @click="openSupplementIME"><text class="label">{{ suppText || '点击补充说明（选填）' }}</text></div><text class="small">{{ suppText.length }} / 200  {{ imeHint }}</text></div>
        <div v-if="modal === 'result'"><text class="desc">{{ message }}</text><text class="detail">10 档负载  {{ t10 }}     60 档负载  {{ t60 }}</text><text class="detail">负载比  {{ ratio }}    判定阈值  2.0x</text></div>
        <text v-if="modal === 'confirm' || modal === 'info' || modal === 'wait'" class="desc">{{ message }}</text>
        <div v-if="modal === 'wait'" class="progress"><div class="progressBar" :style="{width: stage}"></div></div>
      </scroller>
      <div v-if="modal === 'confirm'" class="between"><div class="btn half" @click="dismiss"><text class="label">取消</text></div><div class="btn half danger" @click="runConfirmed"><text class="white">确认</text></div></div>
      <div v-if="modal === 'ann'" class="between"><div class="btn half" :class="annLoading ? 'press' : ''" @click="announcement(false)"><text class="label">刷新公告</text></div><div class="btn half primary" @click="closeAnnouncement"><text class="white">我已阅读</text></div></div>
      <div v-if="modal === 'note'" class="between"><div class="btn half" @click="finishNote(false)"><text class="label">取消</text></div><div class="btn half primary" @click="finishNote(true)"><text class="white">确定上传</text></div></div>
      <div v-if="modal === 'info' || modal === 'result'" class="btn primary" @click="dismiss"><text class="white">知道了</text></div>
    </div>
    <!-- 采样专用，必须位于遮罩可见层，不能随装饰动画关闭 -->
    <div v-if="driveOn" class="driveDot" :class="driveFlip ? 'driveA' : 'driveB'"></div>
  </div>
</div>
</template>

<script>
import aboutIconImg from '../../../images/about_icon.png'
import { collectInfo, hmacSha256, toHex, utf8, probeFps } from '../../lib/report.js'

const APP_VERSION = '1.0.7'
const UPLOAD_SECRET = ""
const RELEASE = '2026-12-13'
const LEVELS = [60,48,45,30,20,10]
const HINT = '上传前可补充说明或取消'
const UNAVAILABLE = '本机暂不支持调节帧率，我们正在研究适配方案。'
const HOST = ''
const RESOLVE = ''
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
async function setLevel(f) {
    if (!LEVELS.includes(f)) return false
    const payload = JSON.stringify({key:'max_fps', value:String(f)})
    const r = await sh('curl -s -m 3 --unix-socket ' + SOCKET + " -X POST -H 'Content-Type: application/json' -d " + quote(payload) + ' ' + TARGET)
    try { return JSON.parse(r).ret === 0 } catch (_) { return false }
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

// 留用兼容入口。现有入口完全匹配时只改本应用私有文件，不碰第三方脚本。
const HOOKS = ['/userdisk/skip_re/skip_login.sh','/userdata/skip_re/skip_login.sh']
const TAG = '# [笔上调度]'
function launchLine(dir) { return '[ -x '+dir+'/boot.sh ] && '+dir+'/boot.sh &' }
async function startup(dir) {
    if (!dir) return null
    const hook = await sh('for p in '+HOOKS.join(' ')+'; do if [ -f "$p" ]; then echo "$p"; exit; fi; done; for p in /userdisk /userdata; do if [ -d "$p" ]; then echo "$p/skip_re/skip_login.sh"; exit; fi; done')
    if (!HOOKS.includes(hook)) return null
    const line = launchLine(dir)
    const result = await sh('h='+hook+'; if [ -L "$h" ]; then exit 1; elif [ ! -e "$h" ]; then echo absent; elif [ -r "$h" ]; then prev=; n=0; tag=0; while IFS= read -r l || [ -n "$l" ]; do if [ "$l" = '+quote(TAG)+' ]; then tag=$((tag+1)); fi; if [ "$prev" = '+quote(TAG)+' ] && [ "$l" = '+quote(line)+' ]; then n=$((n+1)); fi; prev=$l; done < "$h"; echo "$tag/$n"; fi; if [ -x '+dir+'/boot.sh ]; then echo on; else echo off; fi')
    const [match, flag] = result.split('\n')
    if (!['absent','0/0','1/1'].includes(match) || !['on','off'].includes(flag)) return null
    return {hook, match, active:match==='1/1' && flag==='on'}
}
// 仅请求已知档位。开机流程有时间上限，不挂载或改写系统配置。
function startupText(dir) {
    return ['#!/bin/sh', 'F=$(cat '+dir+'/target_fps) || exit 1', 'case "$F" in 60|48|45|30|20|10) ;; *) exit 1;; esac',
        'for delay in 1 1 2 3 5 8 10; do', '  sleep "$delay"', '  [ -S '+SOCKET+' ] || continue',
        '  result=$(curl -s -m 2 --unix-socket '+SOCKET+' -X POST -H "Content-Type: application/json" -d "{\\"key\\":\\"max_fps\\",\\"value\\":\\"$F\\"}" '+TARGET+')',
        '  compact=$(printf %s "$result" | tr -d "[:space:]")',
        '  case "$compact" in \'{"ret":0}\'|\'{"ret":0,\'*) exit 0;; esac','done','exit 1',''].join('\n')
}
async function setStartup(dir,on,fps) {
    const state=await startup(dir)
    if (!state || !LEVELS.includes(fps)) return false
    const path=dir+'/boot.sh', tmp=path+'.new.'+Date.now()
    if (!on) {
        if (!state.active) return true
        // 保留原入口的 -x 条件，停用时仅移走本应用的可执行文件。
        if (await sh('mv -f '+path+' '+path+'.disabled && echo OFF')!=='OFF') return false
    } else {
        if (!await setLevel(fps) || !await save(dir,'target_fps',String(fps))) return false
        const script=startupText(dir)
        if (await sh('(umask 077; set -C; printf %s '+quote(script)+' > '+tmp+') && sh -n '+tmp+' && chmod 700 '+tmp+' && echo PREPARED')!=='PREPARED') return false
        if (state.match!=='1/1') {
            const h=state.hook
            const block=quote('\n'+TAG+'\n'+launchLine(dir)+'\n')
            const init=state.match==='absent' ? 'mkdir -p '+h.slice(0,h.lastIndexOf('/'))+' && (set -C; printf "#!/bin/sh\\n" > '+h+') && chmod 755 '+h : 'test -f '+h
            // 只追加，不解除文件保护，不替换原 inode。
            const added=await sh(init+' && [ ! -L '+h+' ] && sh -n '+h+' && printf %s '+block+' >> '+h+' && echo ADDED')
            if (added!=='ADDED') { await sh('rm -f '+tmp); return false }
        }
        if (await sh('mv -f '+tmp+' '+path+' && echo ON')!=='ON') return false
    }
    const checked=await startup(dir)
    return !!checked && checked.active===on
}

const px = n => Math.round(n)+'px'
export default {
    data() {
        return {
            dir:'', ready:false, visible:true, dead:false, session:0, polling:false,
            appVersion:APP_VERSION, release:RELEASE, aboutIcon:aboutIconImg,
            layoutMode:'auto', layoutLabel:'自动', layouts:MODES, isPortraitV:false,
            sw:936, sh:280, autoPortrait:false, shown:0, entered:false,
            options:[LEVELS.slice(0,3),LEVELS.slice(3)], fps:30, fallback:30,
            persistent:false, persistState:'读取中', persistNote:'点击开关更改启动设置',
            cores:[], battery:readings('').b, metrics:[{k:'temp',t:'温度',u:'℃'},{k:'voltage',t:'电压',u:'V'},{k:'current',t:'电流',u:'mA'}],
            logSizeText:'–', busy:'', flash:'', modal:'', title:'', message:'', action:'',
            checkBadge:'', t10:'–', t60:'–', ratio:'–', driveOn:false,driveFlip:false,stage:'8%',
            annTime:'',annText:'',annLoading:false,annIsNew:false,annError:'',autoChecked:false,
            uploadText:HINT, suppText:'',imeHint:'',restoreError:false
        }
    },
    computed:{
        pageStyle(){return {width:px(this.sw),height:px(this.sh)}},
        barStyle(){return {width:px(this.sw-20),marginLeft:'10px',height:'37px'}},
        railStyle(){
            const w=this.isPortraitV ? Math.min(500,this.sw-16) : this.sw-16
            const h=this.isPortraitV ? this.sh-45 : Math.min(310, this.sh-45)
            return {width:px(w),height:px(h),left:px((this.sw-w)/2),top:px(37+(this.sh-45-h)/2)}
        },
        stripStyle(){return {flexDirection:this.isPortraitV?'column':'row'}},
        tapSize(){return {height:px(this.isPortraitV || this.sh>=280 ? 40 : 33)}},
        chargeStyle(){return {width:(Number(this.battery.capacity)||0)+'%'}},
        sheetStyle(){return {width:px(Math.min(this.modal==='ann'?680:340,this.sw-18))}},
        bodyStyle(){
            const space=this.sh- (this.modal==='layout'||this.modal==='wait'?85:125)
            const wanted=({layout:147,ann:250,note:130,result:95,confirm:62,wait:60,info:80})[this.modal]||80
            return {height:px(Math.min(wanted, Math.max(56,space)))}
        }
    },
    methods:{
        noop(){},
        aboutStyle(name){
            const w = Math.min(this.sw-16,this.isPortraitV?500:640)
            const scale = Math.min(1, (w-28)/300, (this.isPortraitV?210:this.sh-45)/210)
            if(scale>=1) return {}
            const n=v=>px(v*scale)
            const box={width:n(88),height:n(88)}
            if(name==='aboutIcon')return {...box,marginRight:n(22)}
            if(name==='aboutIconImg')return {...box,borderRadius:n(20)}
            if(name==='aboutName')return {fontSize:n(39)}
            if(name==='metaValue')return {fontSize:n(20)}
            if(name==='metaItem')return {marginLeft:n(20),marginRight:n(20)}
            return {marginTop:n(14)}
        },
        cardStyle(i){
            const portrait=this.isPortraitV, base=Math.max(220,Math.min(320,Math.round(this.sw*0.26)))
            const w=portrait? Math.min(500,this.sw-16) : (i===4? Math.min(this.sw-16,base*2):base)
            const h=portrait? (i===4?210:260) : Math.min(310,Math.max(195,this.sh-45))
            return {width:px(w),height:px(h),marginRight:portrait?'0px':'8px',marginBottom:portrait?'8px':'0px',opacity:this.shown>i?1:0.88,transform:this.shown>i?'translateY(0px)':'translateY(5px)'}
        },
        later(name,fn,ms){
            if (!this._jobs || this.dead) return
            clearTimeout(this._jobs[name])
            this._jobs[name]=setTimeout(()=>{if (!this.dead) fn()},ms)
        },
        show(type,title,message){
            if(this.dead) return
            this.title=title;this.message=message||'';this.modal=type;this.entered=false
            this.later('sheet',()=>{this.entered=true},30)
        },
        dismiss(){this.action='';this.modal='';this.entered=false},
        info(title,body){this.show('info',title,body)},
        available(){return this.ready && this.visible && !this.dead && !this.busy && !this.modal},
        async run(name,fn){
            if(!this.available()) return
            this.busy=name;this.flash=name
            this.later('flash',()=>{this.flash=''},350)
            try { await fn() } catch(_){this.info('操作未完成','请检查设备状态后重试。')}
            finally {this.busy=''}
        },
        chooseLayout(){if(this.available()) this.show('layout','选择显示模式')},
        applyLayout(mode){
            const m=MODES.find(x=>x.id===mode)||MODES[0]
            this.layoutMode=m.id; this.layoutLabel=m.id==='auto'?'自动':m.name.slice(0,2)
            this.isPortraitV=m.id==='auto'?this.autoPortrait:m.id==='portrait'
        },
        async setLayoutMode(mode){
            if(this.modal!=='layout'||this.busy||!MODES.some(x=>x.id===mode)) return
            this.busy='layout'; this.applyLayout(mode);this.dismiss()
            try {if(!await save(this.dir,'layout_mode',mode)) this.info('布局仅本次有效','无法写入应用数据目录。')} finally {this.busy=''}
        },
        async monitor(){
            if(this.polling||!this.visible||this.dead) return
            this.polling=true
            try {
                const {cores,b}=readings(await sh(MONITOR))
                if(!this.dead && this.visible){this.cores=cores; this.battery=b}
            } finally {this.polling=false}
        },
        async readSettings(){
            const record=Number(await load(this.dir,'target_fps'))
            this.fps=LEVELS.includes(record)?record:this.fallback
            const kb=await logKB();this.logSizeText=kb===null?'–':sizeText(kb)
            await this.readStartup()
        },
        async readStartup(){
            const s=await startup(this.dir)
            this.persistent=!!s && s.active
            this.persistState=!s?'未知':s.active?'已开启':'已关闭'
            this.persistNote=!s?'无法核实开机入口':'点击开关更改启动设置'
        },
        refresh(){return this.run('refresh',async()=>{await this.readSettings(); await this.monitor()})},
        togglePersist(){return this.run('hold',async()=>{
            const next=!this.persistent
            const ok=await setStartup(this.dir,next,this.fps)
            await this.readStartup()
            if(!ok || this.persistent!==next) this.info('设置未完成','请检查帧率接口和启动文件状态。未解除系统文件保护。')
        })},

        async apply(f){
            if (!await setLevel(f)) {this.info('档位未更改',UNAVAILABLE);return false}
            this.fps=f
            if(!await save(this.dir,'target_fps',String(f))){this.info('档位未保存','接口已接受本次请求，重新打开后可能显示先前的档位。');return false}
            return true
        },
        pickFps(f){if(LEVELS.includes(f)) return this.run('fps',()=>this.apply(f))},
        stopDrive(){clearInterval(this._drive);this._drive=null;this.driveOn=false;this.driveFlip=false},
        async measure(retry,deadline=0){
            const epoch=this.session, original=this.fps
            let expired=false,limit
            const live=()=>!expired && this.visible && !this.dead && epoch===this.session
            let changed=false, sample={ok:false}
            this.restoreError=false
            let pending=null, restoring=null
            const restore=()=>{
                if(!changed) return Promise.resolve(true)
                if(!restoring) restoring=Promise.resolve(pending).then(()=>setLevel(original))
                return restoring
            }
            this._restore=restore
            const change=async f=>{
                if(!live()) return false
                changed=true; this.stage=f===10?'28%':'64%'
                pending=setLevel(f)
                const ok=await pending
                return live() && ok
            }
            const drive=start=>{
                this.stopDrive()
                if(start && live()){
                    this.driveOn=true
                    this._drive=setInterval(()=>{this.driveFlip=!this.driveFlip},16)
                }
                return ()=>this.stopDrive()
            }
            try {
                if(deadline){
                    const result=probeFps(cmd=>live()?sh(cmd):'',change,drive)
                    const cutoff=new Promise(resolve=>{limit=setTimeout(()=>{
                        expired=true;this.stopDrive();resolve({ok:false,err:'deadline'})
                    },Math.max(1,deadline-Date.now()-3200))})
                    sample=await Promise.race([result,cutoff])
                    clearTimeout(limit)
                }else sample=await probeFps(sh,change,drive)
                if(retry && live() && sample.ok && (sample.ratio<1.2 || sample.ratio>10)){
                    this.message='首轮波动较大，正在复测…'
                    sample=await probeFps(sh,change,drive)
                }
            } finally {
                this.stopDrive();this.stage='90%'
                clearTimeout(limit)
                const recovered=restore()
                if(deadline && changed){
                    const timeout=new Promise(resolve=>{limit=setTimeout(()=>resolve(false),Math.max(1,deadline-Date.now()-150))})
                    this.restoreError=!await Promise.race([recovered,timeout]);clearTimeout(limit)
                }else this.restoreError=!await recovered
                this._restore=null
            }
            if(expired)return {ok:false,err:'deadline',attempted:changed}
            return live()?sample:{ok:false,err:'interrupted'}
        },
        doCheckFpsCapability(){return this.run('probe',async()=>{
            this.stage='5%';this.show('wait','正在检测帧率调节','约需 5 秒。请保持屏幕静止，异常时会复测一次。')
            const r=await this.measure(true)
            this.t10=r.ticks10||'–';this.t60=r.ticks60||'–';this.ratio=r.ok?r.ratio+'x':'–'
            this.checkBadge=r.ok?this.ratio:''
            const title=this.restoreError?'档位恢复未确认':!r.ok?'检测未完成':r.effective?'检测到调节效果':'未检测到明显变化'
            const msg=this.restoreError?'请重新选择原档位。':!r.ok?'未取得完整的两档样本，请在前台重试。':r.effective?'高档负载明显增加。负载比仅反映调节响应。':'本次负载差异不足，建议空闲时再测。'
            console.warn('[PS] probe '+this.t10+'/'+this.t60+' restore='+!this.restoreError)
            this.show('result',title,msg)
        })},
        askConfirm(action){
            if(!this.available()||!Object.prototype.hasOwnProperty.call(CONFIRM,action)) return
            this.action=action;this.show('confirm',CONFIRM[action][0],CONFIRM[action][1])
        },
        runConfirmed(){
            if(this.modal!=='confirm'||this.busy) return
            const action=this.action;this.dismiss()
            return this.run(action,async()=>{
                if(action==='reset'){
                    const ok=await setStartup(this.dir,false,this.fps)
                    await this.readStartup()
                    if(!ok){this.info('还原未完成','无法确认开机保持已关闭。');return}
                    if(await this.apply(30)) this.info('设置已还原','开机保持已关闭，已请求 30 FPS。')
                } else if(action==='clean'){
                    const before=await logKB()
                    const ok=before!==null && await sh(LOG_FILES+'rm -f "$f" || exit 1; done; echo DONE')==='DONE'
                    const after=await logKB()
                    this.logSizeText=after===null?'–':sizeText(after)
                    if(ok && after!==null) this.info('日志已清理','本次释放约 '+sizeText(Math.max(0,before-after)))
                    else this.info('清理未完成','请检查日志目录和文件状态。')
                } else if(action==='reboot') await sh('sync; (sleep 1; reboot) >/dev/null 2>&1 &')
                else if(action==='poweroff') await sh('sync; (sleep 1; if command -v safe_powerdown >/dev/null; then safe_powerdown nodelay; else poweroff; fi) >/dev/null 2>&1 &')
            })
        },

        hint(text,ms){this.uploadText=text;this.later('hint',()=>{this.uploadText=HINT},ms||6000)},
        async announcement(silent){
            return // private service removed in public source archive
            if(!this.ready||this.annLoading||this.busy||!this.visible||this.dead||(this.modal && this.modal!=='ann')) return
            const epoch=this.session
            this.annLoading=true;this.annError=''
            if(!silent) this.hint('正在刷新公告…',10000)
            try {
                let raw=''
                for(const ip of ['',RESOLVE]){
                    raw=await sh('curl -fs -m 4 '+ip+' '+HOST+'/api/announcement 2>/dev/null')
                    if(raw && raw!=='000') break
                }
                const j=JSON.parse(raw), stamp=String(j.updated_at||'').slice(0,80)
                if(typeof j.text!=='string') throw Error()
                const seen=await load(this.dir,'ann_seen')
                if(this.dead||this.session!==epoch||this.busy||(this.modal && this.modal!=='ann'))return
                this.annText=j.text;this.annTime=stamp
                this.annIsNew=!!(stamp && this.annText && stamp!==seen)
                if(!silent || this.annIsNew) this.show('ann','公告')
                if(!silent) this.hint(HINT)
            } catch(_){if(!silent){this.annError='公告刷新失败，请检查网络';this.hint(this.annError)}}
            finally {this.annLoading=false}
        },
        async closeAnnouncement(){
            if(this.modal!=='ann'||this.annLoading||this.busy)return
            this.busy='seen'
            try {
                if(this.annIsNew && !await save(this.dir,'ann_seen',this.annTime)) this.hint('未保存已读状态')
                else this.annIsNew=false
                this.dismiss()
            } finally {this.busy=''}
        },
        initEditor(){
            try {
                const GM=require('global').Global
                const gm=this._gm=new GM()
                this._imeHandler=(uuid,data)=>{
                    if(this.dead||this._uuid!==uuid)return
                    this._uuid=null
                    try {
                        const r=JSON.parse(data)
                        if(r.editConfirmed && this.modal==='note') this.suppText=String(r.text||'').slice(0,200)
                    }catch(_){}
                    this.later('ime',()=>{try{gm.closeTextEdit(uuid)}catch(_){}},50)
                }
                gm.textEditFinished.on(this._imeHandler)
            }catch(_){this._gm=null}
        },
        openSupplementIME(){
            if(this.modal!=='note'||this._uuid)return
            try {this._uuid=this._gm.startTextEdit(JSON.stringify({text:this.suppText,placeholder:'填写机型或使用体验',autofocus:true,maxlength:200,showCursor:true,cursorColor:'#315da8',cursorSize:3,confirmButtonDisabledOnTextEmpty:false,inputType:'ZhCNPreferred',multiLinesEditVisible:true,capsLockSwitchOn:false,enterButtonText:'确定'}))}
            catch(_){this.imeHint='输入法不可用'}
        },
        finishNote(send){
            const resolve=this._resolve
            this._resolve=null
            if(resolve){this.dismiss();resolve(send)}
        },
        async send(body,dir){
            const ts=String(Math.floor(Date.now()/1000))
            const sig=toHex(hmacSha256(utf8(UPLOAD_SECRET),utf8(body+ts)))
            const args=' -w "\\n%{http_code}" -X POST '+HOST+'/api/upload -H "Content-Type: application/json" -H "X-Signature: '+sig+'" -H "X-Timestamp: '+ts+'" --data-binary @'+dir+'/upload.json 2>/dev/null'
            let timedOut=false
            this.later('upload',()=>{timedOut=true;this.info('上传超时','尚未确认服务器是否收到日志。')},30000)
            try {
                let res=await sh('curl -s -m 12'+args+'; rc=$?; if [ "$rc" = 6 ] || [ "$rc" = 7 ]; then echo; echo DNS; fi')
                if(!timedOut && !this.dead && res.endsWith('000\nDNS')) res=await sh('curl -s -m 16 '+RESOLVE+args)
                if(timedOut||this.dead) return
                const lines=res.split('\n'), code=lines.pop()
                let j={};try{j=JSON.parse(lines.join('\n'))}catch(_){}
                if(code==='200'&&j.ok===true) {
                    const msg='上传成功 · 编号 '+String(j.id||'').slice(0,32)
                    this.dismiss();this.hint(msg,30000)
                }else this.info('上传未完成',code==='429'?'上传频繁，请稍后再试。':'请检查网络连接或稍后重试。')
            }finally {clearTimeout(this._jobs.upload)}
        },
        doUploadLog(){return this.run('upload',async()=>{
            if (!UPLOAD_SECRET) return // public build is offline by default
            const dir=this.dir,epoch=this.session,started=Date.now()
            const deadline=started+20000
            if(!dir){this.info('无法上传','应用数据目录不可用');return}
            this.stage='8%';this.show('wait','准备诊断信息','采集适配数据并测试两档负载，请保持屏幕静止。')
            const info=await collectInfo(sh,()=>!this.dead && this.session===epoch,deadline)
            if(this.session!==epoch){this.dismiss();return}
            info.app.version=APP_VERSION;info.client_time=new Date().toISOString()
            this.message='正在自动测试 10 档和 60 档，请保持屏幕静止。'
            const before=this.fps
            const probe=await this.measure(false,deadline)
            if(info.diagnostics)info.diagnostics.total_ms=Date.now()-started
            info.fps.probe=probe
            info.fps.before_probe=before
            info.fps.restore_accepted=probe.accepted10===undefined && !probe.attempted?null:!this.restoreError
            if(info.engine){
                info.engine.setrender_ok=probe.accepted10===undefined?null:probe.accepted10===true && probe.accepted60===true
                info.engine.setrender_resp=probe.accepted10===undefined?'not tested':probe.accepted10===false?'10 rejected':probe.accepted60===false?'60 rejected':probe.accepted60?'10 and 60 accepted':'10 accepted only'
            }
            if(this.session!==epoch){this.dismiss();return}
            this.suppText='';this.imeHint=''
            this.show('note',this.restoreError?'原档恢复未确认，请重新选档':probe.ok?'补充说明':'检测未完成，可提交诊断')
            const send=await new Promise(resolve=>{this._resolve=resolve})
            if(!send || this.dead || !this.visible){this.suppText='';return}
            if(this.suppText.trim())info.user_note=this.suppText.trim().slice(0,200)
            this.suppText=''
            const body=JSON.stringify(info)
            if(!await save(dir,'upload.json',body)){this.info('上传未完成','无法保存本次诊断数据。');return}
            try {
                this.stage='95%';this.show('wait','正在上传','正在等待服务器确认…')
                await this.send(body,dir)
            }finally {await sh('rm -f '+dir+'/upload.json')}
        })},

        resume(){
            if(!this.ready||this.dead||!this.visible)return
            this.later('poll',async()=>{
                if(!this.busy && this.visible)await this.monitor()
                this.resume()
            },2000)
            if(!this.autoChecked) this.later('auto',()=>{
                if(this.available()){this.autoChecked=true;this.announcement(true)}
            },1000)
        },
        onShow(){if(!this.dead){this.visible=true;this.resume()}},
        onHide(){
            this.visible=false;this.session++;this.stopDrive()
            if(this._jobs){clearTimeout(this._jobs.poll);clearTimeout(this._jobs.auto)}
            if(this.modal==='confirm') this.dismiss()
            if(this._restore) this._restore()
        },
        onUnload(){
            if(this.dead)return
            this.dead=true;this.onHide();this.finishNote(false)
            if(this._jobs) Object.keys(this._jobs).forEach(k=>clearTimeout(this._jobs[k]))
            try {if(this._uuid)this._gm.closeTextEdit(this._uuid)}catch(_){}
            try {if(this._gm)this._gm.textEditFinished.off(this._imeHandler)}catch(_){}
            this._gm=null
        }
    },
    async mounted(){
        this._jobs={};this.dir=dataPath();this.initEditor()
        const screen=readScreen(await sh('cat /etc/miniapp/resources/cfg.json 2>/dev/null || cat /userdata/miniapp/resources/cfg.json 2>/dev/null'))
        this.sw=screen.w;this.sh=screen.h;this.fallback=screen.fps
        const phys=(await sh('head -1 /sys/class/drm/card0-DSI-1/modes 2>/dev/null || for m in /sys/class/drm/card*-*/modes; do [ -s "$m" ] && head -1 "$m" && break; done')).match(/(\d+)x(\d+)/)
        const rotated=[90,270].includes(screen.direction)
        this.autoPortrait=phys ? +phys[rotated?1:2] > +phys[rotated?2:1]*1.2 : this.sh>this.sw*1.2
        const mode=await load(this.dir,'layout_mode')
        this.applyLayout(mode)
        for(let i=0;i<5;i++) this.later('card'+i,()=>{this.shown=i+1},30+i*52)
        await this.monitor();await this.readSettings()
        if(this.dead)return
        this.ready=true
        if(!this.dir)this.info('存储暂不可用','仅支持临时调节，请检查应用数据目录。')
        else if(!MODES.some(m=>m.id===mode))this.chooseLayout()
        this.resume()
        console.warn('[PS107] READY '+this.sw+'x'+this.sh+' cores='+this.cores.length+' fps='+this.fps+' persist='+this.persistState+' battery='+this.battery.capacity+' layout='+this.layoutMode)
    },
    beforeDestroy(){this.onUnload()},
    unmounted(){this.onUnload()}
}

</script>
<style lang="less" scoped>
@import "./index.less";
</style>
