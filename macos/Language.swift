// Japanese / English for menus and dialogs, kept in step with the page.
// The same file ships in all three apps.
// Each app defines: let appText: [String: (ja: String, en: String)]
import AppKit
import WebKit

@MainActor
final class Language: NSObject, WKScriptMessageHandler {
    static let shared = Language()
    private static let allowed = ["language", "lesson"]
    private var pages: [(controller: WKUserContentController, scripts: [String])] = []
    var onChange: (() -> Void)?

    /// The saved choice, or the system language on first launch.
    var code: String {
        if let saved = UserDefaults.standard.string(forKey: "web.language"), ["ja", "en"].contains(saved) { return saved }
        return Locale.preferredLanguages.first?.hasPrefix("ja") == true ? "ja" : "en"
    }

    /// Call once per web view, before loading. Extra scripts run at document start, too.
    func connect(_ configuration: WKWebViewConfiguration, scripts: [String] = []) {
        let controller = configuration.userContentController
        controller.add(self, name: "prefs")
        pages.append((controller, scripts))
        inject(controller, scripts)
    }

    private func inject(_ controller: WKUserContentController, _ scripts: [String]) {
        var prefs = ["language": code]
        if let lesson = UserDefaults.standard.string(forKey: "web.lesson") { prefs["lesson"] = lesson }
        let json = String(decoding: (try? JSONEncoder().encode(prefs)) ?? Data("{}".utf8), as: UTF8.self)
        controller.removeAllUserScripts()
        for source in ["window.hostPrefs = \(json)"] + scripts {
            controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: String],
              let key = body["key"], let value = body["value"], Self.allowed.contains(key), value.count < 20 else { return }
        let before = code
        UserDefaults.standard.set(value, forKey: "web." + key)
        for page in pages { inject(page.controller, page.scripts) }
        if code != before { onChange?() }
    }
}

/// Text for a key in the current language. {name} is replaced by values["name"].
@MainActor
func tr(_ key: String, _ values: [String: String] = [:]) -> String {
    guard let pair = appText[key] else { return key }
    return values.reduce(Language.shared.code == "ja" ? pair.ja : pair.en) {
        $0.replacingOccurrences(of: "{\($1.key)}", with: $1.value)
    }
}
