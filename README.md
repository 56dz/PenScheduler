# 笔上调度 · PenScheduler

有道词典笔 Falcon / miniapp 帧率工具。`main` 为已验收的 **1.0.8 正式主线**。项目原创代码使用 **GPL-3.0-or-later**；上游版权和第三方组件说明见 [NOTICE.md](NOTICE.md)。

## 下载与安装

前往 [Releases](https://github.com/VFearIE/PenScheduler/releases/latest)，下载 `PenScheduler-1.0.8.amr`，通过支持的 miniapp 安装器安装。附件 SHA256SUMS 用于校验下载。不要安装下划线版本的 CLI 中间包。

## 功能

- 60、48、45、30、20、10 六档目标帧率。
- 点选立即反馈；后台 240ms 合并及 1.2 秒最小提交间隔，旧回执不覆盖新选择。
- 用户开启保持后识别桌面进程更换，自动补发保存的档位。
- CPU、电池监控，横竖屏布局，详细适配诊断与双档负载比。
- 大号红绿检测结论，不可用弹窗可直接上传运行日志。

大字表示目标档位，负载比是调节响应的间接指标，不是实时 FPS。保持助手只在用户启用后运行，不修改系统库或其他应用。

## 机型

已有有效日志覆盖 RK3562 Y02、Y02-1、Y07、Orange；Y16 仅有有限样本。实体回归以 X7 Pro 为主。X6P / `RK3562_Melon_V0` 已完成真机适配（通过原生模块 `libjsapi_fpsctl.so` 调节 `greenui::Choreographer` 帧间隔，配合 `cfg.json` bind-mount 实现重载保持）。X3S / `Cherry-3566_V0`、P5 / `Almond_V0` 停止帧率支持和分发。规则见 [distribution.json](distribution.json)。

## 社区 PR 与正式构建

欢迎提交 PR。每个 PR 和 main 推送都运行 [GitHub Actions](https://github.com/VFearIE/PenScheduler/actions)，使用锁定依赖和固定版本 QuickJS 编译完整 AMR，生成可下载 Artifact。无需维护者密钥、本地参数或构建后的人工补包。

PR 合并后，main 的产物采用正式版同样的代码、服务配置、原生库和打包流程。上架仍需遵守商店自身的审核、版本与机型要求。推送 `v<package.json版本>` 标签会自动把 AMR 和校验文件附加到对应 Release。

```sh
pnpm install --frozen-lockfile
python3 tools/quickjs.py --qjsc
QJSC_PATH="$PWD/.build/quickjs/qjsc" python3 tools/prepare_cli.py
sh build.sh
```

完整说明见 [docs/BUILD.md](docs/BUILD.md)。

## 主线与研究分支

主线沿用已过审、已验收的 `bridge` 集成。自研原生模块和无客户端密钥上报方案保存在 [`development/own-native-module`](https://github.com/VFearIE/PenScheduler/tree/development/own-native-module)，属于尚未完成真机验收的独立研究，不参与 main 正式构建，也未部署到生产服务器。

## 公开内容

正式版关于页、公开服务域名、IP 回退和客户端内置的协议签名参数保留。该参数在任何发行 AMR 中均可提取，不作为可靠的客户端身份凭据。GitHub Token、后台管理口令、SSH 私钥、用户原始日志、崩溃转储、个人账号和私人备注不入库。

历史恢复情况见 [docs/HISTORY.md](docs/HISTORY.md)。维护者：VFearIE；欢迎通过 Issues 反馈。
