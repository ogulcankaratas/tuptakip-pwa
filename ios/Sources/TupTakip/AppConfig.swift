import Foundation

@MainActor
final class AppConfig: ObservableObject {
    static let defaultProductionURL = "https://app.tuptakip.app"
    private static let legacyProductionURLs: Set<String> = [
        "https://tuptakip.app",
        "https://www.tuptakip.app"
    ]
    private static let serverURLKey = "tuptakip.serverURL"

    @Published var serverURLString: String

    init() {
        let saved = UserDefaults.standard.string(forKey: Self.serverURLKey)
        if let saved {
            let trimmed = saved.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty || Self.legacyProductionURLs.contains(trimmed.lowercased()) {
                self.serverURLString = Self.defaultProductionURL
                UserDefaults.standard.removeObject(forKey: Self.serverURLKey)
            } else {
                self.serverURLString = trimmed
            }
        } else {
            self.serverURLString = Self.defaultProductionURL
        }
    }

    var serverURL: URL {
        URL(string: serverURLString) ?? URL(string: Self.defaultProductionURL)!
    }

    var isProduction: Bool {
        serverURLString == Self.defaultProductionURL
    }

    @discardableResult
    func updateServerURL(_ rawValue: String) -> Bool {
        let trimmed = rawValue.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }

        let normalized = trimmed.hasSuffix("/") ? String(trimmed.dropLast()) : trimmed
        guard let url = URL(string: normalized),
              let scheme = url.scheme?.lowercased(),
              (scheme == "https" || scheme == "http"),
              url.host != nil else {
            return false
        }

        serverURLString = normalized
        UserDefaults.standard.set(normalized, forKey: Self.serverURLKey)
        return true
    }

    func resetToProduction() {
        serverURLString = Self.defaultProductionURL
        UserDefaults.standard.removeObject(forKey: Self.serverURLKey)
    }

    func resolvedURL(forPath path: String) -> URL {
        let cleanPath = path.hasPrefix("/") ? path : "/\(path)"
        return URL(string: serverURLString + cleanPath) ?? serverURL
    }
}
