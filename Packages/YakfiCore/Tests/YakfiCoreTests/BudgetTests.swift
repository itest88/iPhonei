import XCTest
@testable import YakfiCore

final class BudgetTests: XCTestCase {
    private var calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Asia/Riyadh")!
        return c
    }()

    private func date(_ y: Int, _ m: Int, _ d: Int, _ h: Int = 12) -> Date {
        calendar.date(from: DateComponents(year: y, month: m, day: d, hour: h))!
    }

    func testCycleAfterPayday() {
        let cycle = BudgetCycle.containing(date(2026, 12, 2), payday: 27, calendar: calendar)
        XCTAssertEqual(cycle.start, date(2026, 11, 27, 0))
        XCTAssertEqual(cycle.end, date(2026, 12, 27, 0))
    }

    func testCycleOnPayday() {
        let cycle = BudgetCycle.containing(date(2026, 12, 27, 0), payday: 27, calendar: calendar)
        XCTAssertEqual(cycle.start, date(2026, 12, 27, 0))
        XCTAssertEqual(cycle.end, date(2027, 1, 27, 0))
    }

    func testPaydayClampedInShortMonth() {
        let cycle = BudgetCycle.containing(date(2027, 2, 15), payday: 31, calendar: calendar)
        XCTAssertEqual(cycle.start, date(2027, 1, 31, 0))
        XCTAssertEqual(cycle.end, date(2027, 2, 28, 0))
    }

    func testDailyAllowance() {
        // Cycle 27 Nov – 27 Dec: on 7 Dec 20 days are left, today included.
        let settings = BudgetSettings(cycleIncome: 10_000, payday: 27, commitments: 3_000, savingsTarget: 1_000)
        let entries = [
            BudgetEntry(amount: 2_000, kind: .purchase, date: date(2026, 11, 28)),
            BudgetEntry(amount: 50, kind: .purchase, date: date(2026, 12, 7, 9)),
            BudgetEntry(amount: 999, kind: .cardPayment, date: date(2026, 12, 1)),   // ignored
            BudgetEntry(amount: 500, kind: .purchase, date: date(2026, 11, 20)),      // previous cycle
        ]
        let s = BudgetCalculator.snapshot(settings: settings, entries: entries, now: date(2026, 12, 7, 15), calendar: calendar)
        XCTAssertEqual(s.daysRemaining, 20)
        XCTAssertEqual(s.dailyAllowance, 200)          // (10000-3000-1000-2000)/20
        XCTAssertEqual(s.spentToday, 50)
        XCTAssertEqual(s.leftToday, 150)
        XCTAssertEqual(s.spentInCycle, 2050)
        XCTAssertEqual(s.remainingInCycle, 3950)
        XCTAssertFalse(s.isOverToday)
        XCTAssertEqual(s.todayProgress, 0.25, accuracy: 0.0001)
    }

    func testRefundAndIncomingTodayRaiseLeftToday() {
        let settings = BudgetSettings(cycleIncome: 3_000, payday: 1)
        let entries = [
            BudgetEntry(amount: 100, kind: .purchase, date: date(2026, 12, 10, 9)),
            BudgetEntry(amount: 40, kind: .refund, date: date(2026, 12, 10, 10)),
        ]
        let s = BudgetCalculator.snapshot(settings: settings, entries: entries, now: date(2026, 12, 10, 18), calendar: calendar)
        // 22 days left (10–31 Dec), allowance 3000/22 = 136.36
        XCTAssertEqual(s.dailyAllowance, Decimal(string: "136.36"))
        XCTAssertEqual(s.leftToday, Decimal(string: "76.36"))
    }

    func testIncomingTransfersCanBeExcluded() {
        let settings = BudgetSettings(cycleIncome: 3_100, payday: 1, countIncomingTransfers: false)
        let entries = [BudgetEntry(amount: 3_100, kind: .incoming, date: date(2026, 12, 1, 8))]
        let s = BudgetCalculator.snapshot(settings: settings, entries: entries, now: date(2026, 12, 1, 9), calendar: calendar)
        XCTAssertEqual(s.dailyAllowance, 100)
    }

    func testVariableIncomeUsesReceivedMoney() {
        let settings = BudgetSettings(cycleIncome: 0, payday: 1)
        let entries = [BudgetEntry(amount: 620, kind: .incoming, date: date(2026, 12, 1, 8))]
        let s = BudgetCalculator.snapshot(settings: settings, entries: entries, now: date(2026, 12, 2), calendar: calendar)
        // 2 Dec – 1 Jan: 30 days left. 620 / 30 = 20.67
        XCTAssertEqual(s.dailyAllowance, Decimal(string: "20.67"))
    }

    func testOverspendingNeverGivesNegativeAllowance() {
        let settings = BudgetSettings(cycleIncome: 1_000, payday: 1)
        let entries = [BudgetEntry(amount: 1_500, kind: .purchase, date: date(2026, 12, 2))]
        let s = BudgetCalculator.snapshot(settings: settings, entries: entries, now: date(2026, 12, 5), calendar: calendar)
        XCTAssertEqual(s.dailyAllowance, 0)
        XCTAssertTrue(s.isOverCycle)
        XCTAssertEqual(s.remainingInCycle, -500)
    }

    func testMoneyFormatting() {
        XCTAssertEqual(MoneyFormat.string(1234.5), "1,234.5 ر.س")
        XCTAssertEqual(MoneyFormat.string(12, currency: "USD"), "12 USD")
        XCTAssertEqual(MoneyFormat.parse("١٢٫٥"), Decimal(string: "12.5"))
        XCTAssertEqual(MoneyFormat.parse("12,5"), Decimal(string: "12.5"))
        XCTAssertEqual(MoneyFormat.parse("1,250"), 1250)
        XCTAssertNil(MoneyFormat.parse("abc"))
    }
}
