import AppKit
import WebKit
import UniformTypeIdentifiers

@MainActor
final class MonitorApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private let name = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "HKsim Monitor"
    private var server = Process()
    private var starting = false
    private var openAfterLoad = false
    private var lifetime = Pipe()
    private var home: URL?
    private var serverHome: URL?
    private let gallery = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "gallery")
    private var window: NSWindow!
    private var web: WKWebView!
    private var viewer: WKWebView?
    private var stopping = false

    private func makeWebView(size: NSSize) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name: "saveSVG")
        if gallery != nil { config.userContentController.add(self, name: "switchScreen") }
        var scripts: [String] = []
        #if GALLERY
        if serverHome == nil { scripts.append("window.hkInitialGallery = true") }
        #endif
        Language.shared.connect(config, scripts: scripts)
        let view = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: config)
        view.navigationDelegate = self
        view.uiDelegate = self
        view.underPageBackgroundColor = NSColor(calibratedRed: 0.035, green: 0.06, blue: 0.10, alpha: 1)
        return view
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        configureMenus()
        Language.shared.onChange = { [weak self] in self?.configureMenus() }
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1300, height: 850)
        let size = NSSize(width: min(1550, screen.width - 32), height: min(980, screen.height - 58))
        web = makeWebView(size: size)
        window = NSWindow(contentRect: web.frame, styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = name + " · " + tr("starting")
        window.contentView = web
        window.contentMinSize = NSSize(width: 990, height: 640)
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName(name)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        #if GALLERY
        openGallery()
        #else
        startServer()
        #endif
    }

    @objc private func openGallery() {
        guard let url = gallery else { fail(tr("noSamples")); return }
        if home == url { clickButton("samples"); return }
        if home != nil {
            // Keep the analysis view alive, including any unsaved vertex inputs.
            viewer = web
            web = makeWebView(size: web.frame.size)
            window.contentView = web
        }
        home = url
        web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    @objc private func openViewer() {
        guard let url = serverHome else { return }
        if home == url { return }
        home = url
        if let viewer {
            web = viewer
            self.viewer = nil
            window.contentView = web
            window.title = name
            return
        }
        #if GALLERY
        web = makeWebView(size: web.frame.size)
        window.contentView = web
        openAfterLoad = true
        #endif
        web.load(URLRequest(url: url))
    }

    private func startServer(python: URL = URL(fileURLWithPath: "/usr/bin/python3"), library: URL? = nil) {
        guard !starting, !server.isRunning else { return }
        starting = true
        server = Process()
        lifetime = Pipe()
        let output = Pipe()
        server.executableURL = python
        server.currentDirectoryURL = Bundle.main.resourceURL!
        var arguments = ["-E", "-s", "-B", "monitor.py", "--desktop"]
        if let library {
            arguments += ["--lib", library.path]
            var env = ProcessInfo.processInfo.environment
            env.removeValue(forKey: "PYTHONHOME")
            env.removeValue(forKey: "PYTHONPATH")
            env["PATH"] = python.deletingLastPathComponent().path + ":" + (env["PATH"] ?? "/usr/bin:/bin")
            env["ROOT_INCLUDE_PATH"] = library.deletingLastPathComponent().deletingLastPathComponent()
                .appendingPathComponent("include/WCSim").path
            server.environment = env
        }
        server.arguments = arguments
        server.standardInput = lifetime
        server.standardOutput = output
        server.terminationHandler = { process in
            DispatchQueue.main.async {
                guard process === self.server, self.serverHome != nil else { return }
                self.fail(tr("serverStopped"))
            }
        }
        do { try server.run() }
        catch { startupError(tr("noPython", ["detail": error.localizedDescription])); return }
        // Use the port allocated by bind(). Never connect to a pre-existing server.
        DispatchQueue.global().async {
            let data = output.fileHandleForReading.availableData
            let first = String(decoding: data, as: UTF8.self).split(separator: " ").first
            DispatchQueue.main.async {
                guard !self.stopping else { return }
                guard let first, let url = URL(string: String(first) + "/"),
                      url.scheme == "http", url.host == "127.0.0.1", url.port != nil else {
                    self.startupError(tr("badPython"))
                    return
                }
                self.starting = false
                self.serverHome = url
                self.window.title = self.name + " · " + tr("loading")
                self.openViewer()
            }
            // The single-threaded reader waits for one reply per selection.
            while true {
                let request = output.fileHandleForReading.availableData
                if request.isEmpty { break }
                let command = String(decoding: request, as: UTF8.self)
                guard command == "pick file\n" || command == "pick folder\n" else { continue }
                DispatchQueue.main.async {
                    self.chooseInput(folder: command == "pick folder\n")
                }
            }
        }
    }


    private func chooseInput(folder: Bool) {
        guard !stopping else { return }
        let panel = NSOpenPanel()
        panel.message = tr(folder ? "chooseFolder" : "chooseFile")
        let types = ["root"]
        panel.canChooseDirectories = folder
        panel.canChooseFiles = !folder
        if !folder { panel.allowedContentTypes = types.compactMap { UTType(filenameExtension: $0) } }
        panel.prompt = tr("openPrompt")
        let channel = lifetime.fileHandleForWriting
        panel.beginSheetModal(for: window) { result in
            let path = result == .OK ? panel.url?.path : nil
            var data = (try? JSONEncoder().encode(path)) ?? Data("null".utf8)
            data.append(10)
            try? channel.write(contentsOf: data)
        }
    }

    private func startupError(_ message: String) {
        starting = false
        #if GALLERY
        window.title = name
        let alert = NSAlert()
        alert.messageText = tr("cannotOpen")
        alert.informativeText = message + "\n" + tr("samplesStillWork")
        alert.runModal()
        #else
        fail(message)
        #endif
    }

    #if GALLERY
    // The offline viewer never starts Python until the user explicitly opts in.
    private func selectRuntime() {
        guard !starting else { return }
        let fm = FileManager.default
        // Offer the environment that was used last time.
        let saved = UserDefaults.standard
        var python = URL(fileURLWithPath: saved.string(forKey: "python") ?? "/")
        var library = URL(fileURLWithPath: saved.string(forKey: "library") ?? "/")
        let found = python.path != "/" && fm.isExecutableFile(atPath: python.path) && fm.fileExists(atPath: library.path)
        let alert = NSAlert()
        alert.messageText = tr("rootTitle")
        alert.informativeText = tr("rootBody") +
            (found ? python.path + "\n" + library.path : tr("rootMissing"))
        if found { alert.addButton(withTitle: tr("useThis")) }
        alert.addButton(withTitle: tr("chooseEnvironment"))
        alert.addButton(withTitle: tr("cancel"))
        let choice = alert.runModal()
        if choice == (found ? .alertSecondButtonReturn : .alertFirstButtonReturn) {
            func choose(_ message: String) -> URL? {
                let panel = NSOpenPanel()
                panel.message = message
                panel.canChooseDirectories = true
                panel.canChooseFiles = false
                panel.prompt = tr("choosePrompt")
                return panel.runModal() == .OK ? panel.url : nil
            }
            guard let prefix = choose(tr("pickPython")) else { return }
            python = prefix.appendingPathComponent("bin/python")
            if !fm.isExecutableFile(atPath: python.path) { python = prefix.appendingPathComponent("bin/python3") }
            guard fm.isExecutableFile(atPath: python.path) else { startupError(tr("noPythonHere")); return }
            guard let build = choose(tr("pickWCSim")) else { return }
            library = build.appendingPathComponent("lib/libWCSimRoot.dylib")
            guard fm.fileExists(atPath: library.path) else { startupError(tr("noLibraryHere")); return }
        } else if !found || choice != .alertFirstButtonReturn { return }
        saved.set(python.path, forKey: "python")
        saved.set(library.path, forKey: "library")
        window.title = tr("preparing")
        startServer(python: python, library: library)
    }
    #endif

    private func fail(_ text: String) {
        guard !stopping else { return }
        stopping = true
        let alert = NSAlert()
        alert.messageText = name
        alert.informativeText = text
        alert.runModal()
        NSApp.terminate(nil)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        lifetime.fileHandleForWriting.closeFile()
        if server.isRunning { server.interrupt() }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        window?.deminiaturize(nil)
        window?.makeKeyAndOrderFront(nil)
        return true
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let allowed = action.request.url == home && action.targetFrame?.isMainFrame == true
        decisionHandler(allowed ? .allow : .cancel)
        if !allowed && webView.url == nil { fail(tr("badHome")) }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        window.title = name
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { fail(error.localizedDescription) }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.webView === web, message.frameInfo.isMainFrame,
              message.frameInfo.request.url == home else { return }
        if message.name == "switchScreen" {
            switch message.body as? String {
            case "samples" where home == serverHome: openGallery()
            case "viewer" where home == gallery: openViewer()
            case "files" where home == gallery:
                #if GALLERY
                if serverHome == nil { selectRuntime(); return }
                #endif
                openViewer()
                showInput()
            case "ready" where home == serverHome && openAfterLoad:
                openAfterLoad = false
                showInput()
            default: break
            }
            return
        }
        guard message.name == "saveSVG",
              let body = message.body as? [String: Any], let entry = body["entry"] as? Int,
              let svg = body["svg"] as? String, svg.hasPrefix("<svg ") else { return }
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.svg]
        panel.nameFieldStringValue = "HKsim-\(entry).svg"
        panel.message = tr("saveNote")
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { return }
            do { try svg.write(to: url, atomically: true, encoding: .utf8) }
            catch { NSApp.presentError(error) }
        }
    }

    private func clickButton(_ id: String) {
        web.evaluateJavaScript("if(!document.querySelector('dialog[open]'))document.getElementById('\(id)').click()")
    }
    @objc private func showInput() { clickButton("open") }
    @objc private func showGuide() { clickButton("help") }

    private func configureMenus() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let sub = NSMenu(title: title)
            bar.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = sub
            return sub
        }
        let app = menu(name)
        app.addItem(withTitle: tr("hide", ["app": name]), action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: tr("quit", ["app": name]), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = menu(tr("file"))
        file.addItem(withTitle: tr("openFile"), action: #selector(showInput), keyEquivalent: "o").target = self
        if gallery != nil {
            file.addItem(withTitle: tr("openSamples"), action: #selector(openGallery), keyEquivalent: "g").target = self
            file.addItem(withTitle: tr("backToFile"), action: #selector(openViewer), keyEquivalent: "r").target = self
        }
        file.addItem(withTitle: tr("close"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let edit = menu(tr("edit"))
        for (title, action, key) in [("undo", "undo:", "z"), ("cut", "cut:", "x"), ("copy", "copy:", "c"),
                                     ("paste", "paste:", "v"), ("selectAll", "selectAll:", "a")] {
            edit.addItem(withTitle: tr(title), action: Selector(action), keyEquivalent: key)
        }
        let win = menu(tr("window"))
        win.addItem(withTitle: tr("minimize"), action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        win.addItem(withTitle: tr("zoom"), action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        NSApp.windowsMenu = win
        menu(tr("help")).addItem(withTitle: tr("guide"), action: #selector(showGuide), keyEquivalent: "?").target = self
        NSApp.mainMenu = bar
    }
}

let app = NSApplication.shared
let delegate = MonitorApp()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
