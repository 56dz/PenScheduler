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
