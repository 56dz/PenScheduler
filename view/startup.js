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
