import Foundation
import SwiftData
import WidgetKit
import YakfiCore

/// Saves transactions and keeps the widget up to date.
enum LedgerWriter {
    enum Outcome {
        case added(LedgerEntry)
        /// The same message was already logged a moment ago (Shortcuts can fire twice).
        case duplicate
        case failed(BankSMSParseError)
    }

    static func addSMS(_ text: String, context: ModelContext, now: Date = .now) -> Outcome {
        switch BankSMSParser.parse(text) {
        case .failure(let error):
            return .failed(error)
        case .success(let parsed):
            if isDuplicate(parsed, rawText: text, context: context, now: now) { return .duplicate }
            let entry = LedgerEntry(amount: parsed.amount, currency: parsed.currency, kind: parsed.kind,
                                    category: parsed.category, merchant: parsed.merchant ?? "", date: now,
                                    cardLast4: parsed.cardLast4, bnplProvider: parsed.bnplProvider,
                                    rawSMS: text, source: "sms")
            context.insert(entry)
            save(context)
            return .added(entry)
        }
    }

    static func save(_ context: ModelContext) {
        try? context.save()
        WidgetCenter.shared.reloadAllTimelines()
    }

    private static func isDuplicate(_ parsed: ParsedTransaction, rawText: String, context: ModelContext,
                                    now: Date) -> Bool {
        let since = now.addingTimeInterval(-10 * 60)
        let descriptor = FetchDescriptor<LedgerEntry>(predicate: #Predicate { $0.date >= since })
        guard let recent = try? context.fetch(descriptor) else { return false }
        let merchant = parsed.merchant ?? ""
        return recent.contains { entry in
            if entry.rawSMS == rawText { return true }
            return entry.amount == parsed.amount && entry.merchant == merchant && entry.kind == parsed.kind
                && abs(entry.date.timeIntervalSince(now)) < 120
        }
    }

    static func message(for error: BankSMSParseError) -> String {
        switch error {
        case .empty: return "الرسالة فارغة."
        case .notATransaction: return "هذه رسالة رمز تحقق أو تنبيه أمني، وليست عملية."
        case .amountNotFound: return "لم أجد مبلغًا في الرسالة. يمكنك إضافة العملية يدويًا."
        }
    }
}
