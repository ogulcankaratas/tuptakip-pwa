import SwiftUI

@main
struct TupTakipApp: App {
    @StateObject private var config = AppConfig()
    @State private var pendingDeepLinkPath: String?

    var body: some Scene {
        WindowGroup {
            ContentView(
                config: config,
                pendingDeepLinkPath: $pendingDeepLinkPath
            )
            .onOpenURL { url in
                pendingDeepLinkPath = Self.extractAppPath(from: url)
            }
        }
    }

    /// Maps deep links like `tuptakip://t/TR-O2-1042`, `tuptakip://scan`, or `tuptakip://admin`
    /// into SPA routes loaded inside the web view.
    private static func extractAppPath(from url: URL) -> String? {
        guard url.scheme?.lowercased() == "tuptakip" else { return nil }
        let host = url.host ?? ""
        let path = url.path

        if host.isEmpty {
            return path.isEmpty ? "/" : path
        }
        return "/\(host)\(path)"
    }
}
