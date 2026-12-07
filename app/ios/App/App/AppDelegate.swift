import UIKit
import SwiftUI
import Capacitor
import Reception

@MainActor
class AppDelegate: NSObject, UIApplicationDelegate {
    private var foregroundObserver: NSObjectProtocol?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        configureSupport()
        return true
    }

    /// Reception support chat. Docs for changes: https://reception.sh/llms.txt
    /// Same App ID and colors as android/.../HybridmanApp.java. The app is always dark.
    private func configureSupport() {
        Reception.configure(appId: "app_K02zF9sdxRuqmjkWQzdUdm")
        Reception.shared.appearance.accentColor = Color(red: 0xE0 / 255, green: 0xFB / 255, blue: 0xAC / 255) // --lime
        Reception.shared.appearance.onAccentColor = .black // --black, text on lime buttons
        Reception.shared.appearance.chatBackground = .black // --black, app background
        Reception.shared.appearance.incomingBackground = Color(red: 0x1E / 255, green: 0x1E / 255, blue: 0x1E / 255) // --gray-900
        Reception.shared.appearance.incomingForeground = .white // --white
        Reception.shared.appearance.preferredColorScheme = .dark

        // Registers with APNs only when notifications are already allowed; never asks.
        Task { await Reception.shared.registerForPushIfAuthorized() }
        foregroundObserver = NotificationCenter.default.addObserver(
            forName: UIScene.willEnterForegroundNotification, object: nil, queue: .main
        ) { _ in
            Task { @MainActor in await Reception.shared.registerForPushIfAuthorized() }
        }
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Reception.shared.setPushToken(deviceToken)
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}
