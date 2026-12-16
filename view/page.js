const px = n => Math.round(n)+'px'
export default {
    data() {
        return {
            dir:'', ready:false, visible:true, dead:false, session:0, polling:false,
            appVersion:APP_VERSION, release:RELEASE, aboutIcon:aboutIconImg,
            layoutMode:'auto', layoutLabel:'自动', layouts:MODES, isPortraitV:false,
            sw:936, sh:280, autoPortrait:false, shown:0, entered:false,
            options:[LEVELS.slice(0,3),LEVELS.slice(3)], fps:30, fallback:30,
            pendingFps:0, selectedFps:0, pickRevision:0, appliedFps:0, savedFps:0, retired:'', hasHook:false,
            persistent:false, persistState:'读取中', persistNote:'点击开关更改启动设置',
            cores:[], battery:readings('').b, metrics:[{k:'temp',t:'温度',u:'℃'},{k:'voltage',t:'电压',u:'V'},{k:'current',t:'电流',u:'mA'}],
            logSizeText:'–', busy:'', flash:'', modal:'', title:'', message:'', action:'',
            checkState:'unknown', checkBadge:'', t10:'–', t60:'–', ratio:'–', driveOn:false,driveFlip:false,stage:'8%',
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
            if(this.modal==='result')return {height:px(Math.min(96,Math.max(55,this.sh-158)))}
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
        uploadFromResult(){
            if(this.modal!=='result'||this.checkState!=='no'||this.busy||!this.ready||this.dead||!this.visible||this.pendingFps)return
            this.dismiss()
            return this.doUploadLog()
        },
        info(title,body){this.show('info',title,body)},
        available(){return this.ready && this.visible && !this.dead && !this.busy && !this.pendingFps && !this.modal},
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
            this.savedFps=LEVELS.includes(record)?record:0
            const kb=await logKB();this.logSizeText=kb===null?'–':sizeText(kb)
            await this.readStartup()
            const native=probeNativeFps()
            if(native && native.fps) this.appliedFps=native.fps
            this.fps=(!this.persistent && native && native.fps) ? native.fps : (this.savedFps||this.fallback)
        },
        async readStartup(){
            const s=await startup(this.dir)
            this.persistent=!!s && s.active
            this.hasHook=!!s && s.match==='1/1'
            this.persistState=!s?'未知':s.active?(this.hasHook?'已开启':'本次开启'):'已关闭'
            this.persistNote=!s?'无法核实开机入口':this.persistent?(this.hasHook?'桌面更换时自动补发':'整机重启后先打开本应用'):'点击开关更改启动设置'
        },
        refresh(){return this.run('refresh',async()=>{await this.readSettings(); if(!this.dead&&this.visible)await this.recoverHold();await this.monitor()})},
        togglePersist(){return this.run('hold',async()=>{
            const next=!this.persistent
            if(next && this.retired){this.info('已停止适配',this.retired+' 不支持无感调帧。');return}
            const ok=await setStartup(this.dir,next,this.fps)
            if(this.dead||!this.visible)return
            if(ok && next){this.savedFps=this.fps;this.appliedFps=this.fps}
            await this.readStartup()
            if(!ok || this.persistent!==next) this.info('设置未完成','请检查帧率接口和应用私有目录状态。')
        })},
