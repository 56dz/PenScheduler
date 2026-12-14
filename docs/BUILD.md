# 构建与验证

## 默认配置

公开构建保留 1.0.8 的页面和调帧行为。日志服务、公告和上传签名默认留空。不要把配置、原始设备日志和生成页面提交到 Git。

1. 安装 Node.js 22、Python 3.12、pnpm 10、系统 `sh`、`zip` / `unzip`。
2. `pnpm install --frozen-lockfile`。
3. `python3 tools/prepare_cli.py` 为 aiot-vue-cli 1.0.32 适配 Vue 3。
4. `pnpm test`，以及 `python3 -B tests/hold.py`、`node tests/profiles.mjs`、`node tests/deadline.mjs`。
5. `sh build.sh` 默认只生成页面字节码中间包。它缺原生能力，**不能作为完整 AMR 安装**。
6. 如已自行合法取得兼容原生库，使用 `BRIDGE_SO=/absolute/path/libjsapi_bridge.so sh build.sh` 在本地补全，完整产物为 `8001910000000099.1.0.8.amr`。此二进制没有随公开仓库或 Release 分发。

`tools/package.py` 校验版本、图标、三个 QuickJS 字节码文件及 ARM64 原生库，重新生成并读回 manifest cert。不应把文本 JS 改名 `.js.bin` 冒充字节码。

## ARM64 主机

CLI 通常带 x86-64 的 QuickJS 编译器。在 ARM64 上需要提供 **QuickJS 2020-07-05，不带 CONFIG_BIGNUM** 的本机 `qjsc`。以 `QJSC_PATH=/path/to/qjsc python3 tools/prepare_cli.py` 指定。不要把其他版本编译器混入，设备要求字节码首字节为 `01`。

如需本机编译 qjsc，从 Bellard 官方 QuickJS 2020-07-05 源码开始，在其目录执行：

```sh
cc -O2 -D_GNU_SOURCE -DCONFIG_VERSION=\"2020-07-05\" \
  -o qjsc qjsc.c quickjs.c libregexp.c libunicode.c cutils.c quickjs-libc.c \
  -lm -ldl -lpthread
```

编译器来源为 https://bellard.org/quickjs/ 。缺少头文件或 C 编译环境时先准备系统工具链。

## 日志服务

维护者可复制 `config.example.json` 为 `config.local.json`，填入自己的 HTTPS origin 与上传签名参数。构建时配置会嵌入客户端，无法作为秘密的客户端身份认证。网络服务未配置时，操作会明确提示未配置。

服务端候选位于 `server/`，仅使用 Python 标准库。通过环境变量注入服务配置，禁止使用生产口令进行测试。服务端候选与最初私人服务的生产版本可能不同，部署前自行评估代理、配额与数据存储。

## 复验

```sh
node tests/race.cjs
node tests/page.cjs
node tests/report.mjs
node tests/profiles.mjs
python3 -B tests/hold.py
node tests/deadline.mjs
mkdir -p evidence
node tests/upload.mjs --fixture
python3 -B tests/full_contract.py
(cd server && python3 -B -m unittest test_server && node test_admin.js)
```

测试使用合成数据及临时目录，不要求连接设备。应用的系统接口及真实屏幕效果仍需对应设备验收。不要为验证恢复而主动制造桌面崩溃。
