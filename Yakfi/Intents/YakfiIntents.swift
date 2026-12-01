import AppIntents
import SwiftData
import YakfiCore

/// Used by a Shortcuts automation: "When I receive a message from my bank → Log bank SMS".
struct LogBankSMSIntent: AppIntent {
    static let title: LocalizedStringResource = "سجّل رسالة بنك"
    static let description = IntentDescription("يقرأ رسالة البنك ويسجّل العملية في يكفي ويحدّث المتاح لليوم.")
    static let openAppWhenRun: Bool = false

    @Parameter(title: "نص الرسالة")
    var message: String

    static var parameterSummary: some ParameterSummary {
        Summary("سجّل \(\.$message) في يكفي")
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let context = SharedStore.container.mainContext
        switch LedgerWriter.addSMS(message, context: context) {
        case .added(let entry):
            let snapshot = BudgetService.snapshot(context: context)
            let amount = MoneyFormat.string(entry.amount, currency: entry.currency)
            let left = MoneyFormat.string(snapshot.leftToday)
            let text: String
            if entry.kind.countsAsSpending {
                text = "سُجّل \(amount) – \(entry.displayTitle). المتاح اليوم: \(left)"
            } else {
                text = "سُجّل \(entry.kind.arabicTitle) \(amount). المتاح اليوم: \(left)"
            }
            return .result(dialog: "\(text)")
        case .duplicate:
            return .result(dialog: "هذه العملية مسجّلة مسبقًا.")
        case .failed(let error):
            return .result(dialog: "\(LedgerWriter.message(for: error))")
        }
    }
}

/// "How much can I spend today?" for Siri and Shortcuts.
struct TodayAllowanceIntent: AppIntent {
    static let title: LocalizedStringResource = "كم أقدر أصرف اليوم؟"
    static let description = IntentDescription("يخبرك بالمبلغ المتاح لك اليوم.")
    static let openAppWhenRun: Bool = false

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let snapshot = BudgetService.snapshot(context: SharedStore.container.mainContext)
        let text: String
        if snapshot.isOverToday {
            text = "تجاوزت حد اليوم بـ \(MoneyFormat.string(-snapshot.leftToday))."
        } else {
            text = "المتاح لك اليوم \(MoneyFormat.string(snapshot.leftToday)). باقي \(snapshot.daysRemaining) يوم على الراتب."
        }
        return .result(dialog: "\(text)")
    }
}

struct YakfiShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: LogBankSMSIntent(),
            phrases: ["سجّل رسالة بنك في \(.applicationName)", "Log bank SMS in \(.applicationName)"],
            shortTitle: "سجّل رسالة بنك",
            systemImageName: "text.bubble"
        )
        AppShortcut(
            intent: TodayAllowanceIntent(),
            phrases: ["كم أقدر أصرف اليوم في \(.applicationName)", "How much can I spend today in \(.applicationName)"],
            shortTitle: "المتاح اليوم",
            systemImageName: "gauge.with.needle"
        )
    }
}
