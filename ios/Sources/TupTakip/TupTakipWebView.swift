import SwiftUI
import UIKit
@preconcurrency import WebKit

@MainActor
final class WebViewController: ObservableObject {
    weak var webView: WKWebView?

    @Published var isLoading = true
    @Published var hasCompletedInitialLoad = false
    @Published var loadErrorMessage: String?

    func load(url: URL) {
        loadErrorMessage = nil
        isLoading = true
        var request = URLRequest(url: url)
        request.cachePolicy = .reloadRevalidatingCacheData
        request.timeoutInterval = 20
        webView?.load(request)
    }

    func reload() {
        loadErrorMessage = nil
        isLoading = true
        if webView?.url != nil {
            webView?.reload()
        }
    }

    func navigateToPath(_ path: String, config: AppConfig) {
        let targetURL = config.resolvedURL(forPath: path)
        load(url: targetURL)
    }

    func deliverScanResult(_ result: OpticalScanResult) {
        let js = WebBridge.jsDispatchScan(result)
        guard !js.isEmpty else { return }
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    func triggerHaptic(style: String) {
        switch style {
        case "success":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning":
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "error":
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        case "medium":
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "heavy":
            UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        default:
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }

    func printCurrentPage() {
        guard let webView else { return }
        let printController = UIPrintInteractionController.shared
        let printInfo = UIPrintInfo(dictionary: nil)
        printInfo.jobName = "TüpTakip Çıktı"
        printInfo.outputType = .general
        printController.printInfo = printInfo
        printController.printFormatter = webView.viewPrintFormatter()
        printController.present(animated: true, completionHandler: nil)
    }

    func shareCsv(filename: String, content: String) {
        let sanitizedName = filename.replacingOccurrences(of: "/", with: "_")
        let fileURL = FileManager.default.temporaryDirectory.appendingPathComponent(sanitizedName)
        do {
            try content.write(to: fileURL, atomically: true, encoding: .utf8)
            let activityVC = UIActivityViewController(activityItems: [fileURL], applicationActivities: nil)
            if let presenter = Self.topViewController() {
                if let popover = activityVC.popoverPresentationController {
                    popover.sourceView = presenter.view
                    popover.sourceRect = CGRect(
                        x: presenter.view.bounds.midX,
                        y: presenter.view.bounds.midY,
                        width: 0,
                        height: 0
                    )
                    popover.permittedArrowDirections = []
                }
                presenter.present(activityVC, animated: true)
            }
        } catch {
            // Ignore temporary file export failure
        }
    }

    func clearWebsiteData(completion: @escaping @MainActor () -> Void) {
        let types = WKWebsiteDataStore.allWebsiteDataTypes()
        WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast) {
            Task { @MainActor in
                completion()
            }
        }
    }

    static func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let keyWindow = scenes
            .flatMap(\.windows)
            .first(where: \.isKeyWindow)
        var top = keyWindow?.rootViewController
        while let presented = top?.presentedViewController {
            top = presented
        }
        return top
    }
}

struct TupTakipWebView: UIViewRepresentable {
    let url: URL
    let allowedHost: String?
    @ObservedObject var controller: WebViewController
    let onBridgeAction: (BridgeAction) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(
            allowedHost: allowedHost,
            controller: controller,
            onBridgeAction: onBridgeAction
        )
    }

    func makeUIView(context: Context) -> WKWebView {
        let userContentController = WKUserContentController()
        let script = WKUserScript(
            source: WebBridge.injectionScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        userContentController.addUserScript(script)
        userContentController.add(
            WeakScriptMessageHandler(delegate: context.coordinator),
            name: WebBridge.handlerName
        )

        let config = WKWebViewConfiguration()
        config.userContentController = userContentController
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = false

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.051, green: 0.055, blue: 0.071, alpha: 1.0)
        webView.scrollView.backgroundColor = UIColor(red: 0.051, green: 0.055, blue: 0.071, alpha: 1.0)
        webView.scrollView.contentInsetAdjustmentBehavior = .automatic
        let appVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "2.0.0"
        webView.customUserAgent = "TupTakip-iOS/\(appVersion) (xtool) Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"

        let refreshControl = UIRefreshControl()
        refreshControl.tintColor = UIColor(red: 0.376, green: 0.647, blue: 0.980, alpha: 1.0)
        refreshControl.addTarget(
            context.coordinator,
            action: #selector(Coordinator.handlePullToRefresh(_:)),
            for: .valueChanged
        )
        webView.scrollView.refreshControl = refreshControl

        controller.webView = webView
        context.coordinator.loadedURL = url
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        context.coordinator.allowedHost = allowedHost
        if context.coordinator.loadedURL != url {
            context.coordinator.loadedURL = url
            controller.load(url: url)
        }
    }

    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: WebBridge.handlerName)
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        var allowedHost: String?
        var loadedURL: URL?
        private let controller: WebViewController
        private let onBridgeAction: (BridgeAction) -> Void

        init(
            allowedHost: String?,
            controller: WebViewController,
            onBridgeAction: @escaping (BridgeAction) -> Void
        ) {
            self.allowedHost = allowedHost
            self.controller = controller
            self.onBridgeAction = onBridgeAction
        }

        @objc func handlePullToRefresh(_ sender: UIRefreshControl) {
            controller.reload()
            sender.endRefreshing()
        }

        // MARK: - WKScriptMessageHandler
        func userContentController(
            _ userContentController: WKUserContentController,
            didReceive message: WKScriptMessage
        ) {
            guard message.name == WebBridge.handlerName,
                  let action = WebBridge.parseMessage(message.body) else {
                return
            }
            onBridgeAction(action)
        }

        // MARK: - WKNavigationDelegate
        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            controller.isLoading = true
            controller.loadErrorMessage = nil
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            controller.isLoading = false
            controller.hasCompletedInitialLoad = true
            controller.loadErrorMessage = nil
            webView.scrollView.refreshControl?.endRefreshing()
        }

        func webView(
            _ webView: WKWebView,
            didFailProvisionalNavigation navigation: WKNavigation!,
            withError error: Error
        ) {
            handleLoadError(error, webView: webView)
        }

        func webView(
            _ webView: WKWebView,
            didFail navigation: WKNavigation!,
            withError error: Error
        ) {
            handleLoadError(error, webView: webView)
        }

        private func handleLoadError(_ error: Error, webView: WKWebView) {
            let nsError = error as NSError
            if nsError.code == NSURLErrorCancelled { return }
            controller.isLoading = false
            controller.loadErrorMessage = error.localizedDescription
            webView.scrollView.refreshControl?.endRefreshing()
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void
        ) {
            guard let targetURL = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }

            let scheme = targetURL.scheme?.lowercased() ?? ""
            if scheme == "tel" || scheme == "mailto" {
                UIApplication.shared.open(targetURL)
                decisionHandler(.cancel)
                return
            }

            if navigationAction.targetFrame == nil, (scheme == "http" || scheme == "https") {
                UIApplication.shared.open(targetURL)
                decisionHandler(.cancel)
                return
            }

            if (scheme == "http" || scheme == "https"),
               let allowedHost,
               let targetHost = targetURL.host,
               targetHost.caseInsensitiveCompare(allowedHost) != .orderedSame,
               navigationAction.navigationType == .linkActivated {
                UIApplication.shared.open(targetURL)
                decisionHandler(.cancel)
                return
            }

            decisionHandler(.allow)
        }

        // MARK: - WKUIDelegate (Camera permission + Native JS Dialogs)
        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping @MainActor @Sendable (WKPermissionDecision) -> Void
        ) {
            if let allowedHost, origin.host.caseInsensitiveCompare(allowedHost) == .orderedSame {
                decisionHandler(.grant)
            } else {
                decisionHandler(.prompt)
            }
        }

        func webView(
            _ webView: WKWebView,
            runJavaScriptAlertPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping @MainActor @Sendable () -> Void
        ) {
            guard let presenter = WebViewController.topViewController() else {
                completionHandler()
                return
            }
            let alert = UIAlertController(title: "TüpTakip", message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Tamam", style: .default) { _ in
                completionHandler()
            })
            presenter.present(alert, animated: true)
        }

        func webView(
            _ webView: WKWebView,
            runJavaScriptConfirmPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping @MainActor @Sendable (Bool) -> Void
        ) {
            guard let presenter = WebViewController.topViewController() else {
                completionHandler(false)
                return
            }
            let alert = UIAlertController(title: "TüpTakip", message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Vazgeç", style: .cancel) { _ in
                completionHandler(false)
            })
            alert.addAction(UIAlertAction(title: "Onayla", style: .default) { _ in
                completionHandler(true)
            })
            presenter.present(alert, animated: true)
        }
    }
}

@MainActor
private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var delegate: (any WKScriptMessageHandler)?

    init(delegate: any WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}
