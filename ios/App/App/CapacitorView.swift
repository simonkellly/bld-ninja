import SwiftUI
import Capacitor
import UIKit

private final class AppBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SolveFilesPlugin())
    }
}

// WKWebView doesn't reliably download blob URLs. Export a copy outside the
// app container so it survives replacing or uninstalling this build.
@objc(SolveFilesPlugin)
final class SolveFilesPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    let identifier = "SolveFilesPlugin"
    let jsName = "SolveFiles"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise)]
    private var pending: CAPPluginCall?
    private var temporaryFile: URL?

    @objc func save(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.pending == nil, let presenter = self.bridge?.viewController,
                  presenter.presentedViewController == nil,
                  let text = call.getString("text") else {
                call.reject("Cannot open Files right now. Please try again.")
                return
            }
            let ext = call.getString("format") == "csv" ? "csv" : "json"
            let stamp = ISO8601DateFormatter().string(from: Date()).replacingOccurrences(of: ":", with: "-")
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("BLD-Ninja-\(stamp).\(ext)")
            do {
                try text.write(to: url, atomically: true, encoding: .utf8)
            } catch {
                call.reject("Could not write the export. Check available storage.")
                return
            }
            self.pending = call
            self.temporaryFile = url
            let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
            picker.delegate = self
            presenter.present(picker, animated: true)
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finish(saved: !urls.isEmpty)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finish(saved: false)
    }

    private func finish(saved: Bool) {
        if let file = temporaryFile { try? FileManager.default.removeItem(at: file) }
        temporaryFile = nil
        pending?.resolve(["saved": saved])
        pending = nil
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AppBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
