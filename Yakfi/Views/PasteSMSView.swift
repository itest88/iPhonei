import SwiftUI
import SwiftData
import UIKit
import YakfiCore

/// Paste a bank SMS by hand, see what was read, then save it.
struct PasteSMSView: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss

    @State private var text = ""
    @State private var resultMessage: String?

    private var parsed: Result<ParsedTransaction, BankSMSParseError> {
        BankSMSParser.parse(text)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextEditor(text: $text)
                        .frame(minHeight: 140)
                        .font(.callout)
                    Button {
                        text = UIPasteboard.general.string ?? ""
                    } label: {
                        Label("لصق من الحافظة", systemImage: "doc.on.clipboard")
                    }
                } header: {
                    Text("نص رسالة البنك")
                } footer: {
                    Text("انسخ رسالة العملية من تطبيق الرسائل والصقها هنا.")
                }

                if !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    Section("ما فهمته من الرسالة") {
                        switch parsed {
                        case .success(let tx):
                            LabeledContent("المبلغ", value: MoneyFormat.string(tx.amount, currency: tx.currency))
                            LabeledContent("النوع", value: tx.kind.arabicTitle)
                            LabeledContent("التاجر", value: tx.merchant ?? "—")
                            LabeledContent("الفئة", value: tx.category.arabicTitle)
                            if let card = tx.cardLast4 {
                                LabeledContent("البطاقة", value: "•••• \(card)")
                            }
                            if !tx.kind.countsAsSpending {
                                Text(tx.kind.addsToBudget ? "سيُضاف المبلغ إلى ميزانيتك." : "لن يُحسب من الصرف اليومي.")
                                    .font(.footnote)
                                    .foregroundStyle(.secondary)
                            }
                        case .failure(let error):
                            Label(LedgerWriter.message(for: error), systemImage: "exclamationmark.circle")
                                .foregroundStyle(Theme.warning)
                        }
                    }
                }

                if let resultMessage {
                    Section { Text(resultMessage).foregroundStyle(.secondary) }
                }
            }
            .navigationTitle("لصق رسالة بنك")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("إلغاء") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("سجّل", action: save).disabled((try? parsed.get()) == nil)
                }
            }
        }
        .environment(\.layoutDirection, .rightToLeft)
    }

    private func save() {
        switch LedgerWriter.addSMS(text, context: context) {
        case .added: dismiss()
        case .duplicate: resultMessage = "هذه العملية مسجّلة مسبقًا."
        case .failed(let error): resultMessage = LedgerWriter.message(for: error)
        }
    }
}
