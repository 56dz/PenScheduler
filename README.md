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

## 完整源码构建

当前工作分支包含项目自己的 GPL 原生模块 `native/penscheduler.c`。只使用官方 MIT QuickJS 接口头，原许可不明的 Bridge 不参与构建。默认构建完整 AMR；不需要私人 `.so`、上传密钥或旧源码归档。

`pull_request`、main 推送和手动触发运行同一套 GitHub Actions。工作流从公开源码编译目标原生库、固定版本 qjsc、页面与完整 AMR，并上传 AMR 和 SHA256SUMS Artifact。PR 的构建不使用生产凭据、部署权限或自动发布权限。

**新原生模块目前已通过官方 QuickJS 宿主测试，真实 Falcon 加载与正式设备验收待完成。** 在设备验收通过前，Actions 产物应按构建候选对待，不能仅凭 CI 成功宣称已可上架。

历史版本恢复情况见 [docs/HISTORY.md](docs/HISTORY.md)。

## 使用与历史版本

每个已找回的版本使用独立 Release 和脱敏源码附件，见 [Releases](https://github.com/VFearIE/PenScheduler/releases)。请阅读对应版本的发布说明，历史版本可能包含已撤销的适配方案。不要将带下划线版本号的 CLI 中间包作为完整安装包。

## 构建

详见 [docs/BUILD.md](docs/BUILD.md)。推荐 Node.js 22、Python 3.12、pnpm 10。Falcon 的编译链和原生模块有运行时约束；浏览器预览不能替代真机验证。

```sh
pnpm install --frozen-lockfile
python3 tools/quickjs.py --qjsc
QJSC_PATH="$PWD/.build/quickjs/qjsc" python3 tools/prepare_cli.py
pnpm test
sh build.sh
```

正式公开服务域名、IP 回退与关于页保持原设计。客户端不包含服务器密钥；诊断请求改用 `/api/upload-public`。对应的追加式服务端补丁位于 `server-public/`，保留原签名接口并接受完整有界诊断、未知机型和可选备注。**生产入口尚未部署，需要维护者批准并完成联调。** 公告仍使用原公开路径。

如需使用自己的 HTTPS 服务，可用 `config.local.json` 或 `PENSCHEDULER_CONFIG` 覆盖 origin。不要在构建配置中放账户凭据。

## 源码结构

```text
view/               页面模板、行为片段和私有恢复脚本
src/lib/report.js   详细诊断与双档采样
native/             项目 GPL 原生模块及官方 MIT 接口头
server-public/      兼容既有生产接口的追加式公开上报候选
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
