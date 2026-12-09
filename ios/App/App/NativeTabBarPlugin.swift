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
}
