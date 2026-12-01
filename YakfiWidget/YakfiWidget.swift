import WidgetKit
import SwiftUI
import SwiftData
import YakfiCore

struct AllowanceEntry: TimelineEntry {
    let date: Date
    let snapshot: BudgetSnapshot?
}

struct AllowanceProvider: TimelineProvider {
    func placeholder(in context: Context) -> AllowanceEntry {
        AllowanceEntry(date: .now, snapshot: Self.sample)
    }

    func getSnapshot(in context: Context, completion: @escaping (AllowanceEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : makeEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<AllowanceEntry>) -> Void) {
        let entry = makeEntry()
        // The allowance changes at midnight; the app reloads the widget after every transaction.
        let calendar = Calendar.current
        let nextMidnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: .now)) ?? .now
        completion(Timeline(entries: [entry], policy: .after(nextMidnight.addingTimeInterval(60))))
    }

    private func makeEntry() -> AllowanceEntry {
        guard UserDefaults.shared.bool(forKey: SettingsKey.hasOnboarded) else {
            return AllowanceEntry(date: .now, snapshot: nil)
        }
        let context = ModelContext(SharedStore.container)
        return AllowanceEntry(date: .now, snapshot: BudgetService.snapshot(context: context))
    }

    static var sample: BudgetSnapshot {
        let now = Date()
        return BudgetCalculator.snapshot(
            settings: BudgetSettings(cycleIncome: 9_000, payday: 27, commitments: 3_000),
            entries: [BudgetEntry(amount: 60, kind: .purchase, date: now)],
            now: now)
    }
}

struct AllowanceWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: AllowanceEntry

    var body: some View {
        Group {
            if let snapshot = entry.snapshot {
                content(snapshot)
            } else {
                VStack(spacing: 6) {
                    Image(systemName: "gauge.with.needle")
                    Text("افتح يكفي لإعداد ميزانيتك").font(.caption).multilineTextAlignment(.center)
                }
            }
        }
        .environment(\.layoutDirection, .rightToLeft)
        .containerBackground(.background, for: .widget)
    }

    @ViewBuilder
    private func content(_ s: BudgetSnapshot) -> some View {
        let tint: Color = s.isOverToday ? .red : (s.todayProgress > 0.8 ? .orange : .green)
        switch family {
        case .accessoryInline:
            Text(s.isOverToday ? "تجاوزت بـ \(MoneyFormat.number(-s.leftToday))" : "متاح اليوم \(MoneyFormat.number(s.leftToday))")

        case .accessoryCircular:
            Gauge(value: s.isOverToday ? 0 : 1 - s.todayProgress) {
                Image(systemName: "gauge.with.needle")
            } currentValueLabel: {
                Text(MoneyFormat.number(s.leftToday.rounded0))
                    .minimumScaleFactor(0.5)
            }
            .gaugeStyle(.accessoryCircularCapacity)

        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Text(s.isOverToday ? "تجاوزت اليوم" : "المتاح اليوم").font(.caption2)
                Text(MoneyFormat.string(abs(s.leftToday)))
                    .font(.headline)
                    .minimumScaleFactor(0.6)
                Text("باقي \(s.daysRemaining) يوم للراتب").font(.caption2).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

        case .systemMedium:
            HStack(spacing: 16) {
                smallBody(s, tint: tint)
                Divider()
                VStack(alignment: .leading, spacing: 8) {
                    stat("حد اليوم", MoneyFormat.string(s.dailyAllowance))
                    stat("صرفت اليوم", MoneyFormat.string(s.spentToday))
                    stat("المتبقي للدورة", MoneyFormat.string(s.remainingInCycle))
                }
            }

        default:
            smallBody(s, tint: tint)
        }
    }

    private func smallBody(_ s: BudgetSnapshot, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(s.isOverToday ? "تجاوزت اليوم بـ" : "المتاح لك اليوم")
                .font(.caption)
                .foregroundStyle(.secondary)
            Text(MoneyFormat.number(abs(s.leftToday)))
                .font(.system(size: 34, weight: .bold, design: .rounded))
                .foregroundStyle(s.isOverToday ? .red : .primary)
                .minimumScaleFactor(0.5)
                .lineLimit(1)
            Text("ر.س").font(.caption).foregroundStyle(.secondary)
            Spacer(minLength: 0)
            ProgressView(value: s.todayProgress)
                .tint(tint)
            Text("باقي \(s.daysRemaining) يوم للراتب")
                .font(.caption2)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func stat(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title).font(.caption2).foregroundStyle(.secondary)
            Text(value).font(.subheadline.bold()).lineLimit(1).minimumScaleFactor(0.6)
        }
    }
}

private extension Decimal {
    /// Whole riyals, for the small lock-screen gauge.
    var rounded0: Decimal {
        var input = self
        var result = Decimal()
        NSDecimalRound(&result, &input, 0, .plain)
        return result
    }
}

struct AllowanceWidget: Widget {
    let kind = "AllowanceWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: AllowanceProvider()) { entry in
            AllowanceWidgetView(entry: entry)
        }
        .configurationDisplayName("المتاح اليوم")
        .description("كم تقدر تصرف اليوم، على الشاشة الرئيسية وشاشة القفل.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

@main
struct YakfiWidgetBundle: WidgetBundle {
    var body: some Widget {
        AllowanceWidget()
    }
}
