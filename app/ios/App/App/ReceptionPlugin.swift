import Capacitor
import Foundation
import Observation
import Reception
import UserNotifications

/// Bridge from the web app to the Reception support chat (configured in AppDelegate).
/// Same JS name, methods and `unread` event as android/.../ReceptionPlugin.java: src/support.ts calls both.
/// Docs for changes: https://reception.sh/llms.txt
///
/// Registered by HybridmanBridgeViewController (CapacitorView.swift): an app-local plugin is not in the
/// CLI's plugin list. It also receives remote pushes from Capacitor's NotificationRouter, which stays the
/// UNUserNotificationCenter delegate so local reminders keep reaching @capacitor/local-notifications.
@objc(ReceptionPlugin)
public class ReceptionPlugin: CAPPlugin, CAPBridgedPlugin, NotificationHandlerProtocol {
    public let identifier = "ReceptionPlugin"
    public let jsName = "Reception"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openChat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getUnreadCount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "identify", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setMetadata", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "registerForPushIfAuthorized", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        bridge?.notificationRouter.pushNotificationHandler = self
        Task { @MainActor [weak self] in self?.observeUnread() }
    }

    /// Re-arming observation (reception.sh/docs/uikit.md): emits the count now and after every change.
    @MainActor private func observeUnread() {
        withObservationTracking {
            let count = Reception.shared.unreadCount
            notifyListeners("unread", data: ["count": count], retainUntilConsumed: true)
        } onChange: { [weak self] in
            Task { @MainActor [weak self] in self?.observeUnread() }
        }
    }

    @objc func openChat(_ call: CAPPluginCall) {
        Task { @MainActor in
            Reception.shared.openChat()
            call.resolve()
        }
    }

    @objc func getUnreadCount(_ call: CAPPluginCall) {
        Task { @MainActor in
            call.resolve(["count": Reception.shared.unreadCount])
        }
    }

    /// A name entered in onboarding, without an account: no user ID, no email.
    @objc func identify(_ call: CAPPluginCall) {
        let raw = call.getString("name")
        let name = (raw?.isEmpty ?? true) ? nil : raw
        Task { @MainActor in
            Reception.shared.identify(userId: nil, name: name, email: nil)
            call.resolve()
        }
    }

    /// The complete set of user details, replacing the previous one. Built by metadataOf() in src/support.ts.
    @objc func setMetadata(_ call: CAPPluginCall) {
        let obj = call.getObject("metadata") ?? [:]
        var map: [String: String] = [:]
        for (k, v) in obj {
            if let s = v as? String { map[k] = s }
        }
        Task { @MainActor in
            Reception.shared.setMetadata(map)
            call.resolve()
        }
    }

    /// After the app's own notification permission flow (src/native.ts); never asks for permission.
    @objc func registerForPushIfAuthorized(_ call: CAPPluginCall) {
        Task { @MainActor in
            await Reception.shared.registerForPushIfAuthorized()
            call.resolve()
        }
    }

    // MARK: NotificationHandlerProtocol (remote notifications only; the app sends no other remote push)

    public func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        let userInfo = notification.request.content.userInfo
        return Self.onMain {
            if Reception.shared.handlePushNotification(userInfo: userInfo, openChat: false) {
                return Reception.shared.isChatOpen ? [] : [.banner, .list, .sound]
            }
            return [.banner, .list, .sound]
        }
    }

    public func didReceive(response: UNNotificationResponse) {
        let userInfo = response.notification.request.content.userInfo
        Self.onMain {
            _ = Reception.shared.handlePushNotification(userInfo: userInfo)
        }
    }

    /// The notification center calls its delegate on the main thread; this keeps Reception's main-actor
    /// API safe if that ever changes, without making the router's completion leave the main thread.
    private static func onMain<T: Sendable>(_ work: @MainActor () -> T) -> T {
        if Thread.isMainThread { return MainActor.assumeIsolated(work) }
        return DispatchQueue.main.sync { MainActor.assumeIsolated(work) }
    }
}
