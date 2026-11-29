# Concat v0.1.2

修复安装后 WebView 导入失败，以及服务启动期间文件导入丢失的问题。

- 修复 macOS WKWebView 的 `fetch` 调用绑定；客户端只在媒体服务健康检查成功后可用，失败会清理连接，并提供八语种重试提示。
- 启动期间通过文件关联、拖放或文件选择收到的素材会等待就绪并按顺序导入；失败请求不会混入后续重试，忙碌状态持续到队列处理完毕。
- 预览图片、视频和音频使用正确的匿名 CORS 设置，保留媒体服务的 Origin/Host/令牌检查。
- 加强原生 WebView 包回归：执行所选包的真实前端，验证启动导入、缩略图和 Unicode/空格路径工程保存与重开，并拒绝已知缺陷包、缺失资源和越界路径。
- 保留中文、英文、日文、韩文、德文、俄文、西班牙文及阿拉伯文，无需额外安装 FFmpeg。

平台：Windows x64（Windows 10+）、Linux x64（glibc 2.35+，例如 Ubuntu 22.04+）、macOS arm64（macOS 12+）；OTools 0.9.8+。Windows ARM、Linux ARM 和 Intel Mac 暂无对应资产。

验证范围：原生 CI 覆盖三平台服务、媒体导出和安装包；真实 WebView UI 回归在 macOS 验证，未进行三平台宿主 GUI 或八语种逐界面人工验收。

## English

- Fix WebKit fetch binding and release failed media-service sessions before retrying.
- Queue startup imports behind verified readiness, preserve batch ordering, and isolate failed attempts from later retries.
- Apply anonymous CORS to media elements without weakening service authentication.
- Verify the actual packaged frontend in native WebView tests, including startup imports, thumbnails, Unicode project round trips and negative package controls.
- Retain all eight UI languages and bundled offline media tools for macOS arm64, Windows x64 and Linux x64.
