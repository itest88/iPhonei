import Foundation

/// استيراد ملف CSV / TXT يحتوي على أعمدة (الاسم، الرقم) بأي ترتيب.
/// يمكن تصديره من Excel أو Google Sheets: "حفظ باسم CSV".
enum CSVImporter {

    struct Row {
        let number: Int64
        let name: String
    }

    static func decode(_ data: Data) -> String? {
        if let s = String(data: data, encoding: .utf8) { return s }
        if data.starts(with: [0xFF, 0xFE]) || data.starts(with: [0xFE, 0xFF]),
           let s = String(data: data, encoding: .utf16) { return s }
        // ترميز Windows العربي الذي يستخدمه Excel أحياناً
        let cp1256 = String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(
            CFStringEncoding(CFStringEncodings.windowsArabic.rawValue)))
        if let s = String(data: data, encoding: cp1256) { return s }
        return String(data: data, encoding: .isoLatin1)
    }

    static func parse(_ text: String, countryCode: String) -> (rows: [Row], skipped: Int) {
        var text = text
        if text.hasPrefix("\u{FEFF}") { text.removeFirst() }

        let lines = text.split(whereSeparator: \.isNewline)
        guard let firstLine = lines.first(where: { !$0.trimmingCharacters(in: .whitespaces).isEmpty }) else {
            return ([], 0)
        }
        let delimiter = detectDelimiter(firstLine)

        var rows: [Row] = []
        var skipped = 0

        for line in lines {
            let fields = split(line, delimiter: delimiter).map {
                $0.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if fields.allSatisfy(\.isEmpty) { continue }

            let numbers = fields.filter(PhoneNumber.looksLikePhone)
                .compactMap { PhoneNumber.normalize($0, countryCode: countryCode) }
            let name = fields.first { !$0.isEmpty && !PhoneNumber.looksLikePhone($0) }
                .map(ContactStore.cleanName) ?? ""

            if numbers.isEmpty || name.isEmpty {
                skipped += 1 // سطر العناوين أو سطر غير صالح
                continue
            }
            for n in numbers { rows.append(Row(number: n, name: name)) }
        }
        return (rows, skipped)
    }

    private static func detectDelimiter(_ line: Substring) -> Character {
        let candidates: [Character] = [",", ";", "\t", "|"]
        return candidates.max { a, b in
            line.filter { $0 == a }.count < line.filter { $0 == b }.count
        } ?? ","
    }

    /// تقسيم سطر CSV مع دعم الحقول بين علامات تنصيص
    private static func split(_ line: Substring, delimiter: Character) -> [String] {
        var fields: [String] = []
        var current = ""
        var inQuotes = false
        var chars = Array(line)[...]

        while let ch = chars.popFirst() {
            if ch == "\"" {
                if inQuotes, chars.first == "\"" {
                    current.append("\"")
                    chars.removeFirst()
                } else {
                    inQuotes.toggle()
                }
            } else if ch == delimiter && !inQuotes {
                fields.append(current)
                current = ""
            } else {
                current.append(ch)
            }
        }
        fields.append(current)
        return fields
    }
}
