import UIKit
import Capacitor

/// The app's root screen: Capacitor's web view plus, on iOS 26 and later, the
/// system tab bar drawn natively on top of it.
///
/// Why UIKit's `UITabBar` and not SwiftUI's `TabView`: a `TabView` owns one
/// view per tab, but this app has a single web view that switches pages
/// itself. On iOS, `TabView` is built on the same `UITabBar` anyway, so the
/// bar looks and moves identically: Liquid Glass, the lens on press and drag,
/// the morph between tabs all come from the system, not from our code.
class MainViewController: CAPBridgeViewController, UITabBarDelegate {
    /// Same order and meaning as `tabs` in src/components/layout.tsx.
    private static let tabs: [(title: String, symbol: String)] = [
        ("Home", "house"),
        ("Sport", "dumbbell"),
        ("Ernährung", "flame"),
        ("Ausdauer", "heart.text.square"),
        ("Profil", "person"),
    ]

    private(set) var tabBar: UITabBar?
    /// Set by the plugin when it loads; `weak` so the two never keep each
    /// other alive (a retain cycle would leak both).
    weak var tabBarPlugin: NativeTabBarPlugin?

    static var nativeTabBarSupported: Bool {
        if #available(iOS 26, *) { return true }
        return false
    }

    override func capacitorDidLoad() {
        // A plugin that lives inside the app target (not an npm package) is
        // registered by hand; Capacitor only auto-discovers packaged plugins.
        let plugin = NativeTabBarPlugin()
        tabBarPlugin = plugin
        bridge?.registerPluginInstance(plugin)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // Below iOS 26 the web app keeps drawing its own glass bar.
        guard Self.nativeTabBarSupported else { return }

        let bar = UITabBar()
        bar.items = Self.tabs.enumerated().map { index, tab in
            UITabBarItem(title: tab.title, image: UIImage(systemName: tab.symbol), tag: index)
        }
        bar.selectedItem = bar.items?.first
        bar.delegate = self
        // Hidden until the web layout reports it is mounted (setHidden false),
        // so the bar never floats over the login or consent page.
        bar.isHidden = true
        bar.alpha = 0
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)
        // Pinned to the screen bottom; the bar itself respects the home
        // indicator area (safe area) and floats on iOS 26.
        NSLayoutConstraint.activate([
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bar.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        tabBar = bar
    }

    // MARK: Called from the web app through the plugin

    func select(index: Int) {
        guard let items = tabBar?.items, items.indices.contains(index) else { return }
        tabBar?.selectedItem = items[index]
    }

    /// The state the web app last asked for. Checked instead of `isHidden`,
    /// which only changes when a hide animation completes: a quick hide then
    /// show would otherwise be ignored and leave the bar gone.
    private var wantsHidden = true

    func setTabBarHidden(_ hidden: Bool) {
        guard let bar = tabBar, wantsHidden != hidden else { return }
        wantsHidden = hidden
        if !hidden { bar.isHidden = false }
        UIView.animate(withDuration: 0.25, delay: 0, options: [.beginFromCurrentState], animations: {
            bar.alpha = hidden ? 0 : 1
            bar.transform = hidden ? CGAffineTransform(translationX: 0, y: 40) : .identity
        }, completion: { [weak self] finished in
            // Hidden views take no touches, so the web page's own bottom
            // controls (live training) stay usable. Skipped when a later show
            // interrupted this hide.
            if finished, self?.wantsHidden == true { bar.isHidden = true }
        })
    }

    // MARK: UITabBarDelegate

    func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        tabBarPlugin?.notifyListeners("tabSelected", data: ["index": item.tag])
    }
}
