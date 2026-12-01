import Foundation
import YakfiCore

/// Keys for settings stored in `UserDefaults.shared`.
/// Views read them with `@AppStorage(SettingsKey.x, store: .shared)`.
enum SettingsKey {
    /// Monthly income as a string ("8500.50"), so no precision is lost.
    static let income = "income"
    /// When true, the budget is built from money actually received in the cycle.
    static let incomeIsVariable = "incomeIsVariable"
    static let payday = "payday"
    /// Amount to set aside every cycle, as a string.
    static let savings = "savings"
    /// Add incoming transfers to the budget.
    static let countIncoming = "countIncoming"
    static let hasOnboarded = "hasOnboarded"
    static let remindCommitments = "remindCommitments"
}

enum AppSettings {
    static var defaults: UserDefaults { .shared }

    static func decimal(_ key: String) -> Decimal {
        MoneyFormat.parse(defaults.string(forKey: key) ?? "") ?? 0
    }

    static var payday: Int {
        let value = defaults.integer(forKey: SettingsKey.payday)
        return value == 0 ? 27 : value
    }

    static var countIncoming: Bool {
        defaults.object(forKey: SettingsKey.countIncoming) as? Bool ?? true
    }

    static var incomeIsVariable: Bool {
        defaults.bool(forKey: SettingsKey.incomeIsVariable)
    }

    static func budgetSettings(commitments: Decimal) -> BudgetSettings {
        let variable = incomeIsVariable
        return BudgetSettings(
            cycleIncome: variable ? 0 : decimal(SettingsKey.income),
            payday: payday,
            commitments: commitments,
            savingsTarget: decimal(SettingsKey.savings),
            // With variable income, received money is the income, so it always counts.
            countIncomingTransfers: variable ? true : countIncoming
        )
    }
}
