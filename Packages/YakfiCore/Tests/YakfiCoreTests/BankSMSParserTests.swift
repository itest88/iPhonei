import XCTest
@testable import YakfiCore

/// Sample messages follow the common layouts of Saudi banks. Card and account
/// numbers are made up.
final class BankSMSParserTests: XCTestCase {

    private func parse(_ text: String, file: StaticString = #filePath, line: UInt = #line) -> ParsedTransaction? {
        switch BankSMSParser.parse(text) {
        case .success(let tx): return tx
        case .failure(let error):
            XCTFail("Expected a transaction, got \(error)", file: file, line: line)
            return nil
        }
    }

    func testMultiLinePOSPurchaseWithLabels() {
        let sms = """
        شراء عبر نقاط البيع
        بطاقة:4321;مدى-ابل باي
        مبلغ:SAR 45.50
        لدى:STARBUCKS
        في:2026-11-30 14:22
        """
        let tx = parse(sms)
        XCTAssertEqual(tx?.amount, Decimal(string: "45.50"))
        XCTAssertEqual(tx?.currency, "SAR")
        XCTAssertEqual(tx?.kind, .purchase)
        XCTAssertEqual(tx?.merchant, "STARBUCKS")
        XCTAssertEqual(tx?.cardLast4, "4321")
        XCTAssertEqual(tx?.category, .food)
    }

    func testMerchantWrittenAsFromLabel() {
        let sms = """
        شراء
        عبر:*7788 مدى-Apple Pay
        بـ:SAR 120
        من:PANDA RETAIL CO
        في:26/11/30 13:05
        """
        let tx = parse(sms)
        XCTAssertEqual(tx?.amount, 120)
        XCTAssertEqual(tx?.merchant, "PANDA RETAIL CO")
        XCTAssertEqual(tx?.cardLast4, "7788")
        XCTAssertEqual(tx?.category, .groceries)
    }

    func testAccountNumberIsNotTakenAsMerchant() {
        let sms = """
        شراء إنترنت
        بطاقة:1234;فيزا
        من:5678
        مبلغ:SAR 89.99
        لدى:NOON
        """
        let tx = parse(sms)
        XCTAssertEqual(tx?.merchant, "NOON")
        XCTAssertEqual(tx?.category, .shopping)
    }

    func testBalanceIsIgnored() {
        let sms = """
        شراء
        مبلغ: 30.00 SAR
        لدى: Jahez
        الرصيد: 1,250.75 SAR
        """
        XCTAssertEqual(parse(sms)?.amount, 30)
    }

    func testSingleLineWithBalance() {
        let sms = "تم خصم مبلغ 75.25 ريال من بطاقتك المنتهية بـ 9012 لدى ALDREES 4 بتاريخ 30/11، رصيدك 400 ريال"
        let tx = parse(sms)
        XCTAssertEqual(tx?.amount, Decimal(string: "75.25"))
        XCTAssertEqual(tx?.kind, .purchase)
        XCTAssertEqual(tx?.cardLast4, "9012")
        XCTAssertEqual(tx?.merchant, "ALDREES 4")
        XCTAssertEqual(tx?.category, .transport)
    }

    func testArabicIndicDigits() {
        let sms = "شراء بمبلغ ١٬٢٣٤٫٥٠ ر.س لدى ايكيا"
        let tx = parse(sms)
        XCTAssertEqual(tx?.amount, Decimal(string: "1234.50"))
        XCTAssertEqual(tx?.merchant, "ايكيا")
    }

    func testThousandsSeparator() {
        XCTAssertEqual(parse("شراء\nمبلغ: SAR 2,499.00\nلدى: EXTRA")?.amount, 2499)
    }

    func testIncomingTransfer() {
        let sms = """
        حوالة واردة
        مبلغ: SAR 5,000
        من: محمد أحمد
        إلى حساب: **3344
        """
        let tx = parse(sms)
        XCTAssertEqual(tx?.kind, .incoming)
        XCTAssertEqual(tx?.amount, 5000)
        XCTAssertEqual(tx?.merchant, "محمد أحمد")
        XCTAssertEqual(tx?.kind.countsAsSpending, false)
    }

    func testOutgoingTransfer() {
        let sms = "حوالة صادرة\nمبلغ: 300 SAR\nإلى: خالد\nرسوم: 0.58 SAR"
        let tx = parse(sms)
        XCTAssertEqual(tx?.kind, .outgoingTransfer)
        XCTAssertEqual(tx?.amount, 300)
        XCTAssertEqual(tx?.merchant, "خالد")
        XCTAssertEqual(tx?.category, .transfers)
    }

    func testRefund() {
        let tx = parse("استرداد مبلغ\nمبلغ: SAR 59\nلدى: SHEIN")
        XCTAssertEqual(tx?.kind, .refund)
        XCTAssertEqual(tx?.amount, 59)
    }

    func testCreditCardPaymentIsNotSpending() {
        let tx = parse("سداد بطاقة ائتمانية\nبطاقة: **5566\nمبلغ: SAR 1,000")
        XCTAssertEqual(tx?.kind, .cardPayment)
        XCTAssertEqual(tx?.kind.countsAsSpending, false)
    }

    func testWalletTopUpIsNotSpending() {
        let tx = parse("شحن محفظة\nمبلغ: 200 ريال\nمن بطاقة: *1122")
        XCTAssertEqual(tx?.kind, .walletTopUp)
        XCTAssertEqual(tx?.kind.countsAsSpending, false)
    }

    func testATMWithdrawal() {
        let tx = parse("سحب نقدي من الصراف\nمبلغ: SAR 500\nبطاقة: *4321")
        XCTAssertEqual(tx?.kind, .withdrawal)
        XCTAssertEqual(tx?.kind.countsAsSpending, true)
    }

    func testDebitPhrasedAsWithdrawalIsAPurchase() {
        XCTAssertEqual(parse("تم سحب مبلغ 40 ريال من بطاقتك لدى HungerStation")?.kind, .purchase)
    }

    func testBillPayment() {
        let tx = parse("سداد فاتورة\nالمفوتر: STC\nمبلغ: SAR 230")
        XCTAssertEqual(tx?.kind, .billPayment)
        XCTAssertEqual(tx?.category, .bills)
    }

    func testTabbyInstallment() {
        let tx = parse("شراء\nمبلغ: SAR 150.00\nلدى: Tabby")
        XCTAssertEqual(tx?.bnplProvider, "tabby")
        XCTAssertEqual(tx?.category, .installments)
        XCTAssertEqual(tx?.kind, .purchase)
    }

    func testEnglishMessageWithForeignCurrency() {
        let sms = "Purchase of USD 12.99 with card ending 4455 at NETFLIX.COM on 30-11-2026"
        let tx = parse(sms)
        XCTAssertEqual(tx?.amount, Decimal(string: "12.99"))
        XCTAssertEqual(tx?.currency, "USD")
        XCTAssertEqual(tx?.cardLast4, "4455")
        XCTAssertEqual(tx?.merchant, "NETFLIX.COM")
        XCTAssertEqual(tx?.category, .entertainment)
    }

    func testForeignPurchasePrefersLocalEquivalent() {
        let sms = "شراء دولي\nمبلغ: USD 20.00\nبما يعادل: SAR 75.40\nلدى: AMAZON.COM"
        let tx = parse(sms)
        XCTAssertEqual(tx?.amount, Decimal(string: "75.40"))
        XCTAssertEqual(tx?.currency, "SAR")
    }

    func testOTPIsRejected() {
        let result = BankSMSParser.parse("رمز التحقق 482913 لعملية شراء بمبلغ 300 ريال. لا تشارك الرمز مع أحد")
        XCTAssertEqual(result, .failure(.notATransaction))
    }

    func testNoAmount() {
        XCTAssertEqual(BankSMSParser.parse("مرحبا بك في البنك"), .failure(.amountNotFound))
        XCTAssertEqual(BankSMSParser.parse("   "), .failure(.empty))
    }

    func testShortLatinKeywordNeedsWholeWord() {
        XCTAssertEqual(SpendCategory.guess(merchant: "SECOND CUP", kind: .purchase), .other)
        XCTAssertEqual(SpendCategory.guess(merchant: "STC PAY", kind: .purchase), .bills)
    }
}
