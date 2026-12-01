import Foundation

/// A budget cycle runs from one payday up to (not including) the next one.
public struct BudgetCycle: Equatable, Sendable {
    /// Start of the payday, inclusive.
    public let start: Date
    /// Start of the next payday, exclusive.
    public let end: Date

    public init(start: Date, end: Date) {
        self.start = start
        self.end = end
    }

    public func contains(_ date: Date) -> Bool { date >= start && date < end }

    /// Days left in the cycle, counting `date`'s own day. Never less than 1.
    public func daysRemaining(from date: Date, calendar: Calendar) -> Int {
        let today = calendar.startOfDay(for: date)
        let days = calendar.dateComponents([.day], from: today, to: end).day ?? 1
        return max(1, days)
    }

    public func totalDays(calendar: Calendar) -> Int {
        max(1, calendar.dateComponents([.day], from: start, to: end).day ?? 1)
    }

    /// The cycle that contains `date`, for a salary paid on `payday` (1...31) of each month.
    /// A payday past the end of a short month falls on that month's last day.
    public static func containing(_ date: Date, payday: Int, calendar: Calendar) -> BudgetCycle {
        let day = min(max(payday, 1), 31)
        let thisMonth = paydayDate(inMonthOf: date, payday: day, calendar: calendar)
        if date >= thisMonth {
            let next = calendar.date(byAdding: .month, value: 1, to: firstOfMonth(date, calendar))!
            return BudgetCycle(start: thisMonth, end: paydayDate(inMonthOf: next, payday: day, calendar: calendar))
        } else {
            let previous = calendar.date(byAdding: .month, value: -1, to: firstOfMonth(date, calendar))!
            return BudgetCycle(start: paydayDate(inMonthOf: previous, payday: day, calendar: calendar), end: thisMonth)
        }
    }

    static func firstOfMonth(_ date: Date, _ calendar: Calendar) -> Date {
        calendar.date(from: calendar.dateComponents([.year, .month], from: date))!
    }

    static func paydayDate(inMonthOf date: Date, payday: Int, calendar: Calendar) -> Date {
        let first = firstOfMonth(date, calendar)
        let daysInMonth = calendar.range(of: .day, in: .month, for: first)!.count
        return calendar.date(byAdding: .day, value: min(payday, daysInMonth) - 1, to: first)!
    }
}

/// A money movement as the budget sees it.
public struct BudgetEntry: Sendable {
    public var amount: Decimal
    public var kind: TransactionKind
    public var date: Date

    public init(amount: Decimal, kind: TransactionKind, date: Date) {
        self.amount = amount
        self.kind = kind
        self.date = date
    }
}

public struct BudgetSettings: Sendable {
    /// Expected income for the cycle. Zero when income varies: then only received money counts.
    public var cycleIncome: Decimal
    public var payday: Int
    /// Rent, installments, bills... set aside at the start of the cycle.
    public var commitments: Decimal
    /// Amount the user wants to keep aside every cycle.
    public var savingsTarget: Decimal
    /// When true, incoming transfers inside the cycle add to the budget.
    /// Turn off if the salary itself arrives as an incoming transfer that is already in `cycleIncome`.
    public var countIncomingTransfers: Bool

    public init(cycleIncome: Decimal, payday: Int, commitments: Decimal = 0, savingsTarget: Decimal = 0,
                countIncomingTransfers: Bool = true) {
        self.cycleIncome = cycleIncome
        self.payday = payday
        self.commitments = commitments
        self.savingsTarget = savingsTarget
        self.countIncomingTransfers = countIncomingTransfers
    }
}

/// What the home screen and the widget show.
public struct BudgetSnapshot: Equatable, Sendable {
    public var cycle: BudgetCycle
    /// Income + extra money − commitments − savings.
    public var spendableForCycle: Decimal
    public var spentInCycle: Decimal
    public var spentToday: Decimal
    /// Money left for the rest of the cycle, today's spending included.
    public var remainingInCycle: Decimal
    /// The allowance for today, set at the start of the day: what was left at midnight ÷ days left.
    public var dailyAllowance: Decimal
    /// What the user can still spend today. Negative when over.
    public var leftToday: Decimal
    public var daysRemaining: Int

    public var isOverToday: Bool { leftToday < 0 }
    public var isOverCycle: Bool { remainingInCycle < 0 }

    /// Share of today's allowance already spent, 0...1.
    public var todayProgress: Double {
        guard dailyAllowance > 0 else { return spentToday > 0 ? 1 : 0 }
        let ratio = NSDecimalNumber(decimal: spentToday / dailyAllowance).doubleValue
        return min(1, max(0, ratio))
    }
}

public enum BudgetCalculator {
    /// Computes today's numbers. Spending made today does not lower today's allowance,
    /// only what is left of it, so the number the user saw this morning stays stable.
    public static func snapshot(settings: BudgetSettings, entries: [BudgetEntry], now: Date,
                                calendar: Calendar = .current) -> BudgetSnapshot {
        let cycle = BudgetCycle.containing(now, payday: settings.payday, calendar: calendar)
        let startOfToday = calendar.startOfDay(for: now)

        var spentBeforeToday: Decimal = 0
        var spentToday: Decimal = 0
        var extraBeforeToday: Decimal = 0
        var extraToday: Decimal = 0

        for entry in entries where cycle.contains(entry.date) {
            let isToday = entry.date >= startOfToday
            if entry.kind.countsAsSpending {
                if isToday { spentToday += entry.amount } else { spentBeforeToday += entry.amount }
            } else if entry.kind == .refund || (entry.kind == .incoming && settings.countIncomingTransfers) {
                // A refund gives back money that was already counted as spent.
                if isToday { extraToday += entry.amount } else { extraBeforeToday += entry.amount }
            }
        }

        let base = settings.cycleIncome - settings.commitments - settings.savingsTarget
        let spendable = base + extraBeforeToday + extraToday
        let leftAtMidnight = base + extraBeforeToday - spentBeforeToday
        let days = cycle.daysRemaining(from: now, calendar: calendar)
        let allowance = max(0, round2(leftAtMidnight / Decimal(days)))
        let leftToday = round2(allowance + extraToday - spentToday)
        let spentInCycle = spentBeforeToday + spentToday

        return BudgetSnapshot(cycle: cycle,
                              spendableForCycle: round2(spendable),
                              spentInCycle: round2(spentInCycle),
                              spentToday: round2(spentToday),
                              remainingInCycle: round2(spendable - spentInCycle),
                              dailyAllowance: allowance,
                              leftToday: leftToday,
                              daysRemaining: days)
    }

    public static func round2(_ value: Decimal) -> Decimal {
        var input = value
        var result = Decimal()
        NSDecimalRound(&result, &input, 2, .plain)
        return result
    }
}
