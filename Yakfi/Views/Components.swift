import SwiftUI
import YakfiCore

enum Theme {
    static let accent = Color("AccentColor")
    static let positive = Color.green
    static let negative = Color.red
    static let warning = Color.orange

    static func color(for category: SpendCategory) -> Color {
        switch category {
        case .food: return .orange
        case .groceries: return .green
        case .transport: return .blue
        case .shopping: return .pink
        case .bills: return .yellow
        case .entertainment: return .purple
        case .health: return .red
        case .installments: return .teal
        case .transfers: return .indigo
        case .other: return .gray
        }
    }
}

/// The big ring on the home screen: how much of today's allowance is used.
struct AllowanceRing: View {
    let snapshot: BudgetSnapshot

    private var ringColor: Color {
        if snapshot.isOverToday { return Theme.negative }
        if snapshot.todayProgress > 0.8 { return Theme.warning }
        return Theme.accent
    }

    var body: some View {
        ZStack {
            Circle()
                .stroke(Color.secondary.opacity(0.15), lineWidth: 18)
            Circle()
                .trim(from: 0, to: snapshot.isOverToday ? 1 : max(0.001, 1 - snapshot.todayProgress))
                .stroke(ringColor, style: StrokeStyle(lineWidth: 18, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .animation(.easeInOut, value: snapshot.leftToday)
            VStack(spacing: 6) {
                Text(snapshot.isOverToday ? "تجاوزت اليوم بـ" : "المتاح لك اليوم")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Text(MoneyFormat.number(abs(snapshot.leftToday)))
                    .font(.system(size: 46, weight: .bold, design: .rounded))
                    .foregroundStyle(snapshot.isOverToday ? Theme.negative : .primary)
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                Text("ر.س")
                    .font(.headline)
                    .foregroundStyle(.secondary)
                Text("من أصل \(MoneyFormat.string(snapshot.dailyAllowance))")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .padding(30)
        }
        .frame(width: 250, height: 250)
        .accessibilityElement(children: .combine)
    }
}

struct StatTile: View {
    let title: String
    let value: String
    var tint: Color = .primary

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.caption)
                .foregroundStyle(.secondary)
            Text(value)
                .font(.headline)
                .foregroundStyle(tint)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.background.secondary, in: RoundedRectangle(cornerRadius: 14))
    }
}

struct EntryRow: View {
    let entry: LedgerEntry

    private var signedAmount: String {
        let text = MoneyFormat.string(entry.amount, currency: entry.currency)
        if entry.kind.countsAsSpending { return "−\(text)" }
        if entry.kind.addsToBudget { return "+\(text)" }
        return text
    }

    private var amountColor: Color {
        if entry.kind.countsAsSpending { return .primary }
        if entry.kind.addsToBudget { return Theme.positive }
        return .secondary
    }

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: entry.category.symbolName)
                .font(.body)
                .foregroundStyle(Theme.color(for: entry.category))
                .frame(width: 38, height: 38)
                .background(Theme.color(for: entry.category).opacity(0.15), in: Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(entry.displayTitle)
                    .font(.body)
                    .lineLimit(1)
                HStack(spacing: 6) {
                    Text(entry.kind.countsAsSpending ? entry.category.arabicTitle : entry.kind.arabicTitle)
                    if let provider = entry.bnplProvider {
                        Text(provider == "tabby" ? "تابي" : "تمارا")
                            .padding(.horizontal, 6)
                            .background(Color.teal.opacity(0.2), in: Capsule())
                    }
                    if let card = entry.cardLast4 {
                        Text("•\(card)")
                    }
                }
                .font(.caption)
                .foregroundStyle(.secondary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text(signedAmount)
                    .font(.body.monospacedDigit())
                    .foregroundStyle(amountColor)
                Text(entry.date, format: .dateTime.hour().minute())
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 2)
    }
}

/// A text field for money that accepts Arabic or Latin digits.
struct AmountField: View {
    let title: String
    @Binding var text: String

    var body: some View {
        HStack {
            TextField(title, text: $text)
                .keyboardType(.decimalPad)
                .font(.title3.monospacedDigit())
            Text("ر.س").foregroundStyle(.secondary)
        }
    }
}
