import SwiftUI
import SwiftData
import Charts
import YakfiCore

/// Where the money went in the current cycle.
struct InsightsView: View {
    @Query(sort: \LedgerEntry.date, order: .reverse) private var entries: [LedgerEntry]
    @AppStorage(SettingsKey.payday, store: .shared) private var payday = 27

    private struct Slice: Identifiable {
        let category: SpendCategory
        let total: Decimal
        var id: SpendCategory { category }
        var value: Double { NSDecimalNumber(decimal: total).doubleValue }
    }

    private var cycle: BudgetCycle { BudgetService.currentCycle() }

    private var cycleSpending: [LedgerEntry] {
        let cycle = cycle
        return entries.filter { cycle.contains($0.date) && $0.kind.countsAsSpending && $0.currency == "SAR" }
    }

    private var slices: [Slice] {
        Dictionary(grouping: cycleSpending, by: \.category)
            .map { Slice(category: $0.key, total: $0.value.reduce(0) { $0 + $1.amount }) }
            .sorted { $0.total > $1.total }
    }

    private struct MerchantTotal: Identifiable {
        let name: String
        let total: Decimal
        let count: Int
        var id: String { name }
    }

    private var topMerchants: [MerchantTotal] {
        let sorted = Dictionary(grouping: cycleSpending.filter { !$0.merchant.isEmpty }, by: \.merchant)
            .map { MerchantTotal(name: $0.key, total: $0.value.reduce(0) { $0 + $1.amount }, count: $0.value.count) }
            .sorted { $0.total > $1.total }
        return Array(sorted.prefix(5))
    }

    private var total: Decimal { slices.reduce(0) { $0 + $1.total } }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("صرف الدورة الحالية").font(.subheadline).foregroundStyle(.secondary)
                        Text(MoneyFormat.string(total)).font(.title.bold())
                        Text("\(cycle.start.formatted(.dateTime.day().month())) – \(cycle.end.addingTimeInterval(-1).formatted(.dateTime.day().month()))")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    if !slices.isEmpty {
                        Chart(slices) { slice in
                            SectorMark(angle: .value("المبلغ", slice.value), innerRadius: .ratio(0.6), angularInset: 1.5)
                                .foregroundStyle(Theme.color(for: slice.category))
                                .cornerRadius(4)
                        }
                        .frame(height: 220)
                        .padding(.vertical, 8)
                    }
                }

                if slices.isEmpty {
                    ContentUnavailableView("لا يوجد صرف في هذه الدورة", systemImage: "chart.pie")
                } else {
                    Section("حسب الفئة") {
                        ForEach(slices) { slice in
                            HStack {
                                Image(systemName: slice.category.symbolName)
                                    .foregroundStyle(Theme.color(for: slice.category))
                                    .frame(width: 28)
                                Text(slice.category.arabicTitle)
                                Spacer()
                                VStack(alignment: .trailing) {
                                    Text(MoneyFormat.string(slice.total)).monospacedDigit()
                                    Text(percent(slice.total)).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                    Section("أكثر الأماكن صرفًا") {
                        ForEach(topMerchants) { item in
                            HStack {
                                Text(item.name).lineLimit(1)
                                Text("\(item.count)×").font(.caption).foregroundStyle(.secondary)
                                Spacer()
                                Text(MoneyFormat.string(item.total)).monospacedDigit()
                            }
                        }
                    }
                }
            }
            .navigationTitle("التحليل")
        }
    }

    private func percent(_ value: Decimal) -> String {
        guard total > 0 else { return "" }
        let ratio = NSDecimalNumber(decimal: value / total).doubleValue
        return ratio.formatted(.percent.precision(.fractionLength(0)).locale(Locale(identifier: "en")))
    }
}
