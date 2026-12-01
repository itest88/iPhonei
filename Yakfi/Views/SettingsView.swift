import SwiftUI
import SwiftData
import WidgetKit
import YakfiCore

struct SettingsView: View {
    @Environment(\.modelContext) private var context

    @AppStorage(SettingsKey.income, store: .shared) private var income = ""
    @AppStorage(SettingsKey.incomeIsVariable, store: .shared) private var incomeIsVariable = false
    @AppStorage(SettingsKey.payday, store: .shared) private var payday = 27
    @AppStorage(SettingsKey.savings, store: .shared) private var savings = ""
    @AppStorage(SettingsKey.countIncoming, store: .shared) private var countIncoming = true
    @AppStorage(SettingsKey.remindCommitments, store: .shared) private var remindCommitments = true
    @AppStorage(SettingsKey.hasOnboarded, store: .shared) private var hasOnboarded = true

    @State private var confirmReset = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Toggle("دخلي متغيّر", isOn: $incomeIsVariable)
                    if !incomeIsVariable {
                        AmountField(title: "الراتب الشهري", text: $income)
                    }
                    Picker("يوم نزول الراتب", selection: $payday) {
                        ForEach(1...31, id: \.self) { Text("\($0)").tag($0) }
                    }
                    AmountField(title: "ادخار شهري (اختياري)", text: $savings)
                } header: {
                    Text("الدخل")
                } footer: {
                    Text(incomeIsVariable
                         ? "مع الدخل المتغيّر تُبنى الميزانية من الحوالات الواردة فعلًا خلال الدورة."
                         : "الدورة تبدأ يوم نزول الراتب وتنتهي قبل الراتب التالي.")
                }

                if !incomeIsVariable {
                    Section {
                        Toggle("أضف الحوالات الواردة للميزانية", isOn: $countIncoming)
                    } footer: {
                        Text("أوقفه إذا كان راتبك يصل كحوالة واردة، حتى لا يُحسب مرتين.")
                    }
                }

                Section("الربط التلقائي") {
                    NavigationLink {
                        ShortcutGuideView()
                    } label: {
                        Label("ربط رسائل البنك عبر الاختصارات", systemImage: "bolt.badge.automatic")
                    }
                }

                Section("التنبيهات") {
                    Toggle("تذكير بمواعيد الالتزامات", isOn: $remindCommitments)
                        .onChange(of: remindCommitments) { _, enabled in
                            if enabled { Task { await NotificationManager.requestAuthorization() } }
                            rescheduleReminders()
                        }
                }

                Section {
                    Label("بياناتك محفوظة على جهازك فقط. لا حساب، ولا خوادم، ولا وصول لحسابك البنكي.",
                          systemImage: "lock.shield")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    if !AppGroup.isAvailable {
                        Label("مجموعة التطبيقات (App Group) غير مفعّلة، لذا لن تظهر بياناتك في الودجت.",
                              systemImage: "exclamationmark.triangle")
                            .font(.footnote)
                            .foregroundStyle(Theme.warning)
                    }
                    Button("مسح كل البيانات", role: .destructive) { confirmReset = true }
                }
            }
            .navigationTitle("الإعدادات")
            .onChange(of: income) { _, _ in WidgetCenter.shared.reloadAllTimelines() }
            .onChange(of: payday) { _, _ in WidgetCenter.shared.reloadAllTimelines() }
            .onChange(of: savings) { _, _ in WidgetCenter.shared.reloadAllTimelines() }
            .onChange(of: incomeIsVariable) { _, _ in WidgetCenter.shared.reloadAllTimelines() }
            .confirmationDialog("مسح كل العمليات والالتزامات؟", isPresented: $confirmReset, titleVisibility: .visible) {
                Button("مسح نهائيًا", role: .destructive, action: resetAll)
            }
        }
    }

    private func rescheduleReminders() {
        let cycle = BudgetService.currentCycle()
        let commitments = (try? context.fetch(FetchDescriptor<Commitment>())) ?? []
        let active = commitments.filter { $0.applies(to: cycle) }
            .map { (id: $0.id, name: $0.name, amount: MoneyFormat.string($0.amount), dueDay: $0.dueDay) }
        NotificationManager.reschedule(active, enabled: remindCommitments)
    }

    private func resetAll() {
        try? context.delete(model: LedgerEntry.self)
        try? context.delete(model: Commitment.self)
        LedgerWriter.save(context)
        NotificationManager.reschedule([], enabled: false)
        hasOnboarded = false
    }
}
