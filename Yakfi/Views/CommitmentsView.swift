import SwiftUI
import SwiftData
import YakfiCore

struct CommitmentsView: View {
    @Query(sort: \Commitment.dueDay) private var commitments: [Commitment]
    @Environment(\.modelContext) private var context
    @AppStorage(SettingsKey.remindCommitments, store: .shared) private var remind = true

    @State private var editing: Commitment?
    @State private var showAdd = false

    private var cycle: BudgetCycle { BudgetService.currentCycle() }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    LabeledContent("مجموع التزامات هذه الدورة") {
                        Text(MoneyFormat.string(BudgetService.commitmentsTotal(commitments, cycle: cycle)))
                            .bold()
                    }
                } footer: {
                    Text("تُخصم الالتزامات من ميزانيتك في بداية كل دورة، فلا تُحسب مرة أخرى عند سدادها.")
                }

                Section {
                    ForEach(commitments) { item in
                        Button { editing = item } label: { row(item) }
                            .buttonStyle(.plain)
                    }
                    .onDelete { offsets in
                        for index in offsets { context.delete(commitments[index]) }
                        try? context.save()
                        rescheduleReminders()
                    }
                }
            }
            .overlay {
                if commitments.isEmpty {
                    ContentUnavailableView("لا توجد التزامات",
                                           systemImage: "calendar.badge.clock",
                                           description: Text("أضف الإيجار والأقساط والفواتير الشهرية."))
                }
            }
            .navigationTitle("الالتزامات")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { showAdd = true } label: { Image(systemName: "plus.circle.fill") }
                }
            }
            .sheet(isPresented: $showAdd, onDismiss: rescheduleReminders) {
                CommitmentFormView(commitment: nil)
            }
            .sheet(item: $editing, onDismiss: rescheduleReminders) { item in
                CommitmentFormView(commitment: item)
            }
        }
    }

    private func row(_ item: Commitment) -> some View {
        HStack(spacing: 12) {
            Image(systemName: item.kind.symbolName)
                .frame(width: 36, height: 36)
                .background(Theme.accent.opacity(0.15), in: Circle())
                .foregroundStyle(Theme.accent)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name)
                HStack(spacing: 6) {
                    Text("يوم \(item.dueDay) من كل شهر")
                    if let end = item.endDate {
                        Text("· ينتهي \(end.formatted(.dateTime.month().year()))")
                    }
                    if !item.applies(to: cycle) {
                        Text("· متوقف")
                    }
                }
                .font(.caption)
                .foregroundStyle(.secondary)
            }
            Spacer()
            Text(MoneyFormat.string(item.amount)).monospacedDigit()
        }
        .contentShape(Rectangle())
        .opacity(item.applies(to: cycle) ? 1 : 0.5)
    }

    private func rescheduleReminders() {
        let active = commitments.filter { $0.applies(to: cycle) }
            .map { (id: $0.id, name: $0.name, amount: MoneyFormat.string($0.amount), dueDay: $0.dueDay) }
        NotificationManager.reschedule(active, enabled: remind)
    }
}

struct CommitmentFormView: View {
    let commitment: Commitment?

    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var amountText = ""
    @State private var dueDay = 1
    @State private var kind: CommitmentKind = .rent
    @State private var isActive = true
    @State private var hasEnd = false
    @State private var endDate = Calendar.current.date(byAdding: .month, value: 12, to: .now) ?? .now
    @State private var loaded = false

    private var amount: Decimal? {
        guard let value = MoneyFormat.parse(amountText), value > 0 else { return nil }
        return value
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("الاسم (مثال: إيجار الشقة)", text: $name)
                    AmountField(title: "المبلغ الشهري", text: $amountText)
                    Picker("النوع", selection: $kind) {
                        ForEach(CommitmentKind.allCases, id: \.self) { kind in
                            Label(kind.arabicTitle, systemImage: kind.symbolName).tag(kind)
                        }
                    }
                    Picker("يوم السداد", selection: $dueDay) {
                        ForEach(1...31, id: \.self) { Text("\($0)").tag($0) }
                    }
                }
                Section {
                    Toggle("له تاريخ انتهاء", isOn: $hasEnd)
                    if hasEnd {
                        DatePicker("آخر قسط", selection: $endDate, displayedComponents: .date)
                    }
                    Toggle("مفعّل", isOn: $isActive)
                } footer: {
                    Text("للأقساط: حدد تاريخ آخر قسط ليتوقف خصمه تلقائيًا بعد انتهائه.")
                }
                if let commitment {
                    Section {
                        Button("حذف الالتزام", role: .destructive) {
                            context.delete(commitment)
                            try? context.save()
                            dismiss()
                        }
                    }
                }
            }
            .navigationTitle(commitment == nil ? "التزام جديد" : "تعديل الالتزام")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("إلغاء") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("حفظ", action: save)
                        .disabled(amount == nil || name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .onAppear(perform: load)
        }
        .environment(\.layoutDirection, .rightToLeft)
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        guard let commitment else { return }
        name = commitment.name
        amountText = MoneyFormat.number(commitment.amount).replacingOccurrences(of: ",", with: "")
        dueDay = commitment.dueDay
        kind = commitment.kind
        isActive = commitment.isActive
        if let end = commitment.endDate {
            hasEnd = true
            endDate = end
        }
    }

    private func save() {
        guard let amount else { return }
        let trimmed = name.trimmingCharacters(in: .whitespaces)
        let target = commitment ?? {
            let new = Commitment(name: trimmed, amount: amount, dueDay: dueDay, kind: kind)
            context.insert(new)
            return new
        }()
        target.name = trimmed
        target.amount = amount
        target.dueDay = dueDay
        target.kind = kind
        target.isActive = isActive
        target.endDate = hasEnd ? endDate : nil
        LedgerWriter.save(context)
        dismiss()
    }
}
