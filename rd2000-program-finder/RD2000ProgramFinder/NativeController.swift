import SwiftUI
import WebKit
import UniformTypeIdentifiers

#if DEBUG
private func launchCheck(_ message: String, reset: Bool = false) {
    let file = URL.documentsDirectory.appendingPathComponent("launch-check.txt")
    let previous = reset ? "" : (try? String(contentsOf: file, encoding: .utf8)) ?? ""
    try? (previous + message + "\n").write(to: file, atomically: true, encoding: .utf8)
}
#endif

struct NativeController: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> ControllerHost { ControllerHost() }
    func updateUIViewController(_ controller: ControllerHost, context: Context) {}
}

/// Resources have a stable private origin, shared by the controller and sync page.
final class BundledWebResources: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        // iOS can spell the bundle path with /private/var or /var. Normalize
        // both sides before testing containment, including on physical devices.
        guard let url = task.request.url, url.host == "app",
              let root = Bundle.main.resourceURL?.appendingPathComponent("Web").standardizedFileURL else {
            task.didFailWithError(URLError(.badURL)); return
        }
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--launch-check"), file.pathExtension == "html" {
            launchCheck("RDLaunch: insideRoot=\(file.path.hasPrefix(root.path + "/")) readable=\(FileManager.default.isReadableFile(atPath: file.path))")
        }
        #endif
        guard file.path.hasPrefix(root.path + "/"), var bytes = try? Data(contentsOf: file) else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        if file.pathExtension == "html", let html = String(data: bytes, encoding: .utf8) {
            let policy = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://static.roland.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'"
            bytes = Data(html.replacingOccurrences(of: "<head>", with: "<head><meta http-equiv=\"Content-Security-Policy\" content=\"\(policy)\">").utf8)
        }
        let mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: bytes.count, textEncodingName: ["html", "js", "css", "json"].contains(file.pathExtension) ? "utf-8" : nil))
        task.didReceive(bytes); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

@MainActor final class ControllerHost: UIViewController, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    private let bluetooth = NativeBluetooth()
    private let ai = NativeAI()
    private let speech = NativeSpeech()
    private var lifecycleObserver: NSObjectProtocol?
    private var foregroundObserver: NSObjectProtocol?
    #if DEBUG
    private var testExports: [[String: Any]] = []
    #endif
    override func viewDidLoad() {
        super.viewDidLoad()
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--launch-check") { launchCheck("Starting", reset: true) }
        #endif
        view.backgroundColor = UIColor(red: 0.05, green: 0.067, blue: 0.10, alpha: 1)
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.setURLSchemeHandler(BundledWebResources(), forURLScheme: "rd2000")
        let content = configuration.userContentController
        content.addScriptMessageHandler(self, contentWorld: .page, name: "rd2000")
        if let path = Bundle.main.path(forResource: "native-bridge", ofType: "js", inDirectory: "Web"), let script = try? String(contentsOfFile: path, encoding: .utf8) {
            content.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self; web.uiDelegate = self; web.isOpaque = false; web.backgroundColor = view.backgroundColor
        web.scrollView.backgroundColor = view.backgroundColor; web.scrollView.contentInsetAdjustmentBehavior = .never
        view.addSubview(web); web.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor), web.leadingAnchor.constraint(equalTo: view.leadingAnchor), web.trailingAnchor.constraint(equalTo: view.trailingAnchor), web.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor)])
        bluetooth.event = { [weak self] event in self?.sendEvent(event) }
        lifecycleObserver = NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.bluetooth.silencePlayback(); self?.sendEvent(["type": "inactive"]); self?.speech.cancel() }
        }
        foregroundObserver = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.web.evaluateJavaScript("window.dispatchEvent(new Event('pageshow'))", completionHandler: nil) }
        }
        var page = "phone.html"
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--sync-test") { page = "sync.html" }
        #endif
        web.load(URLRequest(url: URL(string: "rd2000://app/" + page)!))
    }
    deinit {
        if let lifecycleObserver { NotificationCenter.default.removeObserver(lifecycleObserver) }
        if let foregroundObserver { NotificationCenter.default.removeObserver(foregroundObserver) }
    }
    private func sendEvent(_ event: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: event), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.RDNative?.receive(\(json))", completionHandler: nil)
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler reply: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.scheme == "rd2000", message.frameInfo.request.url?.host == "app",
              let body = message.body as? [String: Any], let command = body["command"] as? String else { reply(nil, "Untrusted controller request."); return }
        switch command {
        case "devices": reply(bluetooth.remembered(), nil)
        case "pickAdapter":
            guard presentedViewController == nil else { reply(nil, "Close the current sheet first."); return }
            let picker = UIHostingController(rootView: AdapterPicker(bluetooth: bluetooth) { [weak self] id in
                guard let self else { reply(nil, "Controller closed."); return }
                self.dismiss(animated: true)
                guard let id, let adapter = self.bluetooth.adapters.first(where: { $0.id == id }) else { reply(nil, "Adapter selection cancelled."); return }
                reply(["id": id.uuidString, "name": adapter.name, "connected": false], nil)
            })
            picker.isModalInPresentation = true; present(picker, animated: true)
        case "connect": bluetooth.connect(id: body["id"] as? String ?? "") { result in
            switch result { case .success(let value): reply(value, nil); case .failure(let error): reply(nil, error.localizedDescription) }
        }
        case "beginPlayback": bluetooth.beginPlayback(); reply(true, nil)
        case "silencePlayback": bluetooth.silencePlayback(); reply(true, nil)
        case "disconnect": bluetooth.disconnect(); reply(true, nil)
        case "write":
            guard let values = body["bytes"] as? [Int], values.allSatisfy({ (0...255).contains($0) }) else { reply(nil, "Invalid MIDI bytes."); return }
            bluetooth.write(values.map(UInt8.init)) { result in
                switch result { case .success: reply(true, nil); case .failure(let error): reply(nil, error.localizedDescription) }
            }
        case "tonePDF":
            guard let encoded = body["base64"] as? String, encoded.utf8.count <= 28_000_000 else {
                reply(nil, "Invalid or oversized PDF."); return
            }
            Task {
                do {
                    let lines = try await Task.detached(priority: .userInitiated) {
                        guard let data = Data(base64Encoded: encoded), data.count <= 20 * 1024 * 1024 else {
                            throw CocoaError(.fileReadCorruptFile)
                        }
                        return try TonePDF.extract(data)
                    }.value
                    reply(lines, nil)
                } catch { reply(nil, error.localizedDescription) }
            }
        case "share":
            guard let name = body["name"] as? String, let base64 = body["base64"] as? String, base64.count < 32_000_000, let data = Data(base64Encoded: base64), presentedViewController == nil else { reply(nil, "Unable to export this file."); return }
            do {
                let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                let url = directory.appendingPathComponent(URL(fileURLWithPath: name).lastPathComponent)
                try data.write(to: url, options: .atomic)
                #if DEBUG
                if ProcessInfo.processInfo.arguments.contains("--smoke-test") {
                    testExports.append(["name": url.lastPathComponent, "base64": try Data(contentsOf: url).base64EncodedString()])
                    try? FileManager.default.removeItem(at: directory)
                    reply(true, nil); return
                }
                #endif
                let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                sheet.popoverPresentationController?.sourceView = view
                sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: directory) }
                present(sheet, animated: true); reply(true, nil)
            } catch { reply(nil, error.localizedDescription) }
        case "aiStatus": reply(["configured": ai.configured, "label": ai.label], nil)
        case "aiSettings":
            guard presentedViewController == nil else { reply(nil, "Close the current sheet first."); return }
            let sheet = UIHostingController(rootView: AISettingsView(ai: ai) { [weak self] in
                self?.dismiss(animated: true)
                self?.web.evaluateJavaScript("window.dispatchEvent(new Event('rdnativeaichange'))", completionHandler: nil)
            })
            sheet.isModalInPresentation = true; present(sheet, animated: true); reply(true, nil)
        case "compose":
            guard let request = body["request"] as? [String: Any] else { reply(nil, "Missing composition request."); return }
            Task { do { reply(try await ai.compose(request), nil) } catch { reply(nil, error.localizedDescription) } }
        case "speechStart": Task {
            let session = body["session"] as? String ?? ""
            await speech.start(update: { [weak self] text in
                self?.sendEvent(["type": "speech", "session": session, "text": text])
            }) { result in
            switch result { case .success(let text): reply(text, nil); case .failure(let error): reply(nil, error.localizedDescription) }
        } }
        case "speechStop": speech.stop(); reply(true, nil)
        #if DEBUG
        case "testExports":
            guard ProcessInfo.processInfo.arguments.contains("--smoke-test") else { reply(nil, "Test mode required."); return }
            reply(testExports, nil)
        #endif
        default: reply(nil, "Unsupported native action.")
        }
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        if url.scheme == "rd2000", url.host == "app" {
            bluetooth.silencePlayback()
            web.evaluateJavaScript("window.RD2000ComposerAPI?.deactivate?.()", completionHandler: nil)
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            if navigationAction.navigationType == .linkActivated, ["https", "http"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
        }
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: "RD-2000++", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() }); present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "Confirm action", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Continue", style: .default) { _ in completionHandler(true) }); present(alert, animated: true)
    }
    #if DEBUG
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if ProcessInfo.processInfo.arguments.contains("--launch-check") {
            launchCheck("RDLaunch: navigation failed \((error as NSError).code)")
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let arguments = ProcessInfo.processInfo.arguments
        if arguments.contains("--launch-check") {
            let probe = """
            ({
              title: !!document.querySelector('header h1')?.getClientRects().length,
              sounds: !!window.RD2000SoundsAPI && !!document.querySelector('#soundsPane')?.getClientRects().length,
              compose: !!window.RD2000ComposerAPI && !!document.querySelector('#tabCompose')?.getClientRects().length,
              bridge: !!window.RDNative, width: innerWidth, height: innerHeight
            })
            """
            webView.evaluateJavaScript(probe) { value, _ in
                launchCheck("RDLaunch: interface \(value ?? "unavailable")")
            }
            return
        }
        if arguments.contains("--chatgpt-callback-test") {
            Task { @MainActor in
                let result = await ChatGPTCallbackListener.runLocalChecks()
                let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("ios-chatgpt-callback-result.json")
                if let data = try? JSONSerialization.data(withJSONObject: result, options: [.prettyPrinted, .sortedKeys]) { try? data.write(to: file, options: .atomic) }
            }
            return
        }
        if arguments.contains("--chatgpt-settings") {
            let sheet = UIHostingController(rootView: AISettingsView(ai: ai) { [weak self] in self?.dismiss(animated: true) })
            sheet.isModalInPresentation = true; present(sheet, animated: true)
            return
        }
        let script: String
        if arguments.contains("--smoke-test") { script = "smoke" }
        else if arguments.contains("--persistence-check") { script = "persistence-check" }
        else if arguments.contains("--sync-test") { script = "sync-smoke" }
        else { return }
        guard let url = Bundle.main.url(forResource: script, withExtension: "js", subdirectory: "Web"),
              let source = try? String(contentsOf: url, encoding: .utf8) else { return }
        Task { @MainActor in
            let result: [String: Any]
            do {
                let value = try await webView.callAsyncJavaScript(source, arguments: [:], in: nil, contentWorld: .page)
                result = ["result": value ?? NSNull()]
            } catch { result = ["error": error.localizedDescription] }
            if let data = try? JSONSerialization.data(withJSONObject: result, options: [.prettyPrinted, .sortedKeys]) {
                let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("ios-" + script + "-result.json")
                try? data.write(to: file, options: .atomic)
            }
        }
    }
    #endif

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        bluetooth.silencePlayback(); speech.cancel(); webView.reload()
    }
}
