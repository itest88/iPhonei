import Foundation
import SwiftData
import YakfiCore

/// Joins stored data and settings into the numbers the app and widget show.
enum BudgetService {
    static var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = .current
        c.locale = Locale(identifier: "ar")
        return c
    }

    static func currentCycle(now: Date = .now) -> BudgetCycle {
        BudgetCycle.containing(now, payday: AppSettings.payday, calendar: calendar)
    }

    static func commitmentsTotal(_ commitments: [Commitment], cycle: BudgetCycle) -> Decimal {
        commitments.filter { $0.applies(to: cycle) }.reduce(0) { $0 + $1.amount }
    }

    static func snapshot(entries: [LedgerEntry], commitments: [Commitment], now: Date = .now) -> BudgetSnapshot {
        let cycle = currentCycle(now: now)
        let settings = AppSettings.budgetSettings(commitments: commitmentsTotal(commitments, cycle: cycle))
        // Foreign-currency entries without a SAR equivalent are left out of the budget.
        let budgetEntries = entries.filter { $0.currency == "SAR" }.map(\.budgetEntry)
        return BudgetCalculator.snapshot(settings: settings, entries: budgetEntries, now: now, calendar: calendar)
    }

    /// Reads the store directly; used by the widget and App Intents.
    static func snapshot(context: ModelContext, now: Date = .now) -> BudgetSnapshot {
        let cycle = currentCycle(now: now)
        let start = cycle.start
        let end = cycle.end
        let entries = (try? context.fetch(FetchDescriptor<LedgerEntry>(
            predicate: #Predicate { $0.date >= start && $0.date < end }))) ?? []
        let commitments = (try? context.fetch(FetchDescriptor<Commitment>())) ?? []
        return snapshot(entries: entries, commitments: commitments, now: now)
    }
}
