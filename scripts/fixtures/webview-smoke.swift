// Package harness: serve target assets with a test-only HTML CSP; bridge only host SDK APIs.
import Cocoa
import WebKit

#if arch(arm64)
let platformSuffix = "macos"
#elseif arch(x86_64)
let platformSuffix = "macos-intel"
#else
#error("Unsupported macOS architecture")
#endif

let app = NSApplication.shared
app.setActivationPolicy(.accessory)

final class WebViewSmoke: NSObject, WKURLSchemeHandler, WKScriptMessageHandler, WKNavigationDelegate {
    var webview: WKWebView!
    let root: URL
    let dist: URL?
    let projectPath: String
    let fixturePaths: [String]
    let child = Process()
    let input = Pipe()
    let output = Pipe()
    var started = false
    var finished = false
    var assets = Set<String>()
    var lastCheck = "package page load"
    let handle = "smoke-concatd"

    init(root: String, projectPath: String, fixturePaths: [String]) {
        self.root = URL(fileURLWithPath: root).standardizedFileURL.resolvingSymlinksInPath()
        let candidate = self.root.appendingPathComponent("dist", isDirectory: true).resolvingSymlinksInPath()
        self.dist = candidate.path.hasPrefix(self.root.path + "/") ? candidate : nil
        self.projectPath = projectPath
        self.fixturePaths = fixturePaths
    }
    func prepareFixtures() throws {
        // concatd prepares package-owned FFmpeg permissions before its first
        // stdout (ready). Do not run tools before the real installation boots.
        for (index, path) in fixturePaths.enumerated() {
            let tool = Process()
            tool.executableURL = root.appendingPathComponent("resources/ffmpeg/\(platformSuffix)/ffmpeg")
            tool.arguments = ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=30:duration=1",
                              "-f", "lavfi", "-i", "sine=frequency=\(index == 0 ? 440 : 660):duration=1", "-c:v", "libx264", "-preset", "ultrafast",
                              "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "-y", path]
            tool.standardInput = FileHandle.nullDevice
            tool.standardOutput = FileHandle.nullDevice
            tool.standardError = FileHandle.standardError
            try tool.run()
            tool.waitUntilExit()
            guard tool.terminationStatus == 0 else { throw NSError(domain: "package fixture FFmpeg failed", code: Int(tool.terminationStatus)) }
        }
    }
    func stopChild() {
        try? input.fileHandleForWriting.close()
        if child.isRunning { child.terminate(); child.waitUntilExit() }
    }
    func finish(_ code: Int32, _ body: [String: Any]) {
        guard !finished else { return }
        finished = true
        stopChild()
        var result = body
        result["mode"] = "package"
        result["root"] = root.path
        result["assets"] = assets.sorted()
        if let data = try? JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]),
           let line = String(data: data, encoding: .utf8) { print(line) }
        exit(code)
    }
    func evaluate(_ script: String) {
        guard !finished else { return }
        webview.evaluateJavaScript(script) { _, error in
            if let error = error { self.finish(3, ["phase": "error", "message": "host bridge evaluation: \(error.localizedDescription)"]) }
        }
    }
    func reply(_ id: Int, _ value: Any = NSNull(), _ error: String? = nil) {
        guard let data = try? JSONSerialization.data(withJSONObject: [id, value, error as Any? ?? NSNull()]),
              let args = String(data: data, encoding: .utf8) else { return }
        evaluate("window.__smokeReply.apply(null, \(args)); void 0;")
    }
    func event(_ body: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: body),
              let json = String(data: data, encoding: .utf8) else { return }
        evaluate("window.__smokeSidecarEvent(\(json)); void 0;")
    }
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let prefix = "/otools-concat/dist/"
        guard let url = task.request.url, url.host == "localhost", url.path.hasPrefix(prefix) else {
            task.didFailWithError(NSError(domain: "package asset path", code: 400))
            finish(5, ["phase": "error", "message": "invalid package asset URL"])
            return
        }
        guard let dist else {
            task.didFailWithError(NSError(domain: "package dist", code: 403))
            finish(5, ["phase": "error", "message": "package dist resolves outside selected root"])
            return
        }
        let relativePath = String(url.path.dropFirst(prefix.count))
        let file = dist.appendingPathComponent(relativePath).standardizedFileURL.resolvingSymlinksInPath()
        guard file.path.hasPrefix(dist.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(NSError(domain: "package asset load", code: 404))
            finish(5, ["phase": "error", "message": "package asset load failed: \(url.path)"])
            return
        }
        assets.insert(url.path)
        let mime = ["html": "text/html", "js": "text/javascript", "mjs": "text/javascript", "css": "text/css",
                    "json": "application/json", "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg",
                    "woff2": "font/woff2"][file.pathExtension] ?? "application/octet-stream"
        task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count, textEncodingName: "utf-8"))
        if file.pathExtension == "html", let html = String(data: data, encoding: .utf8) {
            let policy = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: http://127.0.0.1:*; media-src 'self' http://127.0.0.1:*; connect-src 'self' http://127.0.0.1:*; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-src 'none'\">"
            let boundedHTML = html.replacingOccurrences(of: "<head>", with: "<head>\n    " + policy)
            task.didReceive(Data(boundedHTML.utf8))
        } else {
            task.didReceive(data)
        }
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        finish(5, ["phase": "error", "message": "package navigation failed: \(error.localizedDescription)"])
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard !finished, message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.protocol == "otools-plugin",
              message.frameInfo.securityOrigin.host == "localhost",
              message.frameInfo.request.url?.path == "/otools-concat/dist/index.html",
              let body = message.body as? [String: Any],
              let phase = body["phase"] as? String else { return }
        if message.name == "driverReport" {
            switch phase {
            case "progress": lastCheck = body["check"] as? String ?? lastCheck
            case "done": finish(0, body)
            case "error": finish(1, body)
            default: break
            }
            return
        }
        guard message.name == "host", phase == "rpc",
              let id = body["id"] as? Int, id > 0,
              let method = body["method"] as? String else { return }
        let args = body["args"] as? [String: Any] ?? [:]
        do {
            switch method {
            case "spawn":
                guard !started, args["name"] as? String == "concatd", args["args"] as? [String] == ["--stdio"],
                      (args["options"] as? [String: Any])?["lifetime"] as? String == "view" else {
                    reply(id, NSNull(), "invalid sidecar spawn"); return
                }
                started = true
                child.executableURL = root.appendingPathComponent("bin/concatd-\(platformSuffix)")
                child.currentDirectoryURL = root
                child.arguments = ["--stdio"]
                child.standardInput = input
                child.standardOutput = output
                child.standardError = FileHandle.standardError
                try child.run()
                reply(id, ["handle": handle])
                DispatchQueue.global().async {
                    var preparedFixtures = false
                    while true {
                        let data = self.output.fileHandleForReading.availableData
                        if data.isEmpty { break }
                        if !preparedFixtures {
                            do { try self.prepareFixtures(); preparedFixtures = true }
                            catch {
                                DispatchQueue.main.async {
                                    self.finish(2, ["phase": "error", "message": "package fixture generation failed: \(error.localizedDescription)"])
                                }
                                return
                            }
                        }
                        let text = String(decoding: data, as: UTF8.self)
                        DispatchQueue.main.async {
                            self.event(["handle": self.handle, "event": "output", "stream": "stdout", "data": text])
                        }
                    }
                    DispatchQueue.main.async { self.event(["handle": self.handle, "event": "exit"]) }
                }
            case "writeStdin":
                guard child.isRunning, args["handle"] as? String == handle,
                      let text = args["data"] as? String, text.utf8.count <= 65536 else {
                    reply(id, NSNull(), "invalid sidecar stdin"); return
                }
                try input.fileHandleForWriting.write(contentsOf: Data(text.utf8))
                reply(id)
            case "kill":
                guard args["handle"] as? String == handle else { reply(id, NSNull(), "invalid sidecar handle"); return }
                stopChild(); reply(id)
            case "savedProject":
                let data = try Data(contentsOf: URL(fileURLWithPath: projectPath))
                reply(id, try JSONSerialization.jsonObject(with: data))
            default: reply(id, NSNull(), "unsupported host bridge operation")
            }
        } catch { reply(id, NSNull(), "host bridge \(method) failed: \(error.localizedDescription)") }
    }
}

guard CommandLine.arguments.count == 7 else {
    fputs("usage: webview-smoke <package-root> <host-bridge> <driver-script> <project-path> <input-path> <picked-input-path>\n", stderr)
    exit(2)
}
let smoke = WebViewSmoke(root: CommandLine.arguments[1], projectPath: CommandLine.arguments[4], fixturePaths: Array(CommandLine.arguments[5...6]))
let config = WKWebViewConfiguration()
config.setURLSchemeHandler(smoke, forURLScheme: "otools-plugin")
config.userContentController.add(smoke, name: "host")
let driverWorld = WKContentWorld.world(name: "ConcatSmokeDriver")
config.userContentController.add(smoke, contentWorld: driverWorld, name: "driverReport")
let hostBridge = try String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8)
let driver = try String(contentsOfFile: CommandLine.arguments[3], encoding: .utf8)
config.userContentController.addUserScript(WKUserScript(source: hostBridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
config.userContentController.addUserScript(WKUserScript(source: driver, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: driverWorld))
smoke.webview = WKWebView(frame: NSRect(x: 0, y: 0, width: 1100, height: 720), configuration: config)
smoke.webview.navigationDelegate = smoke
// Keep the view attached to a visible, non-activating window so WebKit schedules UI work.
let window = NSWindow(contentRect: smoke.webview.frame, styleMask: [.titled, .closable], backing: .buffered, defer: false)
window.title = "Concat package smoke — closes automatically"
window.contentView = smoke.webview
window.orderFront(nil)
smoke.webview.load(URLRequest(url: URL(string: "otools-plugin://localhost/otools-concat/dist/index.html")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 65) {
    smoke.finish(4, ["phase": "error", "message": "package WebKit smoke timed out after: \(smoke.lastCheck)"])
}
app.run()
