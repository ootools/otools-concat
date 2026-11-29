# v0.1.1 三平台发布验证

日期：2026-11-25。发行提交 `38b4abd7d69ec2590e0cf61a97d48eb29a9d8543`，标签 `plugin-otools-concat-v0.1.1`。

[全绿 CI](https://github.com/ootools/otools-concat/actions/runs/45568511354) · [Release](https://github.com/ootools/otools-concat/releases/tag/plugin-otools-concat-v0.1.1)

| 平台 | 原生验证环境 | 结果 |
| --- | --- | --- |
| Windows x64 | windows-2022 | 运行时隔离目录运行、原始服务冒烟、解压正式包冒烟通过 |
| Linux x64 | ubuntu-22.04 | 同上，通过 |
| macOS arm64 | macos-15 | 运行时签名/系统依赖/源码哈希验证、原始服务与解压包冒烟通过；CI 包另下载到本机复验 |

每个平台 CI 均通过 33 项脚本测试、18 项核心逻辑测试、类型检查与前端构建；Unix 另通过 2 项 Rust 权限恢复测试。发布回读发现旧合包 URL 残留，发布脚本新增明确清空逻辑与回归测试后，脚本测试为 34/34；该修改仅影响市场元数据，不修改已发布二进制或标签。

真实服务冒烟覆盖：stdio 握手、中文/空格路径、工程保存/覆盖/读取、两个带音轨视频的探针、缩略图、QOI 覆盖层、滤镜拼接渲染、输出编码和时长。每个平台的解压包均导出 2.00 秒 H.264/AAC MP4。解压模拟宿主：资源文件为 0644，仅 sidecar 预先有执行权限，由 sidecar 修复包内媒体工具权限。

关键修复：MinGW make 使用 .exe 目标；Windows 系统 DLL 检查识别 AVICAP32/PSAPI；打包等待运行时校验；每个平台独立包；不填写不存在的架构 URL；清空旧版单合包回退地址。

## 公开分发校验

三个包均从公开 Release URL 完整下载并逐字节比较 CI 原件；ZIP CRC、包内 manifest、运行时所有已记录文件 SHA256、PE/ELF/Mach-O 架构及平台隔离检查通过。GitHub 资产摘要与本地相同。

- `macos`：36,819,094 字节；SHA256 `a651f0bf1249f68385cfa4bf520872a04ef9a0557ac23fc15d42ae0596da47ef`。
- `windows`：37,633,363 字节；SHA256 `1492a23aa136e6b71ec49ac6bcc6101250a1ba7e6a40e1d67356b0f8173f4a95`。
- `linux`：36,969,037 字节；SHA256 `22e04ccab8cbcd870e3f41e7197e992c0725b988dcdcc7bdcaeb7343e7c2b7ef`。

市场发布接口返回 `code=200` / `插件更新成功`。公开列表回读为 `0.1.1`、`packageMode=1`，三个操作系统支持标志均为 1，三个 URL 指向本次 Release，`packageUrl` 及未发布架构 URL 为空。

## 限制

本次验证是原生 CI 的服务/媒体/解压包流程，没有在 Windows/Linux/macOS 宿主 GUI 上逐界面人工验收。Windows 10+、Linux glibc 2.35+、macOS 12+ 是目标兼容基线，未在每个最低版本系统实机逐一验收。Intel Mac、Windows ARM、Linux ARM 不在此次发布矩阵。八语种键和占位符检查通过，但不替代逐语种视觉审校。

---

# v0.1.0 发布验证

验证日期：2026-11-25；平台：macOS arm64。

## 结果

- `npm test`：25/25 通过，包含八语种键集合、顺序、非空文本和占位符一致性检查。
- `npm run test:src`：18/18 通过，覆盖时间线操作、渲染计划与 QOI 编解码。
- `npm run build`：TypeScript / Vue 类型检查与 Vite 构建通过。Vite 提示 dialog shim 同时静态与动态引入，不影响产物。
- `cargo test --locked --manifest-path service/Cargo.toml`：编译通过；Rust 当前没有单元测试，服务行为由下述冒烟检查覆盖。
- `cargo build --locked --release --manifest-path service/Cargo.toml`：通过；产物与 `bin/concatd-macos` 字节相同。
- `npm run smoke`：sidecar 握手、两段视频探针、缩略图、QOI 覆盖层上传、滤镜拼接渲染及输出检查通过；成片 2.00 秒，H.264 视频 + AAC 音频。
- `node scripts/verify-media-runtime.mjs`：运行时源码锁、归档 SHA256、许可、arm64 Mach-O、最低 macOS 12、签名和仅系统动态库校验通过；复制到隔离目录、限制 PATH 后的媒体操作通过。
- `node scripts/pack-plugin.mjs --platforms macos` 和 `node scripts/verify-plugin.mjs`：正式单合包生成并通过校验（ZIP CRC、manifest、哈希、宿主桥、sidecar、FFmpeg 与平台支持标志）。

## 多语言补齐

原生导入、打开工程、保存工程、导出对话框的标题和文件分类改为读取当前翻译字典。中文、英文、日文、韩文、德文、俄文、西班牙文、阿拉伯文均已补齐，宿主切换语言后再次打开对话框会读取新语言。媒体服务能力缺失提示也复用翻译文案。

语言资源校验和类型检查不能替代八种语言的逐界面人工审校。本轮未进行宿主 GUI 安装及逐语种视觉验收。

## 版本范围

v0.1.0 仅提供 macOS Apple Silicon 资产，单合包 `packageMode=0`，市场标志为 `supportMacos=true`、`supportWindows=false`、`supportLinux=false`。尚未验证或提供 Intel Mac、Windows、Linux 产物。

实现范围与后续转场、关键帧及自动字幕计划见 `SPEC.md` 和 `../UPSTREAM.md`。

## 发布记录

- 发行提交：`1dca521f3b4663a6cf768ecbfad23837d5fec42c`。
- 标签：`plugin-otools-concat-v0.1.0`，与发行提交一致。
- [GitHub Release](https://github.com/ootools/otools-concat/releases/tag/plugin-otools-concat-v0.1.0)：公开正式版本（非草稿、非预发布），附 `.oplg`、`SHA256SUMS`、manifest 和 logo。
- `.oplg` 大小：37,092,174 字节；SHA256：`5906da8da12b69d3b533bf7cb51e0712ce6dd68dbe1a61371b1ad4ca5a296310`，与 GitHub 资产摘要相同。
- 已经公开下载 URL 完整下载 `.oplg` 并逐字节比对本地产物，SHA256 相同；图标 URL 内容也与仓库一致。本机 GitHub 直连不稳定，下载核验使用系统已配置的 HTTP 代理。
- 市场发布接口返回 `code=200` / `插件创建成功`；公开 `/api/v1/otools/plugin/lists` 回读确认 `otools-concat` / `0.1.0` / `packageMode=0` 和平台标志正确。
- 后续发布所需 `release` environment、`XYCLOUD_PAT` secret 与 `OTOOLS_PUBLISH_MARKET=true` 已配置。

# v0.1.1 安装后 WebView 导入回归（2026-11-26）

用户在已安装的 v0.1.1 中点击导入时，前端把 `Window.fetch` 作为对象方法保存，macOS WKWebView 因 receiver 不再是 `Window` 而拒绝调用，错误最终显示为“媒体服务不可用”。连接失败时原实现还会保留不可用客户端。

本地修复：

- `ConcatdClient` 默认 transport 改为 `globalThis.fetch.bind(globalThis)`，保留 WebKit 所需的 receiver。
- 连接只在健康检查成功后发布；健康检查失败会释放 sidecar，并清空前端客户端引用。
- 错误状态提供多语言 Retry 操作；媒体服务错误统一使用现有八语种文案。
- MediaLibrary、Timeline、PreviewPlayer 的图片/视频/音频元素显式启用 anonymous CORS，确保 loopback 媒体 URL 带 Origin 头。

验证：

- `npm test`：42/42 通过（含 WebKit receiver、失败清理、媒体元素 CORS 和八语种一致性回归）。
- `npm run test:src`：18/18 通过。
- `npm run build`：类型检查和 Vite 构建通过。
- `npm run smoke`：concatd 握手、工程读写、探针、缩略图、QOI 文字覆盖层和 H.264/AAC 导出通过。
- `npm run smoke:webview`：原生 macOS WKWebView 中完成健康检查、视频探针和中文/空格工程读写；验证 origin 为 `otools-plugin://localhost`。

该修复尚未自动创建新 Release 或更新市场版本；发布前仍需按插件仓的正常流程重新打包并进行三平台原生验证。

---

# 2026-11-29 Review 回归修复（本地，未发布）

针对 review 中的两个 P2：启动期 host file-open/drop 导入丢失，以及 `smoke-webview --root` 误测工作区源码。

## 修复范围

- `connectService()` 的并发调用共享同一个连接尝试；`importPaths()` 克隆并串行处理批次，绑定到收到该批次时的健康检查结果。失败尝试的导入不会借用后续 Retry 的客户端。
- 健康检查成功前不公开客户端；失败时清理连接、以现有多语言“媒体服务不可用”文案结束等待，之后可以显式重试并重新选择素材。忙碌状态持续到所有已排队批次结束。
- 客户端使用 `shallowRef` 保存原始实例，避免 Vue 深层代理改变类实例身份和返回类型。没有新增或改写八语种用户文案。
- `smoke-webview --root` 从所选包加载 `dist/index.html` 和真实 JavaScript/CSS assets，不再转译 `src/host/service.ts` 代替目标产物；旧 `--client-source` 替代入口已移除，源码 transport 回归仍由 `scripts/service-client.test.mjs` 覆盖。
- WKWebView 使用测试专用 SDK host bridge 与隔离 world 的 DOM driver，报告实际载入的包内 assets；夹具只为 HTML 增加限制外部资源的测试 CSP，包内 JavaScript/CSS 不变，也不重构生产 bundle。
- 对新解包目录，先按宿主安装规则赋予声明的 sidecar 执行权限；真实 concatd 启动并准备好自带 FFmpeg/FFprobe 权限后，夹具才生成测试素材。runner 不会先调用尚未准备权限的媒体工具，也不依赖工作区 FFmpeg 代测。

## 本轮验证

macOS arm64，本地工作树：

- `npm test`：**50/50** 通过，其中 store SSR 回归 **8 项**：启动等待、并发串行/去重、健康失败和重试、重试隔离、探针失败、挂载前导入、适配器启动失败、客户端实例身份。
- `npm run test:src`：**18/18** 通过，包括媒体/渲染逻辑；`npm test` 同时保留八语种键/占位符一致性检查。
- `npm run build`：Vue/TypeScript 检查与 Vite 构建通过。仅有既存 dialog shim 静态/动态导入混用提示。
- `npm run smoke`：concatd 握手、工程读写、探针、缩略图、QOI 覆盖层及 H.264/AAC 导出通过，输出时长 **2.00 秒**。
- `npm run smoke:webview`：WKWebView 载入当前 `dist`，通过 **8 项**生产 UI 检查：健康就绪、就绪前文件事件、文件选择导入、缩略图 CORS，以及两轮工程保存和重开。素材/工程路径含 Unicode 和空格。
- `npm run test:webview`：**6/6** 通过（1 个父测试 + 5 个场景）：拒绝未绑定 fetch 的坏包、拒绝缺失 JS assets、拒绝越界 dist 符号链接、刚安装目录的执行权限准备、正常包的真实 UI 流程。
- `node scripts/pack-plugin.mjs --platforms macos` 与 `node scripts/verify-plugin.mjs`：本地正式模式 `.oplg` 的 27 项 ZIP 内容、CRC、manifest、哈希和平台标志检查通过。未发布该产物。
- 将该 `.oplg` 解包到临时目录，模拟宿主只给 sidecar 可执行权限、媒体工具初始为 0644，再用 `smoke-webview --root` 验证：**8 项 UI 检查全部通过**。测试后临时目录已清理。
- 另对本机仍安装的旧 v0.1.1 执行 `--root`：确认实际加载 `index-C8tuq6Ox.js` 后在启动导入检查失败，不再得到原先代测源码的“通过”。已安装插件未被替换。
- `git diff --check`：通过。

开发时先观察到原实现的启动导入/并发连接回归失败和坏包误报通过；后续新增的客户端身份测试、初始 0644 媒体工具测试也分别复现失败后再修复。

## 覆盖边界

原生包测试驱动真实 Vue UI 与 concatd，但宿主 SDK 桥是测试夹具，不等于完整 OTools 宿主安装/GUI 验收；本轮没有重跑 Windows/Linux 原生验证，也没有逐语种视觉审校或视频/音频播放验收。媒体导出由独立 sidecar 冒烟覆盖，不应将 WebView 检查描述为播放/导出全流程覆盖。

版本号仍为 0.1.1；本次未提交、未推送、未创建 Release、未更新市场数据、未替换已安装插件，也未修改父仓子模块指针。


# v0.1.2 发布准备（2026-11-29）

用户在上述本地回归通过后明确要求提交并发布新版。将 package/plugin/Cargo 及 lockfile 同步为 0.1.2，沿用 macOS arm64、Windows x64、Linux x64 分包；本轮使用新标签 `plugin-otools-concat-v0.1.2`，不移动旧标签。发布流程与最终确认记录见本节后续更新；在三平台 CI、Release 和市场回读完成前，不把准备状态视为已发布。


v0.1.2 发版前本机验证已重新执行：脚本 50/50、源码 18/18、锁定依赖的 Rust 运行时权限测试 2/2、前端与 release sidecar 构建、服务冒烟、原生 WebView 8 项 UI 检查、原生包回归 6/6、macOS 正式分包打包/校验与宿主权限模拟解包导出冒烟均通过。三平台公开发布结果待 CI 后确认。

## v0.1.3 six-platform release preparation (2026-11-29)

- Extends source-locked runtime builds to macOS x64, Windows ARM64 and Linux ARM64; shared target settings reject non-native certification and mismatched metadata architectures.
- Native CI targets: macos-15 / macos-15-intel, windows-2022 / windows-11-arm, ubuntu-22.04 / ubuntu-24.04-arm. Publication requires all six package jobs.
- Windows ARM64 compiler: upstream LLVM-MinGW 20261117 Ubuntu 22.04 x64 UCRT archive, SHA256 `e7a15a49a2ea95e9f3d8a9d0cfabe5052a4b10fb4777cc54de5a8c27b64bb701`; portable C media build (assembly disabled).
- Local preflight: 56 script tests and 18 source tests passed before the final architecture-header regression was added; frontend build, locked Rust tests and all 8 native WKWebView checks passed. Full final counts and CI/publication evidence are recorded after release verification, not inferred from this preparation.


## v0.1.3 六平台已发布（2026-11-30，Asia/Shanghai）

- 发行源码提交：`242730c12fc9eac4bd82f0e674b1bd32b12e66b0`；轻量标签 `plugin-otools-concat-v0.1.3`。旧 v0.1.2 标签/Release 未移动或覆盖。
- 正式流水线 `46282370031`：11/11 个任务成功，包括四个运行时源码构建、六个原生架构包测试和发布任务。首次构建 `46280994572` 中两个 Windows job 因测试断言写死 POSIX 分隔符失败；修正后正式流水线在 Windows x64/ARM64 均通过。
- 本地复验：脚本 57/57、源码 18/18、Rust 2/2；前端及 locked release sidecar 构建通过；原生 WebView 正反例回归 6/6。
- GitHub 正式 Release 非草稿、非预发布，且为 latest；六个 `.oplg` 均已从公开下载地址重新下载，字节数和 GitHub SHA256 一致，sidecar/FFmpeg/FFprobe 真实 CPU 头匹配，运行时源码/许可证记录及所有摘要有效。
- 六包前端完全一致：`dist/assets/index-m1bQJxyc.js`，SHA256 `9d09ab35e17e2ee74c3b09a18e28f9c246f9fba86c3bfe65e754c89ff9bc305c`。
- 两个 macOS 架构均在各自原生 runner 通过真实前端 WKWebView 检查。公开 macOS arm64 安装包还在本机按安装器权限（文件 0644，仅 sidecar 0755）解包，8/8 UI 检查通过，含启动导入、媒体缩略图和 Unicode/空格路径工程往返。
- 市场公开 API 回读为 v0.1.3、`packageMode=1`，六个架构 URL 均指向本次已校验资产；旧单合包 `packageUrl` 为空。API 的三项 OS support 标志为数值 `1`。
- 独立审查除已修复的 Windows 路径断言外，未发现其他具体发布阻断项。未替换本机旧插件安装；用户可通过市场升级。

六包摘要、原生运行时验证、CI 任务及市场读回明细：[`verification-v0.1.3.json`](verification-v0.1.3.json)。

边界：Linux ARM64 要求 glibc 2.39+，Windows ARM64 要求 Windows 11 ARM；其媒体运行时未启用汇编优化。未宣称 Windows/Linux 宿主 GUI 或八语种逐界面人工验收。
