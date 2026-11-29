# Concat v0.1.3 — 六平台 / Six native targets

- 新增 **macOS Intel x64、Windows ARM64、Linux ARM64** 安装包；保留 macOS Apple Silicon、Windows x64 和 Linux x64。
- 六个平台都包含架构匹配的 `concatd`、FFmpeg 和 FFprobe，无需额外安装媒体工具。
- 沿用 SHA256 锁定的 FFmpeg 9.0.2 / x264 r3222 源码与许可证；Windows ARM64 交叉编译器同样锁定版本及摘要。Windows ARM64 使用可移植 C 实现，未启用汇编优化。
- 发布前分别在原生 OS/CPU runner 验证媒体编解码、Unicode/空格路径、sidecar 导出和实际安装包。两个 macOS 架构额外执行真实前端 WKWebView 回归。
- 保留 v0.1.2 的服务就绪、启动导入队列及 WebKit 修复；保留八种界面语言和现有 Origin/Host/Bearer 认证。

要求：OTools 0.9.8+；macOS 12+；Windows x64 为 Windows 10+、ARM64 为 Windows 11 ARM；Linux x64 为 glibc 2.35+、ARM64 为 glibc 2.39+（例如 Ubuntu 24.04 ARM64）。

验证边界：Windows/Linux 验证原生服务、媒体和安装包，未宣称宿主 GUI 自动验收；八语种有键值一致性回归，未逐界面人工验收。

## English

- Add native macOS Intel, Windows ARM64 and Linux ARM64 packages alongside the three existing targets.
- Bundle architecture-matched sidecars and source-built FFmpeg/FFprobe. Keep locked sources, corresponding source archives, licenses, dependency checks and checksums.
- Require native per-architecture encode/probe/decode, service and installed-package smoke tests; run real-frontend WKWebView checks on both macOS architectures.
- Windows ARM64 uses portable C implementations without assembly acceleration. Linux ARM64 requires glibc 2.39+; Linux x64 retains glibc 2.35+.
- Retain all eight UI languages, v0.1.2 startup-import fixes and strict local-service authentication. Windows/Linux host GUI and manual per-screen localization acceptance are not claimed.
