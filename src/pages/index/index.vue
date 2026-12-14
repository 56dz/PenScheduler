<template>
    <div class="page" :style="pageStyle" @touchstart="markTouch" @touchmove="markTouch" @touchend="markTouch">
        <div class="header" :style="headerStyle">
            <text class="appTitle">笔上调度</text>
            <text class="scrollHint">{{ isPortraitV ? '《 页面可以上下滚动 》' : '《 页面可以左右滚动 》' }}</text>
            <div class="statusRow">
                <div class="statusPill"><text class="statusText">帧率档位：{{ fps }} FPS</text></div>
                <div class="statusPill"><text class="statusText">{{ battery.capacity }}%</text></div>
            </div>
        </div>

        <scroller class="railWrap" :style="railStyle" :scroll-direction="scrollDir" show-scrollbar="false">
            <div class="rail" :style="railDirStyle">

                <div class="card" :style="cardStyle(1)">
                    <text class="cardTitle">工具</text>
                    <scroller class="toolScroll" scroll-direction="vertical" show-scrollbar="false">
                    <div class="toolList">
                        <div class="toolRow" @click="doCleanLog">
                            <div class="toolLeft">
                                <text class="toolName">清理日志</text>
                                <text class="toolDesc">{{ logSizeText }}</text>
                            </div>
                            <text class="toolAction">清理</text>
                        </div>
                    </div>
                    <text class="cardHint">仅删除轮转旧日志，不影响使用</text>
                    <div class="bigBtnRow">
                        <div class="bigBtn" :class="flash.reboot ? 'bigBtnOn' : ''" @click="tapBtn('reboot', askConfirm, 'reboot')">
                            <text class="bigBtnText" :class="flash.reboot ? 'bigBtnTextOn' : ''">重启</text>
                        </div>
                        <div class="bigBtn" :class="flash.poweroff ? 'bigBtnOn' : ''" @click="tapBtn('poweroff', askConfirm, 'poweroff')">
                            <text class="bigBtnText" :class="flash.poweroff ? 'bigBtnTextOn' : ''">关机</text>
                        </div>
                    </div>
                    <div class="bigBtnRow">
                        <div class="bigBtn" :class="uploading ? 'bigBtnOn' : ''" @click="doUploadLog">
                            <text class="bigBtnText" :class="uploading ? 'bigBtnTextOn' : ''">{{ uploading ? '上传中…' : '上传运行日志' }}</text>
                        </div>
                        <div class="bigBtn" :class="flash.announce ? 'bigBtnOn' : ''" @click="tapBtn('announce', doShowAnnouncement, null)">
                            <text class="bigBtnText" :class="flash.announce ? 'bigBtnTextOn' : ''">公告</text>
                        </div>
                    </div>
                    <text class="bigBtnHint">{{ uploadText }}</text>
                    <div class="bigBtnRow">
                        <div class="bigBtn" @click="showLayoutPick = true">
                            <text class="bigBtnText">切换布局（{{ layoutModeLabelV }}）</text>
                        </div>
                    </div>
                    </scroller>
                </div>

                <div class="card" :style="cardStyle(1)">
                    <text class="cardTitle">屏幕帧率</text>
                    <div class="bigRow">
                        <text class="cardBig">{{ fps }}</text>
                        <text class="bigUnit">FPS</text>
                        <!-- 检测用的隐形驱动元素：绑 driveFlip 触发重绘，视觉上几乎不可见 -->
                        <div v-if="driveOn" class="driveDot" :class="driveFlip ? 'driveA' : 'driveB'"></div>
                    </div>
                    <scroller class="chipScroll" scroll-direction="vertical" show-scrollbar="false">
                        <div class="chipGrid">
                            <div v-for="f in fpsOptions" :key="f.v" class="chip chipGridItem" :class="fps === f.v ? 'chipOn' : ''" :style="chipStyle(f)" @click="pickFps(f.v)">
                                <text class="chipText" :class="fps === f.v ? 'chipTextOn' : ''">{{ f.l }}</text>
                            </div>
                            <div class="chip chipGridItem" :style="{ width: '66%' }" :class="flash.checkFps ? 'chipOn' : ''" @click="doCheckFpsCapability">
                                <text class="chipText" :class="flash.checkFps ? 'chipTextOn' : ''">检测可用性</text>
                            </div>
                        </div>
                    </scroller>
                </div>

                <div class="card" :style="cardStyle(1)">
                    <text class="cardTitle">开机保持帧率</text>
                    <div>
                        <div class="bigRow">
                            <text class="cardBig" :class="persistent ? 'bigOk' : 'bigOff'">{{ persistent ? '已开启' : '已关闭' }}</text>
                        </div>
                        <text class="cardHint">{{ persistent ? '重启后自动应用帧率设置' : '重启后恢复系统默认帧率' }}</text>
                        <div class="chipRow">
                            <div class="chip" :class="persistent ? 'chipOn' : ''" @click="togglePersist">
                                <text class="chipText" :class="persistent ? 'chipTextOn' : ''">{{ persistent ? '关闭' : '开启' }}</text>
                            </div>
                            <div class="chip" :class="flash.persistRefresh ? 'chipOn' : ''" @click="tapBtn('persistRefresh', refresh, null)">
                                <text class="chipText" :class="flash.persistRefresh ? 'chipTextOn' : ''">刷新</text>
                            </div>
                        </div>
                        <div class="chipRow">
                            <div class="chip chipDanger" @click="revertAll">
                                <text class="chipText chipTextDanger">全部还原</text>
                            </div>
                        </div>
                    </div>

                </div>

                <div class="card" :style="cardStyle(1)">
                    <text class="cardTitle">状态监控</text>
                    <text class="subTitle">CPU 频率</text>
                    <div class="coreGrid">
                        <div class="coreCell" v-for="(f, i) in cores" :key="i">
                            <text class="coreLabel">C{{ i }}</text>
                            <text class="coreVal">{{ (f / 1000000).toFixed(2) }}</text>
                        </div>
                    </div>
                    <text class="cardHint">活跃满频，息屏降频</text>
                    <div class="divider"></div>
                    <text class="subTitle">电池状态</text>
                    <div class="batteryRow">
                        <text class="batteryBig">{{ battery.capacity }}</text>
                        <text class="batteryPct">%</text>
                    </div>
                    <div class="batteryGrid">
                        <div class="bgCell"><text class="infoK">温度</text><text class="infoV">{{ battery.temp }}℃</text></div>
                        <div class="bgCell"><text class="infoK">电压</text><text class="infoV">{{ battery.voltage }}V</text></div>
                        <div class="bgCell"><text class="infoK">电流</text><text class="infoV">{{ battery.current }}mA</text></div>
                    </div>
                </div>

                <div class="card cardWide" :style="cardStyle(2)">
                    <div class="aboutWrap">
                        <div class="aboutRow">
                            <div class="aboutIcon">
                                <image class="aboutIconImg" :src="aboutIcon"></image>
                            </div>
                            <div class="aboutMain">
                                <text class="aboutName">笔上调度</text>
                                <text class="aboutVer">版本号：{{ appVersion }}</text>
                            </div>
                        </div>
                        <div class="aboutMeta">
                            <div class="metaItem">
                                <text class="metaLabel">作者</text>
                                <text class="metaValue">VFearlE</text>
                            </div>
                            <div class="metaItem">
                                <text class="metaLabel">发行日期</text>
                                <text class="metaValue">2026-12-13</text>
                            </div>
                        </div>
                        <text class="aboutContact">开源项目：VFearIE / PenScheduler</text>
                    </div>
                </div>

            </div>
        </scroller>

        <!-- 探针闪烁元素（几乎不可见，仅用于驱动重绘）-->
        <div v-if="probing" class="probeDot" :class="probeBlink ? 'probeDotA' : 'probeDotB'"></div>

        <!-- 布局选择弹窗（首次启动 / 手动切换）-->
        <div class="dialogMask" v-if="showLayoutPick" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="dialogCard" :style="dialogStyle">
                <text class="dialogTitle">选择显示模式</text>
                <scroller class="layoutScroll" :style="layoutScrollStyle" scroll-direction="vertical" show-scrollbar="true">
                    <div class="layoutOpts">
                        <div class="layoutOpt" :class="layoutMode === 'auto' ? 'layoutOptOn' : ''" @click="setLayoutMode('auto')">
                            <text class="layoutOptName" :class="layoutMode === 'auto' ? 'layoutOptTextOn' : ''">自动识别</text>
                            <text class="layoutOptDesc" :class="layoutMode === 'auto' ? 'layoutOptTextOn' : ''">按屏幕比例自动选择</text>
                        </div>
                        <div class="layoutOpt" :class="layoutMode === 'landscape' ? 'layoutOptOn' : ''" @click="setLayoutMode('landscape')">
                            <text class="layoutOptName" :class="layoutMode === 'landscape' ? 'layoutOptTextOn' : ''">横屏模式</text>
                            <text class="layoutOptDesc" :class="layoutMode === 'landscape' ? 'layoutOptTextOn' : ''">适用于词典笔类设备（如 X7 Pro）</text>
                        </div>
                        <div class="layoutOpt" :class="layoutMode === 'portrait' ? 'layoutOptOn' : ''" @click="setLayoutMode('portrait')">
                            <text class="layoutOptName" :class="layoutMode === 'portrait' ? 'layoutOptTextOn' : ''">竖屏模式</text>
                            <text class="layoutOptDesc" :class="layoutMode === 'portrait' ? 'layoutOptTextOn' : ''">适用于手机比例设备（如 Space X）</text>
                        </div>
                    </div>
                </scroller>
            </div>
        </div>

        <!-- 帧率可用性检测结果弹窗 -->
        <div class="dialogMask" v-if="showFpsCheck" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="dialogCard" :style="dialogStyle">
                <text class="dialogTitle">{{ checkOk ? '帧率调节有效' : '帧率调节无效' }}</text>
                <text class="dialogDesc">{{ checkMsg }}</text>
                <text class="checkDetail">10 档负载 {{ checkT10 }} · 60 档负载 {{ checkT60 }}</text>
                <text class="checkDetail">负载比 {{ checkRatio }}x（判定阈值 2.0x）</text>
                <div class="dialogBtns">
                    <div class="dialogBtn dialogBtnPrimary" @click="showFpsCheck = false">
                        <text class="dialogBtnText dialogBtnTextPrimary">知道了</text>
                    </div>
                </div>
            </div>
        </div>

        <!-- 上传失败弹窗 -->
        <div class="dialogMask" v-if="showUploadFail" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="dialogCard" :style="dialogStyle">
                <text class="dialogTitle">上传失败</text>
                <text class="dialogDesc">服务器暂时不可达，请检查网络，或提交工单联系我们</text>
                <div class="dialogBtns">
                    <div class="dialogBtn dialogBtnPrimary" @click="showUploadFail = false">
                        <text class="dialogBtnText dialogBtnTextPrimary">知道了</text>
                    </div>
                </div>
            </div>
        </div>

        <!-- 清理结果弹窗 -->
        <div class="dialogMask" v-if="showCleanResult" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="dialogCard" :style="dialogStyle">
                <text class="dialogTitle">日志已清理</text>
                <text class="dialogDesc">本次释放 {{ cleanFreedText }}</text>
                <div class="dialogBtns">
                    <div class="dialogBtn dialogBtnPrimary" @click="showCleanResult = false">
                        <text class="dialogBtnText dialogBtnTextPrimary">知道了</text>
                    </div>
                </div>
            </div>
        </div>

        <!-- 公告弹窗 -->
        <div class="dialogMask" v-if="showAnn" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="annCard" :style="annCardStyle">
                <div class="annTitleRow">
                    <text class="annTitle">公告</text>
                    <div class="annBadge" :class="annIsNew ? 'annBadgeNew' : 'annBadgeRead'">
                        <text class="annBadgeText" :class="annIsNew ? 'annBadgeTextNew' : 'annBadgeTextRead'">{{ annIsNew ? '公告内容有更新' : '已阅读新的公告' }}</text>
                    </div>
                </div>
                <text class="annTimeText" v-if="annTime">最后更新：{{ annTime }}</text>
                <scroller class="annBody" :style="annBodyStyle" scroll-direction="vertical" show-scrollbar="true">
                    <div class="annInner">
                        <text class="annText">{{ annText || '暂无公告' }}</text>
                    </div>
                </scroller>
                <div class="dialogBtns">
                    <div class="dialogBtn" :class="flash.annRefresh ? 'dialogBtnOn' : ''" @click="annLoading ? noop() : tapBtn('annRefresh', doShowAnnouncement, null)">
                        <text class="dialogBtnText">刷新公告</text>
                    </div>
                    <div class="dialogBtn dialogBtnPrimary" @click="closeAnnouncement">
                        <text class="dialogBtnText dialogBtnTextPrimary">我已阅读</text>
                    </div>
                </div>
            </div>
        </div>


        <!-- 1.0.4 补充信息弹窗 -->
        <div class="dialogMask" v-if="showSupplement" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="dialogCard" :style="dialogStyle">
                <text class="dialogTitle">可以补充一些信息吗？</text>
                <text class="dialogDesc">本机型号、遇到的问题、体验如何（选填，最多 200 字）</text>
                <div class="suppInput" @click="openSupplementIME">
                    <text class="suppInputText" :class="suppText ? '' : 'suppInputPh'">{{ suppText || '点击此处输入（选填，最多 200 字）' }}</text>
                </div>
                <text class="suppCount">{{ suppText.length }}/200</text>
                <div class="dialogBtns">
                    <div class="dialogBtn dialogBtnPrimary" @click="confirmSupplement">
                        <text class="dialogBtnText dialogBtnTextPrimary">确定</text>
                    </div>
                </div>
            </div>
        </div>

        <!-- 帧率不支持弹窗 -->
        <div class="dialogMask" v-if="showFpsUnsupported" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="dialogCard" :style="dialogStyle">
                <text class="dialogTitle">本机暂不支持调节帧率</text>
                <text class="dialogDesc">当前设备的渲染框架未提供帧率控制接口，我们正在研究适配方案</text>
                <div class="dialogBtns">
                    <div class="dialogBtn dialogBtnPrimary" @click="showFpsUnsupported = false">
                        <text class="dialogBtnText dialogBtnTextPrimary">我知道了</text>
                    </div>
                </div>
            </div>
        </div>

        <!-- 确认弹窗 -->
        <div class="dialogMask" v-if="showConfirm" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="dialogCard" :style="dialogStyle">
                <text class="dialogTitle">{{ confirmTitleV }}</text>
                <text class="dialogDesc">{{ confirmDescV }}</text>
                <div class="dialogBtns">
                    <div class="dialogBtn" @click="cancelConfirm">
                        <text class="dialogBtnText">取消</text>
                    </div>
                    <div class="dialogBtn dialogBtnPrimary" @click="runConfirmed">
                        <text class="dialogBtnText dialogBtnTextPrimary">确认</text>
                    </div>
                </div>
            </div>
        </div>

        <!-- 检测中遮罩：挡住触摸，保证测量不受输入干扰 -->
        <div v-if="detecting" class="detectMask" @touchstart.stop="noop" @touchmove.stop="noop" @touchend.stop="noop" @click.stop="noop">
            <div class="detectBox">
                <text class="detectTitle">正在检测帧率可用性</text>
                <text class="detectDesc">约需 5 秒，请不要操作</text>
            </div>
        </div>
    </div>
</template>

<style lang="less" scoped>
@import './index.less';
</style>

<script>
import aboutIconImg from '../../../images/about_icon.png'
import { collectInfo, hmacSha256, toHex, utf8, probeFps } from '../../lib/report.js'

const FPS_OPTIONS = [
    { v: 60, l: '60' },
    { v: 48, l: '48' },
    { v: 45, l: '45' },
    { v: 30, l: '30' },
    { v: 20, l: '20' },
    { v: 10, l: '10' },
]
const UPLOAD_URL = '/api/upload'
const UPLOAD_BASE = ''
const ANNOUNCE_URL = '/api/announcement'
const UPLOAD_HINT_DEFAULT = '上传日志会帮助适配更多机型，不会收集您的隐私信息'
const UPLOAD_SECRET = "" // public archive: private deployment configuration removed
// 部分设备 DNS 缓存滞后，解析不到新域名时直接用 IP
const RESOLVE = ''
const APP_VERSION = '1.0.6'

function getShell() {
    try { return require('bridge').Shell } catch (e) { return null }
}

async function sh(cmd) {
    try {
        const S = getShell()
        if (!S) return ''
        const r = await S.execAsync(cmd)
        let out = (r && r.output) || ''
        return String(out).replace(/^[\s\r\n]+/, '').replace(/[\s\r\n]+$/, '')
    } catch (e) { return '' }
}

export default {
    data() {
        return {
            _D: '',
            _H: '',
            coreCount: 4,
            fps: 30,
            fpsOptions: FPS_OPTIONS,
            appVersion: APP_VERSION,
            showConfirm: false,
            showFpsUnsupported: false,
            uploading: false,
            flash: { reboot: false, poweroff: false, announce: false, detectFps: false, checkFps: false },
            detecting: false,
            driveOn: false,
            driveFlip: false,
            probeBlink: false,
            realFps: 0,
            baseCpu: 0,
            lastCpu: 0,
            realTimer: null,
            realSamples: [],
            lastTouchTs: 0,
            lastCpu: 0,
            driveTimer: null,
            realBlink: false,
            probing: false,
            layoutMode: 'auto',       // auto | portrait | landscape
            isPortraitV: false,       // 计算后的竖屏标记（data 字段，Weex computed 不可靠）
            layoutModeLabelV: '自动', // 布局模式文字（data 字段）
            confirmTitleV: '',
            confirmDescV: '',
            showLayoutPick: false,    // 首次启动选择弹窗
            layoutLoaded: false,
            showUploadFail: false,
            showFpsCheck: false,
            checkOk: false,
            checkMsg: '',
            checkT10: 0,
            checkT60: 0,
            checkRatio: 0,
            showCleanResult: false,
            cleanFreedText: '',
            uploadText: '上传日志会帮助适配更多机型，不会收集您的隐私信息',
            annText: '',
            annTime: '',
            annIsNew: false,
            annSeen: '',
            annDesc: '查看最新公告',
            showAnn: false,
            annLoading: false,
            // 1.0.4 补充信息弹窗
            showSupplement: false,
            suppText: '',
            _suppResolve: null,
            _imeUuid: '',
            _imeHandler: null,
            _gm: null,
            confirmAction: '',
            aboutIcon: aboutIconImg,
            persistent: false,
            logSizeText: '-',
            cpuFreq: 0,
            cores: [0, 0, 0, 0],
            sw: 936,
            sh: 280,
            headerH: 30,
            battery: { capacity: 0, temp: 0, voltage: '0.00', current: 0 },
        }
    },
    computed: {

        headerStyle() {
            const W = this.sw
            const margin = Math.max(8, Math.round(W * 0.012))
            return { left: margin + 'px', width: (W - margin * 2) + 'px', height: this.headerH + 'px', top: '0px' }
        },
        pageStyle() {
            return { width: this.sw + 'px', height: this.sh + 'px' }
        },
        // 弹窗自适应：宽度取屏宽 82%，限制 [220, 340]
        // 高度按屏幕算但设绝对上限，避免竖屏设备弹窗撑满整屏
        /** 公告弹窗专用：宽度是普通弹窗的两倍 */
        annCardStyle() {
            const W = this.sw
            const H = this.sh
            // 普通弹窗宽 min(340, 82%)，公告取两倍但不超过屏宽 96%
            const base = Math.max(220, Math.min(340, Math.round(W * 0.82)))
            const w = Math.min(Math.round(W * 0.96), base * 2)
            const maxH = Math.max(120, Math.min(400, Math.round(H * 0.88)))
            return { width: w + 'px', maxHeight: maxH + 'px' }
        },

        dialogStyle() {
            const W = this.sw
            const H = this.sh
            const w = Math.max(220, Math.min(340, Math.round(W * 0.82)))
            // 屏高的 84%，但最多 360px（弹窗内容不需要那么高）
            const maxH = Math.max(120, Math.min(400, Math.round(H * 0.84)))
            return { width: w + 'px', maxHeight: maxH + 'px' }
        },
        // 布局选项滚动区高度：屏高 84% 减去标题/描述/按钮/内边距约 150px
        layoutScrollStyle() {
            const H = this.sh
            const maxH = Math.max(120, Math.min(400, Math.round(H * 0.84)))
            // 减去：标题 28 + 上下内边距 32 + 余量 12 = 72
            const h = Math.max(80, maxH - 72)
            console.warn('[PS] layoutScroll h=' + h + ' (screenH=' + H + ')')
            return { height: h + 'px' }
        },
        // 公告可滚区域：卡片最大高减去标题/按钮/内边距约 130px
        annBodyStyle() {
            const H = this.sh
            const maxH = Math.max(120, Math.min(360, Math.round(H * 0.84)))
            const h = Math.max(60, maxH - 130)
            return { height: h + 'px' }
        },
        railStyle() {
            const W = this.sw
            const H = this.sh
            const margin = Math.max(8, Math.round(W * 0.012))
            const topOffset = this.headerH + 6
            return {
                left: margin + 'px',
                top: topOffset + 'px',
                width: (W - margin * 2) + 'px',
                height: (H - topOffset - margin) + 'px',
            }
        },
        // scroller 滚动方向：竖屏纵向，横屏横向
        scrollDir() {
            return this.isPortraitV ? 'vertical' : 'horizontal'
        },
        // rail 排列方向（用 style 而非 class，Weex 对 :class 支持不稳）
        railDirStyle() {
            return { flexDirection: this.isPortraitV ? 'column' : 'row' }
        },
    },
    methods: {
        async writeAtomic(path, content) {
            const tmp = path + '.tmp'
            const safe = String(content).replace(/'/g, "'\\''")
            const r = await sh("printf '%s' '" + safe + "' > '" + tmp + "' && mv -f '" + tmp + "' '" + path + "' && echo OK")
            const ok = String(r).indexOf('OK') >= 0
            if (!ok) console.warn('[PS] writeAtomic failed: ' + path)
            return ok
        },

        // 竖屏（手机比例）判断：高宽比 > 1.2

        chipStyle(f) {
            // 40fps 档位加宽（数据驱动，避免模板三元表达式在 Weex 失效）
            if (f && f.w) return { width: f.w }
            return {}
        },

        cardStyle(mult) {
            const W = this.sw
            const H = this.sh
            const margin = Math.max(8, Math.round(W * 0.012))
            const topOffset = this.headerH + 6

            if (this.isPortraitV) {
                // 竖屏：单列全宽，高度按内容给固定值
                const cw = W - margin * 2
                const ch = Math.max(200, Math.round(Math.min(300, H * 0.30)))
                return { width: cw + 'px', height: ch + 'px',
                         marginRight: '0px', marginBottom: '8px' }
            }
            // 横屏：横向滚动，卡片撑满高度
            const base = Math.max(200, Math.round(W * 0.26))
            const cw = base * (mult || 1)
            const ch = H - topOffset - margin
            return { width: cw + 'px', height: ch + 'px',
                     marginRight: '8px', marginBottom: '0px' }
        },

        async dataDir() {
            if (this._D) return this._D
            let d = ''
            try { d = (typeof $dataDir !== 'undefined' && $dataDir) ? String($dataDir) : '' } catch (e) { d = '' }
            if (!d) {
                try {
                    if (typeof $workspace !== 'undefined' && $workspace) {
                        const ws = String($workspace).replace(/\/+$/, '')
                        d = ws.replace(/\/a$/, '') + '/data'
                    }
                } catch (e) { /* ignore */ }
            }
            if (!d) {
                let aid = ''
                try { aid = (typeof $appid !== 'undefined' && $appid) ? String($appid) : '' } catch (e) { aid = '' }
                if (aid) d = '/userdata/miniapp/data/mini_app/pkg/' + aid + '/data'
            }
            d = String(d).replace(/\/{2,}/g, '/').replace(/\/+$/, '')
            this._D = d
            console.warn('[PS] dataDir=' + d)
            return this._D
        },

        // ── 布局模式持久化 ───────────────────────
        // 计算并更新竖屏标记（Weex 的 computed 不可靠，用 data 字段）
        applyLayoutMode() {
            let p
            if (this.layoutMode === 'portrait') p = true
            else if (this.layoutMode === 'landscape') p = false
            else {
                // 自动判断优先级：
                //   ① 物理屏比例（最可靠，DRM 直报）
                //   ② cfg 比例（可能被固件缩放成 960x266 这类）
                if (this.physW > 0 && this.physH > 0) {
                    // 物理屏是面板原生方向，需按 direction 旋转得到实际显示尺寸
                    const rot = (this.screenDir === 90 || this.screenDir === 270)
                    const realW = rot ? this.physH : this.physW
                    const realH = rot ? this.physW : this.physH
                    p = realH > realW * 1.2
                } else {
                    p = this.sh > this.sw * 1.2
                }
            }
            this.isPortraitV = p
            this.layoutModeLabelV = this.layoutMode === 'portrait' ? '竖屏'
                : (this.layoutMode === 'landscape' ? '横屏' : '自动')
            console.warn('[PS] 布局 cfg=' + this.sw + 'x' + this.sh +
                ' phys=' + this.physW + 'x' + this.physH + '@' + this.screenDir +
                ' mode=' + this.layoutMode + ' -> portrait=' + p)
        },

        // 1.0.4：启动时静默检查新公告，有更新才弹窗（同一公告只弹一次）
        async checkNewAnnouncement() {
            return // private announcement service removed in public archive
            try {
                const D = await this.dataDir()
                const seenFile = D + '/ann_seen'
                let r = await sh('curl -s -m 6 "' + ANNOUNCE_URL + '" 2>/dev/null')
                const c0 = String(r).trim().split('\n').pop()
                if (!String(r).trim() || c0 === '000') {
                    r = await sh('curl -s -m 6 ' + RESOLVE + ' "' + ANNOUNCE_URL + '" 2>/dev/null')
                }
                const raw = String(r).trim()
                if (!raw || raw === '000' || raw.indexOf('<') === 0) return
                const j = JSON.parse(raw)
                const txt = j.text || ''
                const upd = String(j.updated_at || '').trim()
                if (!txt || !upd) return

                const seen = await sh('cat "' + seenFile + '" 2>/dev/null')
                const seenStr = String(seen).trim()
                if (seenStr === upd) return   // 已看过，不弹

                // 新公告 → 弹窗（标记为新，暂不写已读）
                this.annText = txt
                this.annTime = upd
                this.annIsNew = true
                const first = txt.split('\n')[0] || ''
                this.annDesc = first.slice(0, 18) + (first.length > 18 ? '…' : '')
                this.showAnn = true
                console.warn('[PS] 新公告弹窗 upd=' + upd)
            } catch (e) { /* 静默失败 */ }
        },

        async readLayoutMode() {
            const D = await this.dataDir()
            const v = String(await sh('cat ' + D + '/layout_mode 2>/dev/null')).trim()
            if (v === 'portrait' || v === 'landscape' || v === 'auto') {
                this.layoutMode = v
                this.layoutLoaded = true
                console.warn('[PS] 布局模式=' + v)
            } else {
                // 首次启动：没有记录 → 弹窗让用户选
                this.layoutMode = 'auto'
                this.layoutLoaded = true
                this.showLayoutPick = true
                console.warn('[PS] 首次启动，弹出布局选择')
            }
            this.applyLayoutMode()
        },
        async setLayoutMode(mode) {
            this.layoutMode = mode
            const D = await this.dataDir()
            await this.writeAtomic(D + '/layout_mode', mode)
            this.applyLayoutMode()
            this.showLayoutPick = false
            console.warn('[PS] 布局切换为 ' + mode)
        },

        async readCores() {
            const raw = await sh('for c in 0 1 2 3 4 5 6 7; do f=/sys/devices/system/cpu/cpu$c/cpufreq/scaling_cur_freq; [ -f $f ] && cat $f; done')
            const arr = String(raw).split(/\s+/).map(function (x) { return parseInt(x, 10) || 0 }).filter(function (x) { return x > 0 })
            if (arr.length === 0) return
            const n = Math.max(1, Math.min(8, arr.length))
            const out = []
            for (let i = 0; i < n; i++) out.push(arr[i] || 0)
            this.cores = out
            this.coreCount = n
            this.cpuFreq = arr[0]
        },

        async readBattery() {
            const B = '/sys/class/power_supply/battery/'
            const raw = await sh(
                'cat ' + B + 'capacity 2>/dev/null; ' +
                'cat ' + B + 'temp 2>/dev/null; ' +
                'cat ' + B + 'voltage_now 2>/dev/null; ' +
                'cat ' + B + 'current_now 2>/dev/null'
            )
            const lines = String(raw).split('\n').map(function (x) { return String(x).trim() })
            const cap = parseInt(lines[0], 10)
            if (!isNaN(cap)) this.battery.capacity = cap
            const temp = parseInt(lines[1], 10)
            if (!isNaN(temp)) this.battery.temp = Math.round(temp / 10)
            const vv = parseInt(lines[2], 10)
            if (!isNaN(vv)) this.battery.voltage = (vv / 1e6).toFixed(2)
            const cc = parseInt(lines[3], 10)
            if (!isNaN(cc)) this.battery.current = Math.round(cc / 1000)
        },

        // 帧率来源优先级：
        //   ① 持久化开着（cfg 已挂载）→ cfg 的 fps_max 就是真实生效值
        //   ② 未挂载 → 用我们自己记录的 target_fps（用户上次设置的值）
        //   ③ 都没有（新装/重装）→ 30（系统默认）
        // 注：miniapp 不提供读取运行时帧率的接口，这是最接近真实的推断
        async readEffectiveFps() {
            try {
                // ① 我们自己记录的 target_fps 是唯一可信来源
                const D = await this.dataDir()
                if (D) {
                    const rec = String(await sh('cat ' + D + '/target_fps 2>/dev/null')).trim()
                    const v = parseInt(rec, 10)
                    if (!isNaN(v) && v > 0) {
                        this.fps = v
                        console.warn('[PS] fps 来源=target_fps记录 -> ' + this.fps)
                        return
                    }
                }
                // ② 没记录才看 cfg（外部挂载可能是旧值，只兜底）
                const txt = await sh('cat /etc/miniapp/resources/cfg.json 2>/dev/null')
                const m = String(txt).match(/"fps_max"\s*:\s*([0-9]+)/)
                if (m) {
                    this.fps = parseInt(m[1], 10)
                    console.warn('[PS] fps 来源=cfg兜底 -> ' + this.fps)
                    return
                }
                this.fps = 30
                console.warn('[PS] fps 来源=系统默认 -> 30')
            } catch (e) {
                this.fps = 30
            }
        },

        async readPersistent() {
            try {
                const H = await this.hookFile()
                const D = await this.dataDir()
                const hookCnt = H ? parseInt(await sh('grep -c "boot.sh" "' + H + '" 2>/dev/null'), 10) || 0 : 0
                const bootOk = D ? parseInt(await sh('test -x "' + D + '/boot.sh" && echo 1 || echo 0'), 10) || 0 : 0
                this.persistent = hookCnt > 0 && bootOk === 1
                // 孤儿钩子清理：重装清空 data/ 后，钩子指向不存在的 boot.sh
                // 保留钩子只会让开机多一次无意义判断，清掉更干净
                if (hookCnt > 0 && bootOk === 0 && H) {
                    console.warn('[PS] 检测到孤儿钩子（boot.sh 已不存在），清理')
                    await sh('chattr -i "' + H + '" 2>/dev/null')
                    await sh('sed -i "/^# \\[笔上调度\\]$/,+1d" "' + H + '" 2>/dev/null')
                    await sh('chattr +i "' + H + '" 2>/dev/null')
                    this.persistent = false
                }
            } catch (e) {
                this.persistent = false
            }
        },

        async readLogSize() {
            const raw = await sh('du -sk /userdata/applog 2>/dev/null | cut -f1')
            const kb = parseInt(String(raw).trim(), 10)
            if (!isNaN(kb) && kb > 0) {
                this.logSizeText = (kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB')
            } else {
                this.logSizeText = '0 KB'
            }
        },

        // 只清轮转的旧日志（*.log.N），不动当前日志，不动其他缓存
        // 日志目录按机型探测，不硬编码
        async doCleanLog() {
            // 探测日志目录（不同机型可能不同）
            const findDir = await sh('for d in /userdata/applog /userdata/log /var/log; do [ -d "$d" ] && echo "$d" && break; done')
            const dir = String(findDir || '/userdata/applog').trim().split('\n')[0]
            const before = parseInt(String(await sh('du -sk ' + dir + ' 2>/dev/null | cut -f1')).trim(), 10) || 0
            // 只删形如 xxx.log.1 ~ xxx.log.9 的轮转文件
            await sh('rm -f ' + dir + '/*.log.[0-9] 2>/dev/null; true')
            const after = parseInt(String(await sh('du -sk ' + dir + ' 2>/dev/null | cut -f1')).trim(), 10) || 0
            const freedKb = Math.max(0, before - after)
            this.cleanFreedText = freedKb >= 1024
                ? (freedKb / 1024).toFixed(1) + ' MB'
                : freedKb + ' KB'
            this.showCleanResult = true
            console.warn('[PS] 清理日志 释放 ' + this.cleanFreedText)
            await this.readLogSize()
        },

        // 重启：先 sync 再 reboot（reboot 自身会 sync，双保险）
        // 空方法：用于遮罩层拦截触摸，防止穿透到下层控件
        noop() {},

        /**
         * 实时帧率检测（仅前台）
         * 原理：用 setInterval(16) 翻转隐藏元素的样式类，驱动 falcon 重绘。
         *       统计 1 秒内 setTimeout 的实际执行次数，即为渲染帧率。
         * 为什么这样测：falcon 的 debug_fps 未启用、无 /proc 帧计数接口，
         *       只能通过「主线程定时器实际触发频率」反推上屏帧率。
         */

        // 手动检测帧率：静置 500ms 采样 CPU，用实测标定曲线换算
        // 手动检测帧率：0.5 秒内分 3 段采样，取中位数抗噪
        // 手动检测：驱动一次 500ms 逐帧动画，数渲染线程的唤醒次数（每帧唤醒一次）
        // 比 CPU 反推可靠：不受输入处理负载影响
        /**
         * 检测当前帧率（手动触发）
         * 原理：驱动一次 CSS 动画让引擎持续出帧，再数渲染线程的上下文切换次数。
         * 关键：先用纯动画阶段识别渲染线程，之后只测它，避免输入线程污染。
         * 检测期间显示遮罩，用户无法误触。
         */
        /**
         * 检测当前帧率（手动触发）
         *
         * 原理：差分法。引擎按需重绘，静止时几乎不出帧。
         * 先测静止基线，再测动画期间，两者相减——只有渲染线程会在
         * 动画阶段显著活跃，据此锁定它并算出真实出帧速率。
         * 检测期间有遮罩挡住触摸，避免输入线程污染。
         */
        /**
         * 检测当前帧率（手动触发）
         *
         * 原理：读 VOP（Video Output Processor）中断计数。
         * 每帧真正上屏时内核会触发一次 VOP 中断，这是唯一可靠的帧计数来源，
         * 且与触摸无关（触摸引起的重绘同样受 fps_max 限制）。
         *
         * 引擎按需重绘，静止时不出帧，所以检测期间用一个小元素持续变色驱动动画，
         * 这样 VOP 才会按帧增长。
         */
        /**
         * 实时帧率（APP 前台运行）
         *
         * 原理：VOP（Video Output Processor）中断计数。
         * 每帧真正上屏时内核触发一次 VOP 中断 —— 这是唯一可靠的帧计数源，
         * 且不受触摸干扰（触摸引起的重绘同样受 fps_max 限制）。
         *
         * 引擎按需重绘，静止时不出帧。所以用一个 6px 元素持续变色驱动动画，
         * 让帧持续产出，这样读数才是"设备当前渲染能力"。
         */





        /**
         * 检测帧率调节可用性
         *
         * 复用上传日志时的探针：分别设 10 和 60 各测一段 CPU 负载，
         * 若 60 档负载 > 10 档的 2 倍，判定本机帧率控制有效。
         * 检测期间显示遮罩，用户无法操作。
         */
        /**
         * 检测帧率调节可用性
         *
         * 与上传日志的探针完全一致：分别设 10 / 60 各测一段 CPU 负载，
         * 60 档负载达到 10 档的 2 倍以上即判定有效。
         * 因为是比较同一台设备的相对值，不受硬件性能差异影响。
         */
        async doCheckFpsCapability() {
            if (this.detecting) return
            this.detecting = true
            this.flash.checkFps = true
            setTimeout(() => { this.flash.checkFps = false }, 320)

            const origFps = this.fps
            const setFps = async (f) => {
                await sh("curl -s -m 2 --unix-socket /var/run/miniapp-dbg.socket -X POST " +
                    "-H 'Content-Type: application/json' " +
                    "-d '{\"key\":\"max_fps\",\"value\":\"" + f + "\"}' " +
                    "http://localhost/setRenderConfig 2>/dev/null")
            }
            const driveRedraw = (start) => {
                if (start) {
                    this.driveOn = true
                    this._driveT = setInterval(() => { this.driveFlip = !this.driveFlip }, 16)
                } else {
                    this.stopDrive()
                }
                return () => this.stopDrive()
            }

            let best = null
            try {
                // 最多测两轮：若结果异常（比值 <1.2 或 >10）再测一次，取更好的那轮
                for (let round = 0; round < 2; round++) {
                    const r = await probeFps(sh, setFps, driveRedraw)
                    console.warn('[PS] checkFps round' + round + ' ' + JSON.stringify(r))
                    if (r.ok && r.ticks10 > 0 && r.ticks60 > 0) {
                        if (!best || r.ratio > best.ratio) best = r
                        if (r.ratio >= 1.2 && r.ratio <= 10) break
                    }
                }
            } catch (e) {
                console.warn('[PS] checkFps err ' + String(e.message || e).slice(0, 60))
            }

            // 恢复用户原档位
            try { await setFps(origFps) } catch (e) { /* 忽略 */ }
            this.stopDrive()

            if (!best) {
                this.checkOk = false
                this.checkMsg = '检测失败，可能是设备不支持创建调试会话，请重试'
                this.checkT10 = '-'
                this.checkT60 = '-'
                this.checkRatio = '-'
            } else {
                this.checkT10 = best.ticks10
                this.checkT60 = best.ticks60
                this.checkRatio = best.ratio
                this.checkOk = best.effective
                if (best.effective) {
                    this.checkMsg = '本机可正常调节帧率，各档位会真实生效'
                } else {
                    this.checkMsg = '60 档负载未明显高于 10 档，帧率调节可能未生效'
                }
            }
            this.showFpsCheck = true
            this.detecting = false
        },

        stopDrive() {
            if (this._driveT) { clearInterval(this._driveT); this._driveT = null }
            this.driveOn = false
            this.driveFlip = false
        },

        markTouch() {
            this.lastTouchTs = Date.now()
        },


        // BasePage 会把页面的 onShow/onHide 转发到 this.$root.xxx


        // 1.0.4 补充信息
        /** 调系统输入法（文档：startTextEdit 返回 uuid，textEditFinished 回调） */
        openSupplementIME() {
            const gm = this._gm
            if (!gm || !gm.startTextEdit) {
                console.warn('[PS] IME 不可用')
                return
            }
            try {
                this._imeUuid = gm.startTextEdit(JSON.stringify({
                    text: this.suppText || '',
                    placeholder: '可填写本机型号、遇到的问题、体验（选填）',
                    placeholderColor: '#878A99',
                    autofocus: true,
                    maxlength: 200,
                    showCursor: true,
                    cursorColor: '#445e91',
                    cursorSize: 3,
                    confirmButtonDisabledOnTextEmpty: false,
                    inputType: 'ZhCNPreferred',
                    multiLinesEditVisible: true,
                    capsLockSwitchOn: false,
                    enterButtonText: '确定',
                }))
                console.warn('[PS] IME start uuid=' + this._imeUuid)
            } catch (e) {
                console.warn('[PS] IME start err: ' + String(e.message || e).slice(0, 60))
            }
        },

        onSuppInput(e) {
            const v = (e && e.value) || ''
            this.suppText = String(v).slice(0, 200)
        },
        confirmSupplement() {
            this.showSupplement = false
            const r = this._suppResolve
            this._suppResolve = null
            if (typeof r === 'function') r()
        },

        // 按钮点击反馈：先变蓝，160ms 后恢复
        tapBtn(key, fn, arg) {
            this.flash[key] = true
            setTimeout(() => { this.flash[key] = false }, 350)
            if (fn) { arg ? fn.call(this, arg) : fn.call(this) }
        },

        // 确认弹窗：重启/关机共用
        askConfirm(action) {
            this.confirmAction = action
            this.confirmTitleV = action === 'reboot' ? '确认重启？' : '确认关机？'
            this.confirmDescV = action === 'reboot'
                ? '设备将立即重启'
                : '设备将立即关机，需按电源键重新开机'
            this.showConfirm = true
        },
        cancelConfirm() {
            this.showConfirm = false
            this.confirmAction = ''
        },
        async runConfirmed() {
            const act = this.confirmAction
            this.showConfirm = false
            this.confirmAction = ''
            if (act === 'reboot') await this.doReboot()
            else if (act === 'poweroff') await this.doPoweroff()
        },

        // ── 上传运行日志 ─────────────────────────────
        async doUploadLog() {
            if (!UPLOAD_SECRET) return // no public upload configuration
            if (this.uploading) return
            this.uploading = true
            this.uploadState = ''
            this.uploadText = '正在采集系统信息…（预计约 15 秒）'
            let finished = false
            let guard = null          // 1.0.4：改到「正在上传」时才启动
            const self = this
            const D = await this.dataDir()
            const tmpJson = D + '/upload.json'
            try {
                // ① 采集
                const info = await collectInfo(sh)
                info.app.version = APP_VERSION
                info.client_time = new Date().toISOString()
                console.warn('[PS] 采集完成')

                // ①b 帧率探针（只在点上传时执行，平时不跑）
                this.uploadText = '正在测试帧率（预计还剩 8 秒）…'
                this.probing = true
                let blinkTimer = null
                const driveRedraw = (start) => {
                    if (start) {
                        blinkTimer = setInterval(() => { this.probeBlink = !this.probeBlink }, 16)
                        return () => { if (blinkTimer) { clearInterval(blinkTimer); blinkTimer = null } }
                    }
                    if (blinkTimer) { clearInterval(blinkTimer); blinkTimer = null }
                    return () => {}
                }
                try {
                    const pr = await probeFps(sh, async (f) => {
                        await sh("curl -s -m 2 --unix-socket /var/run/miniapp-dbg.socket -X POST -H 'Content-Type: application/json' -d '{\"key\":\"max_fps\",\"value\":\"" + f + "\"}' http://localhost/setRenderConfig 2>/dev/null")
                    }, driveRedraw)
                    info.fps.probe = pr
                    console.warn('[PS] 探针 t10=' + pr.ticks10 + ' t60=' + pr.ticks60 + ' ratio=' + pr.ratio + ' effective=' + pr.effective)
                } catch (e) {
                    info.fps.probe = { ok: false, err: String(e.message || e) }
                }
                this.probing = false
                if (blinkTimer) { clearInterval(blinkTimer); blinkTimer = null }
                // 恢复用户原本的帧率
                await sh("curl -s -m 2 --unix-socket /var/run/miniapp-dbg.socket -X POST -H 'Content-Type: application/json' -d '{\"key\":\"max_fps\",\"value\":\"" + this.fps + "\"}' http://localhost/setRenderConfig 2>/dev/null")

                // 探针完成后统一序列化（确保 probe 字段进包）
                const body = JSON.stringify(info)
                console.warn('[PS] 打包完成 len=' + body.length)

                // ② 写临时文件（避免命令行转义问题）
                const w = await this.writeAtomic(tmpJson, body)
                if (!w) {
                    this.uploadText = '采集失败：无法写入临时文件'
                    this.uploading = false
                    return
                }

                // ③ 补充信息（可选，≤200 字）
                this.uploadText = '采集完成，可补充说明'
                await new Promise(function (resolve) {
                    self._suppResolve = resolve
                    self.suppText = ''
                    self.showSupplement = true
                })
                if (this.suppText && String(this.suppText).trim()) {
                    info.user_note = String(this.suppText).trim().slice(0, 200)
                    // 重新序列化（把补充信息并入）
                    const body2 = JSON.stringify(info)
                    await this.writeAtomic(tmpJson, body2)
                }
                const finalBody = JSON.stringify(info)

                // ④ 签名
                this.uploadText = '正在签名…'
                const ts = String(Math.floor(Date.now() / 1000))
                const sig = toHex(hmacSha256(utf8(UPLOAD_SECRET), utf8(finalBody + ts)))
                console.warn('[PS] sig=' + sig.slice(0, 16) + '... ts=' + ts)

                // ④ 上传（等真实响应，不提前显示完成）
                // 1.0.4：超时计时从这里开始（不是采集阶段）
                this.uploadText = '正在上传…'
                guard = setTimeout(function () {
                    if (finished) return
                    finished = true
                    self.uploading = false
                    self.uploadState = ''
                    self.uploadText = '服务器暂时不可达'
                    self.showUploadFail = true
                    console.warn('[PS] 上传超时（30s）')
                }, 30000)
                const hdr = ' -H "Content-Type: application/json"' +
                    ' -H "X-Signature: ' + sig + '"' +
                    ' -H "X-Timestamp: ' + ts + '"' +
                    ' --data-binary @' + tmpJson
                let resp = await sh('curl -s -m 25 -w "\\n%{http_code}" -X POST "' + UPLOAD_URL + '"' + hdr + ' 2>/dev/null')
                // 直连失败（空 / 000 = DNS 或网络不通）→ IP 兜底重试
                const firstCode = String(resp).trim().split('\n').pop()
                if (!String(resp).trim() || firstCode === '000') {
                    console.warn('[PS] 上传直连失败(code=' + firstCode + ')，改用 IP')
                    this.uploadText = '正在重试（IP 直连）…'
                    resp = await sh('curl -s -m 30 ' + RESOLVE + ' -w "\\n%{http_code}" -X POST "' + UPLOAD_URL + '"' + hdr + ' 2>/dev/null')
                }
                console.warn('[PS] upload resp=' + resp)

                // ⑤ 解析：最后一行是 HTTP 状态码
                const lines = String(resp).trim().split('\n')
                const code = parseInt(lines[lines.length - 1], 10) || 0
                const bodyResp = lines.slice(0, -1).join('\n')
                let ok = false
                let lid = ''
                try {
                    const j = JSON.parse(bodyResp)
                    ok = j.ok === true
                    lid = j.id || ''
                } catch (e) {}

                finished = true
                clearTimeout(guard)

                const restore = (ms) => this._restoreHint(ms)
                if (code === 200 && ok) {
                    this.uploadText = '上传成功 · 编号 ' + lid
                    console.warn('[PS] 上传成功 ' + lid)
                    restore(30000)   // 成功态保留 30 秒
                } else if (code === 429) {
                    this.uploadText = '今天上传太频繁，请稍后再试'
                    restore(6000)
                } else if (code === 0) {
                    this.uploadText = '网络连接失败，请检查 WiFi'
                    restore(6000)
                } else {
                    this.uploadText = '上传失败（HTTP ' + code + '）'
                    restore(6000)
                }

                // 清理临时文件
                await sh('rm -f ' + tmpJson + ' 2>/dev/null; true')
            } catch (e) {
                finished = true
                clearTimeout(guard)
                this.uploadText = '上传失败：' + String(e.message || e).slice(0, 30)
                console.warn('[PS] upload err: ' + e.message)
                await sh('rm -f ' + tmpJson + ' 2>/dev/null; true')
            }
            finished = true
            clearTimeout(guard)
            this.uploading = false
        },

        // ── 查看公告 ─────────────────────────────────
        async doShowAnnouncement() {
            return // private announcement service removed in public archive
            if (this.annLoading) return
            this.annLoading = true
            // 复用 uploadText 那一行的位置显示状态
            this.uploadState = ''
            this.uploadText = '正在拉取公告…'
            let finished = false
            const self = this
            // 10 秒兜底：未收到响应即判超时
            const guard = setTimeout(function () {
                if (finished) return
                finished = true
                self.annLoading = false
                self.uploadState = ''
                self.uploadText = '公告拉取超时，请检查网络'
                self._restoreHint(6000)
                console.warn('[PS] 公告超时(10s)')
            }, 10000)

            try {
                let r = await sh('curl -s -m 8 "' + ANNOUNCE_URL + '" 2>/dev/null')
                const annCode = String(r).trim().split('\n').pop()
                if (!String(r).trim() || annCode === '000') {
                    console.warn('[PS] 公告直连失败(code=' + annCode + ')，改用 IP')
                    self.uploadText = '正在重试（IP 直连）…'
                    r = await sh('curl -s -m 8 ' + RESOLVE + ' "' + ANNOUNCE_URL + '" 2>/dev/null')
                }
                if (finished) return
                finished = true
                clearTimeout(guard)
                self.annLoading = false
                self.uploadText = UPLOAD_HINT_DEFAULT

                const raw = String(r).trim()
                // 区分「本地网络不通」与「服务器不可达」
                if (!raw || raw === '000' || raw.indexOf('<') === 0) {
                    const isLocal = (raw === '' || raw === '000')
                    self.uploadText = isLocal
                        ? '拉取失败：网络连接失败，请检查 WiFi'
                        : '拉取失败：服务器暂时不可达'
                    self._restoreHint(6000)
                    console.warn('[PS] 公告失败 raw=' + raw.slice(0, 40))
                    return
                }

                let txt = ''
                let annUpd = ''
                let annId = ''
                try {
                    const j = JSON.parse(raw)
                    txt = j.text || ''
                    annUpd = j.updated_at || ''
                    annId = j.updated_at || j.text || ''
                } catch (e) {
                    console.warn('[PS] 公告 JSON 解析失败')
                }

                if (!txt) {
                    this.annDesc = '暂无公告'
                    this.annText = ''
                    this.annTime = ''
                } else {
                    this.annText = txt
                    this.annTime = annUpd
                    const first = txt.split('\n')[0] || ''
                    this.annDesc = first.slice(0, 18) + (first.length > 18 ? '…' : '')
                }
                this.showAnn = true
                console.warn('[PS] 公告 len=' + txt.length + ' upd=' + annUpd)
            } catch (e) {
                if (finished) return
                finished = true
                clearTimeout(guard)
                self.annLoading = false
                self.uploadText = UPLOAD_HINT_DEFAULT
                self.uploadText = '拉取失败：网络连接失败，请检查 WiFi'
                self._restoreHint(6000)
                console.warn('[PS] ann err: ' + e.message)
            }
        },

        async closeAnnouncement() {
            // 关闭时记为已读
            if (this.annIsNew && this.annTime) {
                try {
                    const D = await this.dataDir()
                    await this.writeAtomic(D + '/ann_seen', this.annTime)
                } catch (e) { }
                this.annIsNew = false
            }
            this.showAnn = false
        },

        // 状态行提示 N 毫秒后恢复默认文案
        _restoreHint(ms) {
            const self = this
            setTimeout(function () {
                if (self.uploadText && self.uploadText.indexOf('正在') !== 0) {
                    self.uploadText = UPLOAD_HINT_DEFAULT
                }
            }, ms)
        },

        async doReboot() {
            console.warn('[PS] 重启中...')
            await sh('sync; (sleep 1; reboot) >/dev/null 2>&1 &')
        },

        // 关机：优先官方 safe_powerdown（sync + 优雅终止进程），失败回退 poweroff
        async doPoweroff() {
            console.warn('[PS] 关机中...')
            const hasSafe = String(await sh('command -v safe_powerdown >/dev/null 2>&1 && echo 1 || echo 0')).trim()
            if (hasSafe === '1') {
                await sh('sync; (sleep 1; safe_powerdown nodelay) >/dev/null 2>&1 &')
            } else {
                await sh('sync; (sleep 1; poweroff) >/dev/null 2>&1 &')
            }
        },

        async pickFps(v) {
            const D = await this.dataDir()

            // ① 先尝试热改（X7 Pro 系有 setRenderConfig 路由，切换完全无感）
            const body = '{"key":"max_fps","value":"' + v + '"}'
            const hasSock = await sh('command -v curl >/dev/null 2>&1 && [ -S /var/run/miniapp-dbg.socket ] && echo 1 || echo 0')
            let hot = false
            if (String(hasSock).trim() === '1') {
                const out = await sh("curl -s -m 3 --unix-socket /var/run/miniapp-dbg.socket -X POST -H 'Content-Type: application/json' -d '" + body + "' http://localhost/setRenderConfig")
                const norm = String(out).replace(/\s+/g, '')
                hot = (norm.indexOf('"ret":0') >= 0 || norm.indexOf('ret:0') >= 0)
                console.warn('[PS] pickFps ' + v + ' hot resp=' + out)
            }

            // ② UI 立即更新（以用户意图为准，不等硬件确认）
            this.fps = v
            if (D) await this.writeAtomic(D + '/target_fps', String(v))
            if (this.persistent) await this.writeCfg(v)

            // ③ 热改失败 → 本机不支持，弹窗告知（不做任何危险操作）
            if (!hot) {
                console.warn('[PS] pickFps ' + v + ' 热改不可用（无 setRenderConfig 路由）')
                this.showFpsUnsupported = true
            } else {
                console.warn('[PS] pickFps ' + v + ' applied (hot)')
            }
        },

        /**
         * 无路由设备的帧率生效方式：挂载 cfg + 重启 miniapp
         *   否则 15 秒内累积 6 次会让 runDictPen 触发整机 reboot
         */
        async applyFpsByRestart(v) {
            console.warn('[PS] deprecated: RK3566 removed')
        },

        async writeCfg(fps) {
            const D = await this.dataDir()
            if (!D) return false
            await sh('mkdir -p ' + D)

            const cur = await sh('cat /etc/miniapp/resources/cfg.json 2>/dev/null')
            const curOwn = await sh('cat ' + D + '/cfg.json 2>/dev/null')
            const curBase = await sh('cat ' + D + '/cfg_base.json 2>/dev/null')
            // 优先级：base 模板（原始）> 自己的 cfg > 系统 cfg
            //   绝不能读挂载点，否则会陷入自我依赖
            let base = ''
            if (String(curBase).indexOf('"screen"') >= 0) base = String(curBase)
            else if (String(curOwn).indexOf('"screen"') >= 0) base = String(curOwn)
            else base = String(cur)

            // 若 base 模板缺失，顺手建立（供下次使用）
            if (String(curBase).indexOf('"screen"') < 0 && String(cur).indexOf('"screen"') >= 0) {
                await this.writeAtomic(D + '/cfg_base.json', String(cur))
            }

            function pick(key, dflt) {
                const m = base.match(new RegExp('"' + key + '"\\s*:\\s*"?([-0-9a-zA-Z/._]+)"?'))
                return m ? m[1] : dflt
            }

            const W = pick('width', '936')
            const H = pick('height', '280')
            const XO = pick('xoffset', '0')
            const YO = pick('yoffset', '0')
            const DB = pick('dbuffer', 'true')
            const DIR = pick('direction', '0')
            const TPD = pick('tp_direction', DIR)
            const TPX = pick('tp_xoffset', '0')
            const TPY = pick('tp_yoffset', '0')
            const FB = pick('fb', '/dev/fb0')
            const TP = pick('tp', '/dev/input/event0')
            const MOUSE = pick('mouse', '')

            const cfg = '{\n'
                + '    "screen": {\n'
                + '        "width": ' + W + ',\n'
                + '        "height": ' + H + ',\n'
                + '        "xoffset": ' + XO + ',\n'
                + '        "yoffset": ' + YO + ',\n'
                + '        "dbuffer": ' + DB + ',\n'
                + '        "direction": ' + DIR + ',\n'
                + '        "tp_direction": ' + TPD + ',\n'
                + '        "tp_xoffset": ' + TPX + ',\n'
                + '        "tp_yoffset": ' + TPY + ',\n'
                + '        "fps_max": ' + fps + '\n'
                + '    },\n'
                + '    "device": {\n'
                + '        "fb": "' + FB + '",\n'
                + '        "tp": "' + TP + '",\n'
                + '        "mouse": "' + MOUSE + '"\n'
                + '    },\n'
                + '    "debugger": { "enable": true },\n'
                + '    "crash_report": { "enable": true },\n'
                + '    "filemanager": { "max_cache_size": 4194304, "big_file_size": 524288 },\n'
                + '    "imageloader": { "image_cache_size": 4194304 },\n'
                + '    "linksdk": { "one_type_one_secret_pre_registration": true }\n'
                + '}\n'

            const okW = await this.writeAtomic(D + '/cfg.json', cfg)
            if (!okW) { console.warn('[PS] writeCfg 写文件失败'); return false }

            const chk = await sh('grep -c fps_max ' + D + '/cfg.json 2>/dev/null')
            console.warn('[PS] writeCfg fps=' + fps + ' 校验=' + chk + ' W=' + W + ' H=' + H + ' dir=' + DIR)
            if (parseInt(chk, 10) === 0) return false

            const mounted = parseInt(await sh('grep -c " /etc/miniapp/resources/cfg.json " /proc/mounts'), 10)
            if (mounted > 0) await sh('umount /etc/miniapp/resources/cfg.json 2>/dev/null; true')
            await sh('mount --bind ' + D + '/cfg.json /etc/miniapp/resources/cfg.json 2>/dev/null; true')
            return true
        },

        async hookFile() {
            if (this._H) return this._H
            const r = await sh('for f in /userdisk/skip_re/skip_login.sh /userdata/skip_re/skip_login.sh; do [ -f "$f" ] && echo "$f" && break; done')
            let f = String(r || '').trim()
            if (!f) {
                const hasUd = String(await sh('test -d /userdisk && echo 1 || echo 0')).trim()
                if (hasUd === '1') f = '/userdisk/skip_re/skip_login.sh'
                else {
                    const hasUda = String(await sh('test -d /userdata && echo 1 || echo 0')).trim()
                    f = hasUda === '1' ? '/userdata/skip_re/skip_login.sh' : ''
                }
            }
            this._H = f
            return this._H
        },

        async ensureHookFile(H) {
            if (!H) return false
            const ex = String(await sh('[ -f "' + H + '" ] && echo 1 || echo 0')).trim()
            if (ex === '1') return true
            const dir = H.replace(/\/[^/]+$/, '')
            await sh('mkdir -p "' + dir + '" 2>/dev/null')
            await sh('printf "#!/bin/sh\\n" > "' + H + '" 2>/dev/null')
            await sh('chmod 755 "' + H + '" 2>/dev/null')
            const ok = String(await sh('[ -f "' + H + '" ] && echo 1 || echo 0')).trim()
            console.warn('[PS] ensureHookFile ' + H + ' -> ' + ok)
            return ok === '1'
        },

        async writeBoot(fps) {
            const D = await this.dataDir()
            if (!D) return false
            try {
                const cfgOk = await this.writeCfg(fps)
                if (!cfgOk) { console.warn('[PS] writeCfg failed'); return false }
                await this.writeAtomic(D + '/target_fps', String(fps))

                const L = []
                L.push('#!/bin/sh')
                L.push('# 笔上调度 开机脚本（仅帧率）')
                L.push('D=$(cd "$(dirname "$0")" 2>/dev/null && pwd)')
                L.push('[ -n "$D" ] || exit 0')
                L.push('T=/etc/miniapp/resources/cfg.json')
                L.push('[ -f $D/cfg.json ] && mount --bind $D/cfg.json $T 2>/dev/null')
                L.push('F=$(cat $D/target_fps 2>/dev/null)')
                L.push('[ -z "$F" ] && F=60')
                L.push('n=0')
                L.push('while [ $n -lt 90 ]; do')
                L.push('  R=$(curl -s -m 2 --unix-socket /var/run/miniapp-dbg.socket -X POST -H "Content-Type: application/json" -d "{\\"key\\":\\"max_fps\\",\\"value\\":\\"$F\\"}" http://localhost/setRenderConfig 2>/dev/null)')
                L.push('  echo "$R" | grep -q ret && break')
                L.push('  n=$((n+1))')
                L.push('  sleep 1')
                L.push('done')
                L.push('sleep 2')
                L.push('curl -s -m 2 --unix-socket /var/run/miniapp-dbg.socket -X POST -H "Content-Type: application/json" -d "{\\"key\\":\\"max_fps\\",\\"value\\":\\"$F\\"}" http://localhost/setRenderConfig >/dev/null 2>&1')

                const script = L.join('\n')
                console.warn('[PS] boot script len=' + script.length)

                const NEW = D + '/boot.sh.new'
                await sh('rm -f ' + NEW + '; : > ' + NEW)
                for (let i = 0; i < L.length; i++) {
                    const line = String(L[i]).replace(/'/g, "'\\''")
                    await sh("printf '%s\\n' '" + line + "' >> " + NEW)
                }
                await sh('sed -i "/^PSBOOTEOF$/d" ' + NEW)
                await sh('chmod 755 ' + NEW)

                const chk = await sh('sh -n ' + NEW + ' 2>&1 && echo SYNTAX_OK || echo SYNTAX_FAIL')
                console.warn('[PS] boot.sh ' + chk)
                if (String(chk).indexOf('SYNTAX_OK') < 0) {
                    await sh('rm -f ' + NEW)
                    return false
                }
                await sh('mv -f ' + NEW + ' ' + D + '/boot.sh')
                return true
            } catch (e) {
                console.warn('[PS] writeBoot EXCEPTION: ' + e.message)
                return false
            }
        },

        async togglePersist() {
            const next = !this.persistent
            const H = await this.hookFile()
            console.warn('[PS] togglePersist start, next=' + next)

            if (next) {
                const ok = await this.writeBoot(this.fps)
                console.warn('[PS] writeBoot result=' + ok)
                if (!ok) { this.persistent = false; return }

                const ensured = await this.ensureHookFile(H)
                if (!ensured) { this.persistent = false; return }

                const D = await this.dataDir()
                await sh('chattr -i "' + H + '" 2>/dev/null')
                await sh('sed -i "/^# \\[笔上调度\\]$/,+1d" "' + H + '" 2>/dev/null')
                // 写入前先补一个空行分隔（只在末尾非空时），避免每轮多累积空行
                await sh('[ -n "$(tail -c1 \"' + H + '\")" ] && echo "" >> "' + H + '" || true')
                await sh('printf "# [笔上调度]\\n[ -x ' + D + '/boot.sh ] && ' + D + '/boot.sh &\\n" >> "' + H + '"')
                await sh('chattr +i "' + H + '" 2>/dev/null')

                const verify = parseInt(await sh('grep -c "' + D + '/boot.sh" "' + H + '" 2>/dev/null'), 10) || 0
                console.warn('[PS] hook verify count=' + verify)
                if (verify === 0) { this.persistent = false; return }
            } else {
                await sh('chattr -i "' + H + '" 2>/dev/null')
                await sh('sed -i "/^# \\[笔上调度\\]$/,+1d" "' + H + '" 2>/dev/null')
                await sh('chattr +i "' + H + '" 2>/dev/null')
            }
            this.persistent = next
            console.warn('[PS] persist=' + next)
        },

        async revertAll() {
            const D = await this.dataDir()
            await sh("curl -s -m 3 --unix-socket /var/run/miniapp-dbg.socket -X POST -H 'Content-Type: application/json' -d '{\"key\":\"max_fps\",\"value\":\"30\"}' http://localhost/setRenderConfig 2>/dev/null")
            await sh('umount /etc/miniapp/resources/cfg.json 2>/dev/null; true')
            const H = await this.hookFile()
            if (H) {
                await sh('chattr -i "' + H + '" 2>/dev/null')
                await sh('sed -i "/^# \\[笔上调度\\]$/,+1d" "' + H + '" 2>/dev/null')
                await sh('chattr +i "' + H + '" 2>/dev/null')
            }
            if (D) await sh('rm -f ' + D + '/target_fps ' + D + '/cfg.json ' + D + '/boot.sh')
            this.persistent = false
            this.fps = 30
            await this.refresh()
            console.warn('[PS] revert done')
        },

        async refresh() {
            await this.readCores()
            await this.readBattery()
            await this.readEffectiveFps()
            await this.readPersistent()
            await this.readLogSize()
        },

        async refreshFast() {
            try {
                const raw = await sh(
                    'for c in 0 1 2 3 4 5 6 7; do f=/sys/devices/system/cpu/cpu$c/cpufreq/scaling_cur_freq; ' +
                    '[ -f $f ] && cat $f; done | tr "\\n" " "; ' +
                    'echo; echo "BAT:"$(cat /sys/class/power_supply/battery/capacity 2>/dev/null)'
                )
                const lines = String(raw).split('\n')
                const freqs = String(lines[0] || '').trim().split(/\s+/)
                    .map(function (x) { return parseInt(x, 10) || 0 })
                    .filter(function (x) { return x > 0 })
                if (freqs.length > 0) {
                    this.cores = freqs.slice(0, 8)
                    this.coreCount = freqs.length
                    this.cpuFreq = freqs[0]
                }
                for (let i = 1; i < lines.length; i++) {
                    const ln = String(lines[i]).trim()
                    if (ln.indexOf('BAT:') === 0) {
                        const c = parseInt(ln.slice(4), 10)
                        if (!isNaN(c)) this.battery.capacity = c
                    }
                }
            } catch (e) { /* silent */ }
        },
    },
    async mounted() {
        try {
            const cfgRaw = await sh('cat /etc/miniapp/resources/cfg.json')
            // 精确解析 screen 段：正则取第一个 width 会读错
            //   （cfg 里可能有 browser/imageCache 等含 width 的段排前面）
            let mw = null, mh = null
            try {
                const conf = JSON.parse(String(cfgRaw))
                if (conf && conf.screen) {
                    mw = [null, String(conf.screen.width)]
                    mh = [null, String(conf.screen.height)]
                    // 同时取旋转方向
                    this.screenDir = parseInt(conf.screen.direction, 10) || 0
                }
            } catch (e) {
                console.warn('[PS] cfg JSON 解析失败，回退正则')
            }
            if (!mw || !mh) {
                // 回退：限定在 screen 段内匹配
                const seg = String(cfgRaw).match(/"screen"\s*:\s*\{[^}]*\}/)
                if (seg) {
                    mw = seg[0].match(/"width"\s*:\s*([0-9]+)/)
                    mh = seg[0].match(/"height"\s*:\s*([0-9]+)/)
                }
            }
            if (mw && mh) {
                this.sw = parseInt(mw[1], 10)
                this.sh = parseInt(mh[1], 10)
                console.warn('[PS] screen=' + this.sw + 'x' + this.sh)
            }
            // 物理屏真实尺寸（DRM connector modes）—— 方向判断的真实依据
            try {
                const drmMode = await sh('cat /sys/class/drm/card0-DSI-1/modes 2>/dev/null | head -1')
                const pm = String(drmMode).match(/(\d+)x(\d+)/)
                if (pm) {
                    this.physW = parseInt(pm[1], 10) || 0
                    this.physH = parseInt(pm[2], 10) || 0
                    console.warn('[PS] phys=' + this.physW + 'x' + this.physH)
                }
            } catch (e) {}
        } catch (e) {
            console.warn('[PS] screen err')
        }

        // 初始化系统输入法（文档：mounted 时注册监听）
        try {
            const gmod = require('global')
            const GM = gmod.Global
            this._gm = new GM()
            const self3 = this
            this._imeHandler = function (uuid, jsonData) {
                if (uuid !== self3._imeUuid) return
                try {
                    const r = JSON.parse(jsonData)
                    if (r.editConfirmed) {
                        self3.suppText = String(r.text || '').slice(0, 200)
                    }
                } catch (e) { }
                // 按文档：在处理完结果后关闭，且不能在回调内同步关
                const u = self3._imeUuid
                self3._imeUuid = ''
                setTimeout(function () {
                    try { if (u && self3._gm.closeTextEdit) self3._gm.closeTextEdit(u) } catch (e) { }
                }, 50)
            }
            if (this._gm.textEditFinished && this._gm.textEditFinished.on) {
                this._gm.textEditFinished.on(this._imeHandler)
            }
            console.warn('[PS] IME 已初始化')
        } catch (e) { console.warn('[PS] IME init err: ' + String(e.message || e).slice(0, 60)) }

        // 探测 global 模块（输入法）
        try {
            const g = require('global')
            console.warn('[PS] global keys=' + (g ? Object.keys(g).join(',') : 'null'))
            const G = g && (g.Global || g.default)
            console.warn('[PS] Global type=' + typeof G)
            if (G) {
                const p = Object.getOwnPropertyNames(G.prototype || {})
                console.warn('[PS] Global proto=' + p.join(','))
                // 试实例化
                try {
                    const inst = new G()
                    const ip = Object.getOwnPropertyNames(inst)
                    console.warn('[PS] Global inst=' + ip.join(','))
                    console.warn('[PS] has startTextEdit=' + (typeof inst.startTextEdit))
                } catch (e) { console.warn('[PS] new Global err: ' + String(e.message||e).slice(0,60)) }
            }
        } catch (e) { console.warn('[PS] require(global) ERR: ' + String(e.message || e).slice(0,80)) }

        await this.readLayoutMode()
        await this.refresh()
        console.warn('[PS] DIR sw=' + this.sw + ' sh=' + this.sh + ' mode=' + this.layoutMode + ' portrait=' + this.isPortrait)
        console.warn('[PS] STATE cores=' + this.cores.join(',') + ' fps=' + this.fps +
            ' persist=' + this.persistent + ' bat=' + this.battery.capacity + '%')

        // 1.0.4：静默检查新公告（不阻塞界面，延迟 2 秒避免和启动抢资源）
        const selfAnn = this
        setTimeout(function () { selfAnn.checkNewAnnouncement() }, 1000)

        if (!this._timer) {
            const self = this
            this._timer = setInterval(function () {
                try {
                    if (typeof self.refreshFast === 'function') self.refreshFast()
                } catch (e) { /* silent */ }
            }, 2000)
        }
    },
    beforeDestroy() {
        if (this._timer) { clearInterval(this._timer); this._timer = null }
        console.warn('[PS] timer cleared')
    },
    unmounted() {
        if (this._timer) { clearInterval(this._timer); this._timer = null }
    },
}
</script>
