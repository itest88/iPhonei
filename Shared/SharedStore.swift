import Foundation
import SwiftData

/// The app and the widget share data through an App Group.
enum AppGroup {
    /// Must match the App Group in both targets' entitlements (see project.yml).
    static let id = "group.com.yakfi.app"

    static var isAvailable: Bool {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: id) != nil
    }
}

extension UserDefaults {
    /// Settings shared with the widget. Falls back to the app's own defaults
    /// when the App Group is not set up (for example with a free developer account).
    static let shared: UserDefaults = UserDefaults(suiteName: AppGroup.id) ?? .standard
}

enum SharedStore {
    static let schema = Schema([LedgerEntry.self, Commitment.self])

    static let container: ModelContainer = {
        let configuration = ModelConfiguration(
            "Yakfi",
            schema: schema,
            isStoredInMemoryOnly: false,
            allowsSave: true,
            groupContainer: AppGroup.isAvailable ? .identifier(AppGroup.id) : .none,
            cloudKitDatabase: .none
        )
        do {
            return try ModelContainer(for: schema, configurations: [configuration])
        } catch {
            fatalError("Could not open the data store: \(error)")
        }
    }()

    /// An in-memory store with sample data, for SwiftUI previews.
    @MainActor
    static let preview: ModelContainer = {
        let configuration = ModelConfiguration(schema: schema, isStoredInMemoryOnly: true)
        let container = try! ModelContainer(for: schema, configurations: [configuration])
        let context = container.mainContext
        let now = Date()
        context.insert(LedgerEntry(amount: 18, kind: .purchase, category: .food, merchant: "ستاربكس", date: now))
        context.insert(LedgerEntry(amount: 245.5, kind: .purchase, category: .groceries, merchant: "PANDA",
                                   date: now.addingTimeInterval(-86_400)))
        context.insert(LedgerEntry(amount: 60, kind: .purchase, category: .transport, merchant: "ALDREES",
                                   date: now.addingTimeInterval(-2 * 86_400)))
        context.insert(Commitment(name: "الإيجار", amount: 2_500, dueDay: 1, kind: .rent))
        return container
    }()
}
