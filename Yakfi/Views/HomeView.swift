import Combine
import SwiftUI
import SwiftData
import YakfiCore

struct HomeView: View {
    @Query(sort: \LedgerEntry.date, order: .reverse) private var entries: [LedgerEntry]
    @Query private var commitments: [Commitment]
    @Environment(\.scenePhase) private var scenePhase

    // Read so the view refreshes when settings change.
    @AppStorage(SettingsKey.income, store: .shared) private var income = ""
    @AppStorage(SettingsKey.payday, store: .shared) private var payday = 27
    @AppStorage(SettingsKey.savings, store: .shared) private var savings = ""
    @AppStorage(SettingsKey.incomeIsVariable, store: .shared) private var incomeIsVariable = false
    @AppStorage(SettingsKey.countIncoming, store: .shared) private var countIncoming = true

    @State private var now = Date()
    @State private var showPaste = false
    @State private var showAdd = false

    private var snapshot: BudgetSnapshot {
        BudgetService.snapshot(entries: entries, commitments: commitments, now: now)
    }

    private var todayEntries: [LedgerEntry] {
        let start = Calendar.current.startOfDay(for: now)
        return entries.filter { $0.date >= start }
    }

    var body: some View {
        let current = snapshot
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    AllowanceRing(snapshot: current)
                        .padding(.top, 8)

                    if current.isOverCycle {
                        Label("صرفت أكثر من ميزانية الدورة كاملة. راجع مصاريفك أو التزاماتك.",
                              systemImage: "exclamationmark.triangle.fill")
                            .font(.footnote)
                            .foregroundStyle(Theme.negative)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Theme.negative.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
                    }

                    HStack(spacing: 10) {
                        StatTile(title: "باقي للراتب", value: "\(current.daysRemaining) يوم")
                        StatTile(title: "المتبقي للدورة", value: MoneyFormat.string(current.remainingInCycle),
                                 tint: current.remainingInCycle < 0 ? Theme.negative : .primary)
                        StatTile(title: "صرفت هذه الدورة", value: MoneyFormat.string(current.spentInCycle))
                    }

                    HStack(spacing: 12) {
                        Button {
                            showPaste = true
                        } label: {
                            Label("لصق رسالة بنك", systemImage: "doc.on.clipboard")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.borderedProminent)

                        Button {
                            showAdd = true
                        } label: {
                            Label("إضافة يدوية", systemImage: "plus")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.bordered)
                    }
                    .controlSize(.large)

                    VStack(alignment: .leading, spacing: 8) {
                        Text("عمليات اليوم")
                            .font(.headline)
                        if todayEntries.isEmpty {
                            Text("لا توجد عمليات اليوم بعد.")
                                .foregroundStyle(.secondary)
                                .frame(maxWidth: .infinity, alignment: .center)
                                .padding(.vertical, 24)
                        } else {
                            ForEach(todayEntries) { entry in
                                NavigationLink(value: entry) {
                                    EntryRow(entry: entry)
                                }
                                .buttonStyle(.plain)
                                Divider()
                            }
                        }
                    }
                }
                .padding()
            }
            .navigationTitle("يكفي")
            .navigationDestination(for: LedgerEntry.self) { entry in
                EntryFormView(entry: entry)
            }
            .sheet(isPresented: $showPaste) { PasteSMSView() }
            .sheet(isPresented: $showAdd) {
                NavigationStack { EntryFormView(entry: nil) }
            }
            .refreshable { now = Date() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { now = Date() }
            }
            .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
                now = Date()
            }
        }
    }
}

#Preview {
    HomeView().modelContainer(SharedStore.preview)
}
