import SwiftUI
import SwiftData
import YakfiCore

struct TransactionsView: View {
    @Query(sort: \LedgerEntry.date, order: .reverse) private var entries: [LedgerEntry]
    @Environment(\.modelContext) private var context

    @State private var search = ""
    @State private var showAdd = false
    @State private var showPaste = false

    private var filtered: [LedgerEntry] {
        let query = search.trimmingCharacters(in: .whitespaces).lowercased()
        guard !query.isEmpty else { return entries }
        return entries.filter {
            $0.merchant.lowercased().contains(query)
                || $0.note.lowercased().contains(query)
                || $0.category.arabicTitle.contains(query)
        }
    }

    private struct DaySection: Identifiable {
        let day: Date
        let entries: [LedgerEntry]
        var id: Date { day }
    }

    /// Entries grouped by calendar day, newest day first.
    private var sections: [DaySection] {
        let calendar = Calendar.current
        let groups = Dictionary(grouping: filtered) { calendar.startOfDay(for: $0.date) }
        return groups.keys.sorted(by: >).map { DaySection(day: $0, entries: groups[$0] ?? []) }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(sections) { section in
                    Section {
                        ForEach(section.entries) { entry in
                            NavigationLink(value: entry) { EntryRow(entry: entry) }
                        }
                        .onDelete { offsets in
                            for index in offsets { context.delete(section.entries[index]) }
                            LedgerWriter.save(context)
                        }
                    } header: {
                        HStack {
                            Text(section.day, format: .dateTime.weekday(.wide).day().month(.wide))
                            Spacer()
                            Text(MoneyFormat.string(daySpending(section.entries)))
                        }
                    }
                }
            }
            .overlay {
                if entries.isEmpty {
                    ContentUnavailableView("لا توجد عمليات",
                                           systemImage: "tray",
                                           description: Text("اربط رسائل البنك من الإعدادات، أو أضف عملية يدويًا."))
                } else if filtered.isEmpty {
                    ContentUnavailableView.search(text: search)
                }
            }
            .searchable(text: $search, prompt: "ابحث عن تاجر أو فئة")
            .navigationTitle("العمليات")
            .navigationDestination(for: LedgerEntry.self) { EntryFormView(entry: $0) }
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button { showAdd = true } label: { Label("إضافة يدوية", systemImage: "plus") }
                        Button { showPaste = true } label: { Label("لصق رسالة بنك", systemImage: "doc.on.clipboard") }
                    } label: {
                        Image(systemName: "plus.circle.fill")
                    }
                }
            }
            .sheet(isPresented: $showAdd) { NavigationStack { EntryFormView(entry: nil) } }
            .sheet(isPresented: $showPaste) { PasteSMSView() }
        }
    }

    private func daySpending(_ entries: [LedgerEntry]) -> Decimal {
        entries.filter { $0.kind.countsAsSpending && $0.currency == "SAR" }.reduce(0) { $0 + $1.amount }
    }
}
