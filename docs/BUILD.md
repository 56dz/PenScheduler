# 完整 AMR 构建

1. 使用 Linux、Node 22、Python 3.12、pnpm 10.12.4、C 编译工具和 Zig 0.13.0。
2. `pnpm install --frozen-lockfile`。
3. `python3 tools/quickjs.py --qjsc` 从固定 SHA256 的官方 QuickJS 2020-07-05 源码构建无 BIGNUM qjsc。
4. `QJSC_PATH="$PWD/.build/quickjs/qjsc" python3 tools/prepare_cli.py`。
5. `python3 tools/quickjs.py` 运行官方 QuickJS 原生模块测试。
6. `sh build.sh`：构建 GPL 原生模块、UI 字节码和完整包 `8001910000000099.1.0.8.amr`。

默认目标是 AArch64 Linux/glibc 2.17。Zig 版本和 CI 下载校验见 `.github/workflows/check.yml`。需要自行指定工具链时，可使用兼容 glibc 2.17 的 `AARCH64_CC`，构建器会拒绝更高符号依赖。

PR 不需要任何维护者密钥。GitHub Actions 会上传完整 AMR 与 SHA256SUMS，包内原生库及三个字节码文件都列入 manifest cert。下载 Artifact 后应选择带点号版本的完整 AMR，不要安装带下划线的中间包。

## 回归

```sh
node tests/page.cjs
node tests/race.cjs
node tests/report.mjs
node tests/profiles.mjs
python3 -B tests/hold.py
node tests/deadline.mjs
mkdir -p evidence
node tests/upload.mjs --fixture
python3 -B tests/full_contract.py
(cd server-public && python3 -B test_public.py)
```

默认公开域名与关于页保留，生产新上传入口需按 `server-public/MIGRATION.md` 审阅、批准并部署。旧签名客户端不需要更换密钥。正式 Release 应绑定通过构建和设备验收的提交及对应 AMR；不可把未真机验证的候选称为商店正式件。
