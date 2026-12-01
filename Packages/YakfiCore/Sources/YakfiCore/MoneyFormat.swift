import Foundation

public enum MoneyFormat {
    private static let formatter: NumberFormatter = {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.numberStyle = .decimal
        f.usesGroupingSeparator = true
        f.groupingSeparator = ","
        f.decimalSeparator = "."
        f.minimumFractionDigits = 0
        f.maximumFractionDigits = 2
        return f
    }()

    /// "1,234.5" — Latin digits, up to two decimals.
    public static func number(_ value: Decimal) -> String {
        formatter.string(from: NSDecimalNumber(decimal: value)) ?? "\(value)"
    }

    /// "1,234.5 ر.س", or "12 USD" for other currencies.
    public static func string(_ value: Decimal, currency: String = "SAR") -> String {
        let symbol = currency == "SAR" ? "ر.س" : currency
        return "\(number(value)) \(symbol)"
    }

    /// Reads what the user typed: Arabic or Latin digits, "," or "٫" as decimal separator.
    public static func parse(_ text: String) -> Decimal? {
        var s = BankSMSParser.normalize(text).trimmingCharacters(in: .whitespaces)
        s = s.replacingOccurrences(of: " ", with: "")
        // A lone comma with 1-2 digits after it is a decimal separator ("12,5").
        if !s.contains("."), let range = s.range(of: ",", options: .backwards),
           s.distance(from: range.upperBound, to: s.endIndex) <= 2 {
            s.replaceSubrange(range, with: ".")
        }
        s = s.replacingOccurrences(of: ",", with: "")
        guard !s.isEmpty, s.allSatisfy({ $0.isNumber || $0 == "." }) else { return nil }
        return Decimal(string: s, locale: Locale(identifier: "en_US_POSIX"))
    }
}
