import Foundation

/// A transaction read from a bank or wallet SMS.
public struct ParsedTransaction: Equatable, Sendable {
    public var amount: Decimal
    /// ISO currency code. "SAR" for almost every local message.
    public var currency: String
    public var kind: TransactionKind
    public var merchant: String?
    public var cardLast4: String?
    /// "tabby" or "tamara" when the payment is a buy-now-pay-later installment.
    public var bnplProvider: String?
    public var category: SpendCategory

    public init(amount: Decimal, currency: String = "SAR", kind: TransactionKind, merchant: String? = nil,
                cardLast4: String? = nil, bnplProvider: String? = nil, category: SpendCategory? = nil) {
        self.amount = amount
        self.currency = currency
        self.kind = kind
        self.merchant = merchant
        self.cardLast4 = cardLast4
        self.bnplProvider = bnplProvider
        self.category = category ?? SpendCategory.guess(merchant: merchant, kind: kind)
    }
}

public enum BankSMSParseError: Error, Equatable, Sendable {
    /// Empty text.
    case empty
    /// Looks like a one-time password or security message, not a transaction.
    case notATransaction
    /// No amount could be found in the message.
    case amountNotFound
}

/// Reads Saudi bank and wallet SMS messages (Arabic or English) and extracts
/// the amount, the kind of transaction, the merchant and the card.
///
/// Banks change their formats often, so the parser relies on keywords and
/// labels rather than on exact templates.
public enum BankSMSParser {

    // MARK: - Public API

    public static func parse(_ rawText: String) -> Result<ParsedTransaction, BankSMSParseError> {
        let text = normalize(rawText)
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return .failure(.empty) }
        if looksLikeSecurityMessage(text) { return .failure(.notATransaction) }

        let kind = detectKind(text)
        guard let (amount, currency) = findAmount(in: text) else { return .failure(.amountNotFound) }

        let merchant = findMerchant(in: text, kind: kind)
        let card = findCardLast4(in: text)
        let bnpl = detectBNPL(text: text, merchant: merchant)
        let category: SpendCategory? = bnpl != nil ? .installments : nil

        return .success(ParsedTransaction(amount: amount, currency: currency, kind: kind, merchant: merchant,
                                          cardLast4: card, bnplProvider: bnpl, category: category))
    }

    // MARK: - Normalization

    /// Converts Arabic-Indic and Persian digits to Latin digits, Arabic decimal and
    /// thousands separators to "." and ",", and unifies line endings.
    static func normalize(_ text: String) -> String {
        var out = String.UnicodeScalarView()
        for scalar in text.unicodeScalars {
            switch scalar.value {
            case 0x0660...0x0669: out.append(Unicode.Scalar(scalar.value - 0x0660 + 0x30)!) // ٠-٩
            case 0x06F0...0x06F9: out.append(Unicode.Scalar(scalar.value - 0x06F0 + 0x30)!) // ۰-۹
            case 0x066B: out.append(".") // ٫ Arabic decimal separator
            case 0x066C: out.append(",") // ٬ Arabic thousands separator
            case 0x200E, 0x200F, 0x202A...0x202E, 0x2066...0x2069: continue // bidi marks
            case 0x00A0: out.append(" ")
            default: out.append(scalar)
            }
        }
        return String(out).replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n")
    }

    // MARK: - Kind detection

    /// Checked in order: the first group with a matching keyword wins.
    static let kindKeywords: [(TransactionKind, [String])] = [
        (.refund, ["استرداد", "مسترد", "مستردة", "استرجاع", "إرجاع", "ارجاع", "عكس عملية", "refund", "reversal", "reversed"]),
        (.cardPayment, ["سداد بطاقة", "سداد البطاقة", "سداد مستحقات", "سداد بطاقتك", "تسديد بطاقة",
                        "credit card payment", "card payment received"]),
        (.walletTopUp, ["شحن محفظة", "شحن المحفظة", "تعبئة محفظة", "تعبئة المحفظة", "إضافة أموال للمحفظة",
                        "wallet top", "top up", "top-up", "topup"]),
        (.investment, ["استثمار", "تداول", "صندوق استثمار", "invest"]),
        (.incoming, ["حوالة واردة", "تحويل وارد", "حواله وارده", "واردة", "وارد", "إيداع", "ايداع", "راتب",
                     "استلام حوالة", "تم استلام", "credited", "received", "deposit", "salary", "incoming transfer"]),
        (.outgoingTransfer, ["حوالة صادرة", "تحويل صادر", "حواله صادره", "حوالة محلية", "حوالة دولية",
                             "تحويل إلى", "تحويل الى", "حوالة فورية", "outgoing transfer", "transfer to", "sent to"]),
        (.withdrawal, ["سحب نقدي", "سحب صراف", "صراف آلي", "صراف الي", "الصراف", "atm", "cash withdrawal"]),
        (.billPayment, ["سداد فاتورة", "سداد فواتير", "فاتورة", "سداد", "sadad", "bill payment"]),
        (.purchase, ["شراء", "مشتريات", "خصم", "سحب", "مدفوعات", "دفع", "purchase", "pos", "debited", "apple pay", "mada pay", "paid"]),
    ]

    static func detectKind(_ text: String) -> TransactionKind {
        let lower = text.lowercased()
        for (kind, words) in kindKeywords where words.contains(where: { contains(lower, keyword: $0) }) {
            return kind
        }
        return .purchase
    }

    /// Plain substring match, except short Latin keywords ("pos", "atm") which must be whole words.
    static func contains(_ lower: String, keyword: String) -> Bool {
        if keyword.count <= 4, keyword.unicodeScalars.allSatisfy({ $0.isASCII && $0.properties.isAlphabetic }) {
            return firstMatch(#"(?<![a-z])"# + keyword + #"(?![a-z])"#, in: lower) != nil
        }
        return lower.contains(keyword)
    }

    static func looksLikeSecurityMessage(_ text: String) -> Bool {
        let lower = text.lowercased()
        let markers = ["رمز التحقق", "رمز التفعيل", "كلمة المرور", "لا تشارك", "otp", "verification code",
                       "one time password", "رمز الدخول", "passcode"]
        return markers.contains(where: { lower.contains($0) })
    }

    // MARK: - Amount

    static let number = #"([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,3})?|[0-9]+(?:\.[0-9]{1,3})?)"#
    static let sarToken = #"(?:SAR|SR|ر\.\s?س\.?|رس|ريال(?:اً|ا)?(?:\s?سعودي)?)"#
    static let foreignCode = #"(USD|EUR|GBP|AED|BHD|KWD|QAR|OMR|EGP|JOD|TRY|INR|CNY|JPY)"#

    /// Words that, just before an amount, mean the number is a balance or a limit, not the transaction.
    static let balanceMarkers = ["رصيد", "الرصيد", "رصيدك", "المتاح", "متاح", "الحد", "حد البطاقة", "المتبقي",
                                 "balance", "available", "limit", "avl"]

    struct AmountCandidate {
        var amount: Decimal
        var currency: String
        var location: Int
        var labelled: Bool
    }

    static func findAmount(in text: String) -> (Decimal, String)? {
        var candidates: [AmountCandidate] = []
        let ns = text as NSString

        func add(pattern: String, numberGroup: Int, currencyGroup: Int?, fixedCurrency: String?, labelled: Bool) {
            for match in allMatches(pattern, in: text) {
                let numRange = match.range(at: numberGroup)
                guard numRange.location != NSNotFound,
                      let value = decimal(ns.substring(with: numRange)) else { continue }
                var currency = fixedCurrency ?? "SAR"
                if let g = currencyGroup, match.range(at: g).location != NSNotFound {
                    currency = ns.substring(with: match.range(at: g)).uppercased()
                }
                candidates.append(AmountCandidate(amount: value, currency: currency,
                                                  location: match.range.location, labelled: labelled))
            }
        }

        // "SAR 45.50", "ر.س 45", "45.50 SAR", "45 ريال"
        add(pattern: sarToken + #"\s*:?\s*"# + number, numberGroup: 1, currencyGroup: nil, fixedCurrency: "SAR", labelled: false)
        add(pattern: number + #"\s*"# + sarToken, numberGroup: 1, currencyGroup: nil, fixedCurrency: "SAR", labelled: false)
        // Foreign currency: "USD 12.00", "12.00 USD"
        add(pattern: foreignCode + #"\s*:?\s*"# + number, numberGroup: 2, currencyGroup: 1, fixedCurrency: nil, labelled: false)
        add(pattern: number + #"\s*"# + foreignCode, numberGroup: 1, currencyGroup: 2, fixedCurrency: nil, labelled: false)
        // Labelled without currency: "مبلغ: 45.50", "بـ: 45", "Amount 45"
        add(pattern: #"(?:مبلغ|المبلغ|بمبلغ|بقيمة|قيمة|بـ|amount|amt)\s*:?\s*(?:SAR|SR)?\s*"# + number,
            numberGroup: 1, currencyGroup: nil, fixedCurrency: "SAR", labelled: true)

        let usable = candidates.filter { !isPrecededByBalanceMarker(text, location: $0.location) && $0.amount > 0 }
        guard !usable.isEmpty else { return nil }

        // Prefer a local-currency amount (Saudi banks show the SAR equivalent of foreign purchases),
        // then the earliest one in the message.
        let sar = usable.filter { $0.currency == "SAR" }.sorted { $0.location < $1.location }
        if let best = sar.first { return (best.amount, "SAR") }
        let best = usable.sorted { $0.location < $1.location }[0]
        return (best.amount, best.currency)
    }

    static func isPrecededByBalanceMarker(_ text: String, location: Int) -> Bool {
        let ns = text as NSString
        let start = max(0, location - 18)
        var window = ns.substring(with: NSRange(location: start, length: location - start)).lowercased()
        // Only look at the current line.
        if let newline = window.lastIndex(of: "\n") { window = String(window[window.index(after: newline)...]) }
        return balanceMarkers.contains(where: { window.contains($0) })
    }

    static func decimal(_ string: String) -> Decimal? {
        let cleaned = string.replacingOccurrences(of: ",", with: "")
        return Decimal(string: cleaned, locale: Locale(identifier: "en_US_POSIX"))
    }

    // MARK: - Merchant

    static let merchantLabels = ["لدى", "لدي", "عند", "التاجر", "المتجر", "في متجر", "من متجر", "at", "merchant"]
    static let incomingSourceLabels = ["من", "المرسل", "from"]
    static let outgoingTargetLabels = ["إلى", "الى", "المستفيد", "لـ", "to", "beneficiary"]

    static func findMerchant(in text: String, kind: TransactionKind) -> String? {
        var labels = merchantLabels
        switch kind {
        case .incoming: labels += incomingSourceLabels
        case .outgoingTransfer: labels += outgoingTargetLabels
        case .purchase, .refund: labels += ["من"] // SNB writes the merchant as "من:"
        default: break
        }

        let lines = text.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }
        for label in labels {
            let escaped = NSRegularExpression.escapedPattern(for: label)
            let pattern = #"^\s*"# + escaped + #"\s*:\s*(.+)$"#
            for line in lines {
                guard let match = firstMatch(pattern, in: line, options: [.caseInsensitive]) else { continue }
                let value = (line as NSString).substring(with: match.range(at: 1))
                if let cleaned = cleanMerchant(value) { return cleaned }
            }
        }

        // Single-line messages: "... لدى STARBUCKS بمبلغ ..." / "... at STARBUCKS on ..."
        let inline = [
            #"(?:لدى|لدي|عند)\s+(.+?)(?:\s+(?:بمبلغ|مبلغ|بقيمة|في|بتاريخ|من بطاقة|عبر|ب\s)|[،,\n]|\.(?=\s|$)|$)"#,
            #"(?i)\bat\s+(.+?)(?:\s+(?:on|for|with|using)\b|[,\n]|\.(?=\s|$)|$)"#,
        ]
        for pattern in inline {
            if let match = firstMatch(pattern, in: text) {
                let value = (text as NSString).substring(with: match.range(at: 1))
                if let cleaned = cleanMerchant(value) { return cleaned }
            }
        }
        return nil
    }

    /// Rejects values that are account or card numbers, dates or amounts.
    static func cleanMerchant(_ value: String) -> String? {
        var v = value.trimmingCharacters(in: .whitespacesAndNewlines.union(CharacterSet(charactersIn: ":;-*")))
        if let semicolon = v.firstIndex(of: ";") { v = String(v[..<semicolon]) }
        v = v.trimmingCharacters(in: .whitespaces)
        guard !v.isEmpty, v.count <= 60 else { return nil }
        let letters = v.unicodeScalars.filter { CharacterSet.letters.contains($0) }.count
        guard letters >= 2 else { return nil } // "*1234", "5678", "2024-05-01"
        if firstMatch(sarToken + #"\s*[0-9]"#, in: v) != nil { return nil } // an amount, not a name
        return v
    }

    // MARK: - Card

    static func findCardLast4(in text: String) -> String? {
        let patterns = [
            #"(?:بطاقة|البطاقة|بطاقتك|مدى|فيزا|ماستركارد|ائتمانية|card|visa|mastercard|mada)[^0-9\n]{0,20}[*xX•]*\s*([0-9]{4})(?![0-9]|\.[0-9])"#,
            #"[*xX•]{1,12}\s?([0-9]{4})(?![0-9]|\.[0-9])"#,
        ]
        for pattern in patterns {
            if let match = firstMatch(pattern, in: text, options: [.caseInsensitive]) {
                return (text as NSString).substring(with: match.range(at: 1))
            }
        }
        return nil
    }

    // MARK: - Buy now, pay later

    static func detectBNPL(text: String, merchant: String?) -> String? {
        let haystack = (merchant ?? text).lowercased()
        if haystack.contains("tabby") || haystack.contains("تابي") { return "tabby" }
        if haystack.contains("tamara") || haystack.contains("تمارا") { return "tamara" }
        return nil
    }

    // MARK: - Regex helpers

    static func allMatches(_ pattern: String, in text: String,
                           options: NSRegularExpression.Options = [.caseInsensitive]) -> [NSTextCheckingResult] {
        guard let regex = try? NSRegularExpression(pattern: pattern, options: options) else { return [] }
        return regex.matches(in: text, range: NSRange(location: 0, length: (text as NSString).length))
    }

    static func firstMatch(_ pattern: String, in text: String,
                           options: NSRegularExpression.Options = [.caseInsensitive]) -> NSTextCheckingResult? {
        guard let regex = try? NSRegularExpression(pattern: pattern, options: options) else { return nil }
        return regex.firstMatch(in: text, range: NSRange(location: 0, length: (text as NSString).length))
    }
}
