# PenLog 完整公开诊断候选（尚未部署）

官方服务保持 https://log.676767767.xyz。域名、公开 IP 和 About 保留；仅凭据与私密信息不进入公开版本。此目录基于实际服务实现，仓库原 server/ 不作替换。

POST /api/upload-public 接受现有 collectInfo() detailed-v2 完整报告，Content-Type: application/json，无需任何签名、签名时间戳或客户端密钥。响应保持 {"ok":true,"id":"..."}。不需要字段投影，也不枚举已知板型；未知板型首次上传可保留完整适配诊断。客户端已有技术输出脱敏继续执行。

顶层允许 hardware、engine、app、shell、system、fps 六组映射，加 diagnostics 映射、client_time 和可选 user_note。app、hardware、client_time 必须存在；其余组可以缺省，以便采集失败时仍可提交已有信息。出现的组必须是对象。app.version 是三段数字版本（每段 1–3 位），client_time 是带时区的有效 ISO 日期时间，兼容 Date.toISOString()。未知组外顶层字段拒绝，组内支持扩展技术字段和嵌套对象、数组、字符串、有限数值、布尔与 null。

示例（实际请求可直接包含全部 detailed-v2 字段）：

```json
{"hardware":{"board":"FUTURE_Atlas9_V4","vrefresh":60},"app":{"version":"1.0.8"},"engine":{"drm_state_raw":"bounded technical output","falcon_paths":["/usr/lib/libfalcon.so"]},"diagnostics":{"profile":"detailed-v2","missing_groups":[]},"client_time":"2026-12-14T12:00:00.000Z","user_note":"未知机型首次提交，补充适配体验。"}
```

服务器不删字段、不截断内容：符合预算的完整技术字段、原始有界输出、列表、ISO 时间与备注原样存入 data。board 允许任意未知型号字符串（最多 128 字符）或 null，不依赖现网型号映射。user_note 可省略，存在时必须是最多 200 个 Unicode 码点的字符串，可为空；保留用户自愿填写和确认发送的流程。备注提示建议使用："补充说明为自愿填写，请勿填写姓名、联系方式、账号、设备序列号或其他隐私信息。" 此提示不代替原有上传确认。

实现预算由 public_upload.py 定义：根对象深度为 0，最大深度 8；每映射最多 128 键，累计最多 1024 键，总节点最多 4096；每数组最多 256 项；通用字符串最多 12288 个 Unicode 码点；键名匹配 [A-Za-z][A-Za-z0-9_]{0,63}；数值绝对值不超过 10^15 且必须有限。重复键、非法 UTF-8、孤立代理码点、NaN/Infinity 与超预算请求拒绝。专用凭据和标识字段名在任意深度拒绝，忽略大小写和下划线，例如 serial_number、MAC_Address、IMEI、password、upload_secret、api_key、access_token、authorization、cookie。完整名单见 BLOCKED_KEYS；不通过已知板型白名单过滤技术诊断。

HTTP 请求体最大 256 KiB（262144 字节），读取前检查；必须只有一个合法 Content-Length，不支持 Transfer-Encoding；读取超时 10 秒。400 无效请求，413 过大，415 Content-Type 错误，429 频繁，408 读取超时，503 存储失败。与旧 /api/upload 共享现有每 IP 每小时 10 次配额，失败请求也计入，重启按既有行为清空。

旧 /api/upload 原始字节 HMAC、签名时间戳、结构、返回值和全部管理/公告代码原样保留。新记录与原管理员列表/详情兼容，服务器额外写 source=public-unverified 与 authenticated=false，不记录 IP；公开编号独立于旧编号。版本和未知板型都只是上报内容，不是客户端身份凭据。

分发包中的共享密钥无法保密，公开入口不宣称认证来源。大小、结构预算、显式敏感字段名阻断和限流限制普通滥用；保留备注及原始技术文本意味着无法承诺服务端鉴别所有隐私内容，也无法阻止恶意隐写或分布式伪造。客户端继续脱敏，用户保留自愿备注与发送确认。

离线验证：

```sh
cd server-public
python3 test_public.py
# 还可指定受保护的最小补丁快照；路径由操作者本地提供：
PENLOG_TEST_SERVER="$PRIVATE_PATCHED_SERVER" python3 test_public.py
```

测试只访问回环随机端口，使用 evidence/synthetic.json 的合成诊断，不复制真实日志或凭据。完整合成报告加 FUTURE_Atlas9_V4 和备注执行逐值往返校验。

公开 server.py 将旧签名兼容密钥从环境 PENLOG_SECRET 加载；该环境是兼容旧服务所需，公开上传分支本身不使用其值。生产最小补丁保留原有配置加载方式，不轮换、不导出密钥。上线顺序与备份回滚见 MIGRATION.md；仍需用户确认，本次仅本地修改候选。
