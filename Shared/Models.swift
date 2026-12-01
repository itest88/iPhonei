import Foundation
import SwiftData
import YakfiCore

/// One money movement: a purchase, a refund, an incoming transfer...
/// Named `LedgerEntry` to avoid clashing with SwiftUI's `Transaction`.
@Model
final class LedgerEntry {
    var id: UUID = UUID()
    var amount: Decimal = 0
    var currency: String = "SAR"
    var kindRaw: String = TransactionKind.purchase.rawValue
    var categoryRaw: String = SpendCategory.other.rawValue
    var merchant: String = ""
    var note: String = ""
    var date: Date = Date()
    var cardLast4: String?
    var bnplProvider: String?
    /// The original SMS, kept so the user can check what was read.
    var rawSMS: String?
    /// "sms" or "manual".
    var source: String = "manual"

    init(amount: Decimal, currency: String = "SAR", kind: TransactionKind, category: SpendCategory,
         merchant: String = "", note: String = "", date: Date = .now, cardLast4: String? = nil,
         bnplProvider: String? = nil, rawSMS: String? = nil, source: String = "manual") {
        self.id = UUID()
        self.amount = amount
        self.currency = currency
        self.kindRaw = kind.rawValue
        self.categoryRaw = category.rawValue
        self.merchant = merchant
        self.note = note
        self.date = date
        self.cardLast4 = cardLast4
        self.bnplProvider = bnplProvider
        self.rawSMS = rawSMS
        self.source = source
    }

    var kind: TransactionKind {
        get { TransactionKind(rawValue: kindRaw) ?? .purchase }
        set { kindRaw = newValue.rawValue }
    }

    var category: SpendCategory {
        get { SpendCategory(rawValue: categoryRaw) ?? .other }
        set { categoryRaw = newValue.rawValue }
    }

    var displayTitle: String {
        merchant.isEmpty ? kind.arabicTitle : merchant
    }

    var budgetEntry: BudgetEntry {
        BudgetEntry(amount: amount, kind: kind, date: date)
    }
}

enum CommitmentKind: String, CaseIterable, Codable {
    case rent, installment, bill, subscription, other

    var arabicTitle: String {
        switch self {
        case .rent: return "إيجار"
        case .installment: return "قسط"
        case .bill: return "فاتورة"
        case .subscription: return "اشتراك"
        case .other: return "أخرى"
        }
    }

    var symbolName: String {
        switch self {
        case .rent: return "house"
        case .installment: return "calendar.badge.clock"
        case .bill: return "bolt"
        case .subscription: return "repeat"
        case .other: return "pin"
        }
    }
}

/// A fixed monthly payment set aside at the start of every cycle.
@Model
final class Commitment {
    var id: UUID = UUID()
    var name: String = ""
    var amount: Decimal = 0
    /// Day of the month the payment is due (1...31).
    var dueDay: Int = 1
    var kindRaw: String = CommitmentKind.other.rawValue
    var isActive: Bool = true
    /// Last month of an installment plan. Nil for open-ended commitments.
    var endDate: Date?
    var createdAt: Date = Date()

    init(name: String, amount: Decimal, dueDay: Int, kind: CommitmentKind, endDate: Date? = nil) {
        self.id = UUID()
        self.name = name
        self.amount = amount
        self.dueDay = dueDay
        self.kindRaw = kind.rawValue
        self.endDate = endDate
        self.createdAt = .now
    }

    var kind: CommitmentKind {
        get { CommitmentKind(rawValue: kindRaw) ?? .other }
        set { kindRaw = newValue.rawValue }
    }

    /// Counted in a cycle if active and not finished before the cycle starts.
    func applies(to cycle: BudgetCycle) -> Bool {
        guard isActive else { return false }
        if let endDate { return endDate >= cycle.start }
        return true
    }
}
