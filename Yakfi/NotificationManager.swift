import Foundation
import UserNotifications

/// Monthly reminders for rent, installments and bills.
enum NotificationManager {
    private static let prefix = "commitment-"

    @discardableResult
    static func requestAuthorization() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    /// Replaces all commitment reminders. Each fires at 10:00 on the due day, every month.
    /// Due days after the 28th are moved to the 28th so they fire in every month.
    static func reschedule(_ commitments: [(id: UUID, name: String, amount: String, dueDay: Int)], enabled: Bool) {
        let center = UNUserNotificationCenter.current()
        let prefix = Self.prefix
        center.getPendingNotificationRequests { requests in
            let ours = requests.map(\.identifier).filter { $0.hasPrefix(prefix) }
            center.removePendingNotificationRequests(withIdentifiers: ours)
            guard enabled else { return }

            for item in commitments {
                let content = UNMutableNotificationContent()
                content.title = "تذكير: \(item.name)"
                content.body = "موعد سداد \(item.amount) اليوم."
                content.sound = .default

                var components = DateComponents()
                components.day = min(max(item.dueDay, 1), 28)
                components.hour = 10
                let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: true)
                center.add(UNNotificationRequest(identifier: prefix + item.id.uuidString, content: content, trigger: trigger))
            }
        }
    }
}
