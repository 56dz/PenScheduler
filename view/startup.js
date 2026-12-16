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
    const owned=flag==='on' && (match==='1/1'||(await sh('head -n 2 '+dir+'/boot.sh 2>/dev/null')).includes('HOLD108'))
    return {hook,match,active:!!owned}
}
function retiredBoard(board){
    const b=String(board||'').trim().split(/\s+/)[0]
    if(/^(?:Cherry-3566|RK3566_Cherry)_V0$/i.test(b))return 'X3S'
    return b==='Almond_V0'?'P5':''
}
const HOLD_SOURCE=/*HOLD_SOURCE*/null
function startupText(dir){return HOLD_SOURCE.replace('__DIR__',dir)}
async function installHold(dir,upgrade){
    const path=dir+'/boot.sh',tmp=path+'.new.'+Date.now()
    const script=startupText(dir)
    const guard='[ ! -L '+path+' ] && [ ! -d '+path+' ] && '
    const keep=upgrade?'( [ -e '+path+'.pre108 ] || cp -p '+path+' '+path+'.pre108 ) && ':''
    const result=await sh(guard+keep+'(umask 077; set -C; printf %s '+quote(script)+' > '+tmp+') && sh -n '+tmp+' && chmod 700 '+tmp+' && mv -f '+tmp+' '+path+' && echo READY')
    return result==='READY'
}
async function startHold(dir,applied){
    const script=dir+'/boot.sh'
    const flag=applied?' applied':''
    return await sh('cd '+dir+' || exit 1; command -v flock >/dev/null && command -v setsid >/dev/null && [ -x boot.sh ] || exit 1; (setsid /bin/sh '+script+flag+' </dev/null >/dev/null 2>&1 &); echo STARTED')==='STARTED'
}
async function inspectHold(dir){
    const script=await load(dir,'boot.sh')
    if(script===startupText(dir).trim()){
        const r=await sh('cd '+dir+' || exit 1; if [ -f hold.lock ] && command -v flock >/dev/null; then (exec 8<hold.lock; if ! flock -n 8; then p=$(pidof miniapp); case "$p" in ""|*[!0-9]*) echo WAIT;; *) if [ -r /proc/$p/stat ]; then read -r line < /proc/$p/stat; set -- $line; read -r stamp ok < hold.status; if [ "$stamp" = "$p-${22}" ] && [ "$ok" = 1 ]; then echo LIVE; else echo WAIT; fi; fi;; esac; fi); fi')
        return r==='LIVE'||r==='WAIT'?r:'RESTART'
    }
    if(script.startsWith('#!/bin/sh\nF=$(cat '+dir+'/target_fps) || exit 1') && script.includes('http://localhost/setRenderConfig') && script.endsWith('exit 1'))return 'LEGACY'
    return 'UNKNOWN'
}
const CFG_PATH='/etc/miniapp/resources/cfg.json'
async function syncCfgMount(dir,fps){
    if(!dir||!LEVELS.includes(fps))return false
    const cmd='D='+quote(dir)+'; SRC='+CFG_PATH+'; ORIG="$D/cfg.orig.json"; CFG="$D/cfg.json"; '+
        'if ! grep -q " $SRC " /proc/mounts 2>/dev/null; then [ -r "$SRC" ] || exit 1; cp -f "$SRC" "$ORIG" || exit 1; fi; '+
        '[ -r "$ORIG" ] || exit 1; '+
        'awk -v fps='+Number(fps)+' \'BEGIN{ins=0} /"fps_max"[[:space:]]*:/{next} {print; if(!ins && /"screen"[[:space:]]*:[[:space:]]*\\{/){print "        \\"fps_max\\": " fps ","; ins=1}} END{if(!ins) exit 1}\' "$ORIG" > "$CFG.new" || { rm -f "$CFG.new"; exit 1; }; '+
        'if grep -q " $SRC " /proc/mounts 2>/dev/null; then cat "$CFG.new" > "$CFG" && rm -f "$CFG.new" && echo OK; '+
        'else mv -f "$CFG.new" "$CFG" && mount --bind "$CFG" "$SRC" && echo OK; fi'
    return await sh(cmd)==='OK'
}
async function clearCfgMount(){
    await sh('if grep -q " '+CFG_PATH+' " /proc/mounts 2>/dev/null; then umount '+CFG_PATH+' 2>/dev/null; fi; echo DONE')
}
async function setStartup(dir,on,fps){
    const state=await startup(dir)
    if(!state||!LEVELS.includes(fps))return false
    const path=dir+'/boot.sh'
    if(!on){
        await clearCfgMount()
        if(!state.active)return true
        return await sh('[ ! -L '+path+' ] && mv -f '+path+' '+path+'.disabled && echo OFF')==='OFF'
    }
    if(await sh('command -v flock >/dev/null && command -v setsid >/dev/null && echo TOOLS')!=='TOOLS')return false
    if(!await setLevel(fps)||!await save(dir,'target_fps',String(fps)))return false
    if(renderRoute==='fpsctl' && !await syncCfgMount(dir,fps))return false
    if(!await installHold(dir,state.active))return false
    if(await startHold(dir,true))return true
    await clearCfgMount()
    await sh('mv -f '+path+' '+path+'.disabled')
    return false
}
