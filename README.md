# 笔上调度 · PenScheduler

面向有道词典笔 Falcon / miniapp 运行环境的帧率工具。当前 `main` 为 **1.0.8 界面修订版**，项目代码使用 **GPL-3.0-or-later**，完整协议见 [LICENSE](LICENSE)。

## 功能

- 六档目标帧率：60、48、45、30、20、10 FPS。
- 点选即时更新界面；后台合并 240ms 内的操作，相邻手动请求至少间隔 1.2 秒。迟到回执不会覆盖最新选择。
- 用户开启保持后，应用私有助手识别桌面进程更换并重新请求保存的档位。助手使用单实例文件锁，关闭保持后退出。
- CPU 与电池状态监控、横竖布局选择、公告和用户确认后的诊断上传。
- 两档负载采样。结果显示红绿状态条；不可用弹窗可以直接进入上传流程。

**大字显示目标档位，负载比不是实时 FPS。** 接口返回成功仅说明接受请求。系统或第三方原生模块仍可能导致桌面重载，本工具不修改系统库或其他应用来处理这些问题。

## 设备范围

| 板型 / 系列 | 状态 |
|---|---|
| 已有 RK3562 Y02、Y02-1、Y07、Orange | 历史日志存在有效响应；实体回归以 X7 Pro 为主 |
| RK3562 Y16 | 有有效上报样本，覆盖有限 |
| RK3562_Melon_V0 / X6P | 待适配。存在 Falcon 与 Wayland，但当前固件不提供本项目使用的热调帧路由 |
| Cherry-3566_V0 / X3S | 停止帧率支持和分发 |
| Almond_V0 / P5 | 停止帧率支持和分发 |

X3S 与 P5 的关键调帧架构一致：RK3566、Linux 4.19、Wayland/Weston、缺少当前运行时控制接口。不能只凭芯片或一条好评判断支持。分发规则见 [distribution.json](distribution.json)。

## 原生依赖边界

**本仓库不再分发现用 Bridge 原生库。** 其确切来源与许可尚未确认。GPL 适用于本项目及已确认上游代码，不会自动赋予第三方二进制再分发权。默认构建只生成页面字节码；不能单独作为完整可运行 AMR 安装。自行合法取得兼容 Bridge 后可设置 `BRIDGE_SO` 在本地打包。见 [NOTICE.md](NOTICE.md)。

历史版本恢复情况见 [docs/HISTORY.md](docs/HISTORY.md)。

## 使用与历史版本

每个已找回的版本使用独立 Release 和脱敏源码附件，见 [Releases](https://github.com/VFearIE/PenScheduler/releases)。请阅读对应版本的发布说明，历史版本可能包含已撤销的适配方案。不要将带下划线版本号的 CLI 中间包作为完整安装包。

## 构建

详见 [docs/BUILD.md](docs/BUILD.md)。推荐 Node.js 22、Python 3.12、pnpm 10。Falcon 的编译链和原生 Bridge 有运行时约束；浏览器预览不能替代真机验证。

```sh
pnpm install --frozen-lockfile
python3 tools/prepare_cli.py
pnpm test
sh build.sh
```

默认构建不包含维护者的日志服务地址、签名配置或 IP 回退。需要自行部署诊断服务时，复制 `config.example.json` 为被忽略的 `config.local.json`，填写自己的 HTTPS 服务和签名参数；也可用 `PENSCHEDULER_CONFIG` 指定文件。未配置时公告和网络上报不发出请求，其他功能保留。**客户端内置的共享签名参数不能被视为可靠的客户端身份认证。** 服务端需要独立限流和安全配置。

## 源码结构

```text
view/               页面模板、行为片段和私有恢复脚本
src/lib/report.js   详细诊断、签名及双档采样
src/base-page.js    Falcon 页面生命周期
server/             可独立部署的标准库服务端候选与管理页面
tools/    构建准备、页面组装、包完整性检查
tests/             模拟回调、上传、重载恢复、布局及超时测试
```

页面行为按构建顺序组合到同一个 Vue 作用域，保留 Bridge 对页面上下文的绑定。`src/pages/index/index.vue` 是生成文件，修改 `view/` 后重新组装。

## 隐私与公开构建

仓库不包含用户日志、崩溃内存转储、账号凭据、设备序列号、设备 MAC、内网 IP、私有备份或个人备注。合成测试数据使用示例值。公开源码对私人构建配置作了替换，不能用私人发行包的校验值校验公开构建。

## 许可与致谢

项目继承的上游文件保留原作者版权头。第三方依赖遵守其各自许可证，不因本项目使用 GPL 而改变许可。来源与原生组件说明见 [NOTICE.md](NOTICE.md)。

维护者：VFearIE。问题反馈请使用本仓库 Issues。
