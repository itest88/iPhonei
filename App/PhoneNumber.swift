import Foundation

/// توحيد صيغة الأرقام إلى الصيغة الدولية بدون "+" (مثال: 966501234567)
/// وهي الصيغة التي يستخدمها iOS لمطابقة رقم المتصل.
enum PhoneNumber {

    /// - Parameters:
    ///   - raw: الرقم كما هو مكتوب (يقبل الأرقام العربية ٠١٢٣ والمسافات والشرطات و+ و00)
    ///   - countryCode: رمز الدولة الافتراضي للأرقام المحلية (مثل 966)
    static func normalize(_ raw: String, countryCode: String) -> Int64? {
        var digits = ""
        var hasPlus = false
        for ch in raw {
            if ch == "+" && digits.isEmpty {
                hasPlus = true
            } else if let value = ch.wholeNumberValue, ch.isNumber {
                digits.append(String(value))
            }
        }
        guard !digits.isEmpty else { return nil }

        let cc = countryCode.filter(\.isNumber).compactMap(\.wholeNumberValue).map(String.init).joined()

        if hasPlus {
            // رقم دولي كامل
        } else if digits.hasPrefix("00") {
            digits.removeFirst(2)
        } else if digits.hasPrefix("0") {
            // رقم محلي مثل 0501234567
            while digits.hasPrefix("0") { digits.removeFirst() }
            digits = cc + digits
        } else if digits.count <= 9 {
            // رقم محلي بدون صفر مثل 501234567
            digits = cc + digits
        }

        guard (7...15).contains(digits.count), let value = Int64(digits) else { return nil }
        return value
    }

    /// هل يبدو النص كرقم هاتف (للتمييز بين عمود الرقم وعمود الاسم عند الاستيراد)
    static func looksLikePhone(_ text: String) -> Bool {
        let trimmed = text.trimmingCharacters(in: .whitespaces)
        guard !trimmed.isEmpty else { return false }
        let allowed = Set(" +-().")
        var digitCount = 0
        for ch in trimmed {
            if ch.isNumber { digitCount += 1 }
            else if !allowed.contains(ch) { return false }
        }
        return digitCount >= 7
    }

    /// عرض الرقم بشكل مقروء
    static func display(_ number: Int64) -> String {
        "+\(number)"
    }
}
