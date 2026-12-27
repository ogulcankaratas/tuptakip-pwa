import Foundation

enum ScannerFramePreset: String, Sendable {
    case square
    case barcode
}

struct OpticalScanResult: Sendable {
    let rawValue: String
    let formatLabel: String
}

enum BridgeAction: Sendable {
    case openScanner(framePreset: ScannerFramePreset)
    case haptic(style: String)
    case printPage
    case shareCsv(filename: String, content: String)
    case openSettings
    case ready
}

enum WebBridge {
    static let handlerName = "tupTakipNative"

    /// Injected at document start so React immediately detects the native xtool iOS container.
    static var injectionScript: String {
        let appVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "2.0.0"
        return """
    (function() {
      if (window.__TUPTAKIP_IOS__) return;
      const post = function(payload) {
        try {
          if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.tupTakipNative) {
            window.webkit.messageHandlers.tupTakipNative.postMessage(payload);
            return true;
          }
        } catch (e) {}
        return false;
      };
      window.__TUPTAKIP_IOS__ = Object.freeze({
        platform: 'ios-xtool',
        version: '\(appVersion)',
        nativeScanner: true,
        nativeShare: true,
        nativePrint: true,
        post: post
      });
      const origPrint = window.print ? window.print.bind(window) : null;
      window.print = function() {
        if (!post({ action: 'print' }) && origPrint) {
          origPrint();
        }
      };
    })();
    """
    }

    static func parseMessage(_ body: Any) -> BridgeAction? {
        guard let dict = body as? [String: Any],
              let action = dict["action"] as? String else {
            return nil
        }

        switch action {
        case "openScanner":
            let presetRaw = (dict["preset"] as? String) ?? "square"
            let preset = ScannerFramePreset(rawValue: presetRaw) ?? .square
            return .openScanner(framePreset: preset)

        case "haptic":
            let style = (dict["style"] as? String) ?? "light"
            return .haptic(style: style)

        case "print":
            return .printPage

        case "shareCsv":
            guard let filename = dict["filename"] as? String,
                  let content = dict["content"] as? String else {
                return nil
            }
            return .shareCsv(filename: filename, content: content)

        case "openSettings":
            return .openSettings

        case "ready":
            return .ready

        default:
            return nil
        }
    }

    static func jsDispatchScan(_ result: OpticalScanResult) -> String {
        let payload: [String: String] = [
            "rawValue": result.rawValue,
            "formatLabel": result.formatLabel
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else {
            return ""
        }
        return """
        (function() {
          const detail = \(json);
          window.dispatchEvent(new CustomEvent('tuptakip:native-scan', { detail: detail }));
          if (typeof window.__onTupTakipNativeScan === 'function') {
            window.__onTupTakipNativeScan(detail);
          }
        })();
        """
    }
}
