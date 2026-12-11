import UIKit
import Capacitor

/// JavaScript side: src/lib/native-tab-bar.ts (`registerPlugin("NativeTabBar")`).
///
/// `CAPBridgedPlugin` tells Capacitor the JS name and which methods exist.
/// Every method answers through `call.resolve()`, which fulfils the Promise
/// the web code is awaiting.
@objc(NativeTabBarPlugin)
public class NativeTabBarPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeTabBarPlugin"
    public let jsName = "NativeTabBar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSelected", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setHidden", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAppearance", returnType: CAPPluginReturnPromise),
    ]

    private var controller: MainViewController? {
        bridge?.viewController as? MainViewController
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": MainViewController.nativeTabBarSupported])
    }

    // Plugin calls arrive on a background queue; UIKit may only be touched on
    // the main thread, hence DispatchQueue.main.
    @objc func setSelected(_ call: CAPPluginCall) {
        guard let index = call.getInt("index") else {
            call.reject("index fehlt")
            return
        }
        DispatchQueue.main.async { [weak self] in
            self?.controller?.select(index: index)
            call.resolve()
        }
    }

    @objc func setHidden(_ call: CAPPluginCall) {
        let hidden = call.getBool("hidden") ?? false
        DispatchQueue.main.async { [weak self] in
            self?.controller?.setTabBarHidden(hidden)
            call.resolve()
        }
    }

    /// Light/dark choice from the settings page. Set on the window, so the
    /// tab bar, status bar, keyboard and system sheets all follow it.
    /// `.unspecified` hands the decision back to the iPhone's own setting.
    @objc func setAppearance(_ call: CAPPluginCall) {
        let style: UIUserInterfaceStyle
        switch call.getString("style") {
        case "light": style = .light
        case "dark": style = .dark
        default: style = .unspecified
        }
        DispatchQueue.main.async {
            // Set it on every window of the app rather than the web view's
            // window, which can still be nil if JS calls this very early.
            for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
                scene.windows.forEach { $0.overrideUserInterfaceStyle = style }
            }
            call.resolve()
        }
    }
}
