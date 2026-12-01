import SwiftUI
import SwiftData
import YakfiCore

/// Adds a new transaction (`entry == nil`) or edits an existing one.
struct EntryFormView: View {
    let entry: LedgerEntry?

    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss

    @State private var amountText = ""
    @State private var kind: TransactionKind = .purchase
    @State private var category: SpendCategory = .other
    @State private var merchant = ""
    @State private var note = ""
    @State private var date = Date()
    @State private var categoryTouched = false
    @State private var loaded = false
    @State private var confirmDelete = false

    private var amount: Decimal? {
        guard let value = MoneyFormat.parse(amountText), value > 0 else { return nil }
        return value
    }

    var body: some View {
        Form {
            Section {
                AmountField(title: "المبلغ", text: $amountText)
                Picker("النوع", selection: $kind) {
                    ForEach(TransactionKind.allCases, id: \.self) { kind in
                        Label(kind.arabicTitle, systemImage: kind.symbolName).tag(kind)
                    }
                }
                if !kind.countsAsSpending {
                    Text(kind.addsToBudget ? "يُضاف هذا المبلغ إلى ميزانيتك." : "لا يُحسب هذا النوع من الصرف اليومي.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }

            Section {
                TextField(kind == .incoming ? "المرسل" : "التاجر أو الوصف", text: $merchant)
                    .onChange(of: merchant) { _, newValue in
                        guard !categoryTouched else { return }
                        category = SpendCategory.guess(merchant: newValue, kind: kind)
                    }
                Picker("الفئة", selection: Binding(get: { category }, set: { category = $0; categoryTouched = true })) {
                    ForEach(SpendCategory.allCases, id: \.self) { category in
                        Label(category.arabicTitle, systemImage: category.symbolName).tag(category)
                    }
                }
                DatePicker("التاريخ", selection: $date)
                TextField("ملاحظة", text: $note, axis: .vertical)
            }

            if let raw = entry?.rawSMS {
                Section("الرسالة الأصلية") {
                    Text(raw)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .textSelection(.enabled)
                }
            }

            if entry != nil {
                Section {
                    Button("حذف العملية", role: .destructive) { confirmDelete = true }
                }
            }
        }
        .navigationTitle(entry == nil ? "عملية جديدة" : "تعديل العملية")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if entry == nil {
                ToolbarItem(placement: .cancellationAction) {
                    Button("إلغاء") { dismiss() }
                }
            }
            ToolbarItem(placement: .confirmationAction) {
                Button("حفظ", action: save).disabled(amount == nil)
            }
        }
        .confirmationDialog("حذف العملية؟", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("حذف", role: .destructive) {
                if let entry {
                    context.delete(entry)
                    LedgerWriter.save(context)
                }
                dismiss()
            }
        }
        .onAppear(perform: load)
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        guard let entry else { return }
        amountText = MoneyFormat.number(entry.amount).replacingOccurrences(of: ",", with: "")
        kind = entry.kind
        category = entry.category
        merchant = entry.merchant
        note = entry.note
        date = entry.date
        categoryTouched = true
    }

    private func save() {
        guard let amount else { return }
        if let entry {
            entry.amount = amount
            entry.kind = kind
            entry.category = category
            entry.merchant = merchant.trimmingCharacters(in: .whitespaces)
            entry.note = note
            entry.date = date
        } else {
            context.insert(LedgerEntry(amount: amount, kind: kind, category: category,
                                       merchant: merchant.trimmingCharacters(in: .whitespaces),
                                       note: note, date: date))
        }
        LedgerWriter.save(context)
        dismiss()
    }
}
