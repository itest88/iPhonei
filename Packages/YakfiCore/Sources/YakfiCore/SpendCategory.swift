import Foundation

/// Spending categories, guessed from the merchant name.
public enum SpendCategory: String, Codable, CaseIterable, Sendable {
    case food
    case groceries
    case transport
    case shopping
    case bills
    case entertainment
    case health
    case installments
    case transfers
    case other

    public var arabicTitle: String {
        switch self {
        case .food: return "مطاعم وقهوة"
        case .groceries: return "بقالة"
        case .transport: return "مواصلات ووقود"
        case .shopping: return "تسوق"
        case .bills: return "فواتير واتصالات"
        case .entertainment: return "ترفيه واشتراكات"
        case .health: return "صحة"
        case .installments: return "أقساط"
        case .transfers: return "تحويلات"
        case .other: return "أخرى"
        }
    }

    public var symbolName: String {
        switch self {
        case .food: return "fork.knife"
        case .groceries: return "basket"
        case .transport: return "car"
        case .shopping: return "bag"
        case .bills: return "bolt"
        case .entertainment: return "tv"
        case .health: return "cross.case"
        case .installments: return "calendar.badge.clock"
        case .transfers: return "arrow.left.arrow.right"
        case .other: return "square.grid.2x2"
        }
    }

    /// Lower-cased keywords matched against the merchant name.
    static let keywords: [(SpendCategory, [String])] = [
        (.installments, ["tabby", "تابي", "tamara", "تمارا", "spotii", "postpay"]),
        (.food, ["starbucks", "ستاربكس", "cafe", "café", "coffee", "كوفي", "كافيه", "قهوة", "مطعم", "restaurant",
                 "hungerstation", "هنقرستيشن", "jahez", "جاهز", "mrsool", "مرسول", "keeta", "كيتا", "toyou",
                 "mcdonald", "ماكدونالدز", "albaik", "البيك", "kfc", "burger", "برجر", "pizza", "بيتزا",
                 "shawarma", "شاورما", "dunkin", "barns", "بارنز", "kudu", "كودو", "herfy", "هرفي", "bakery", "مخبز"]),
        (.groceries, ["panda", "بنده", "danube", "الدانوب", "tamimi", "التميمي", "othaim", "العثيم", "lulu", "لولو",
                      "carrefour", "كارفور", "supermarket", "سوبرماركت", "hypermarket", "nana", "نعناع", "بقالة",
                      "grocery", "farm", "المزرعة"]),
        (.transport, ["uber", "أوبر", "اوبر", "careem", "كريم", "bolt", "jeeny", "جيني", "aldrees", "الدريس",
                      "sasco", "ساسكو", "petromin", "بترومين", "naft", "نفط", "fuel", "وقود", "بنزين", "محطة",
                      "station", "parking", "مواقف", "saptco", "سابتكو", "riyadh metro", "flynas", "طيران",
                      "saudia", "السعودية للطيران"]),
        (.shopping, ["amazon", "أمازون", "امازون", "noon", "نون", "shein", "شي إن", "namshi", "نمشي", "ikea", "ايكيا",
                     "extra", "اكسترا", "jarir", "جرير", "centrepoint", "سنتربوينت", "h&m", "zara", "زارا",
                     "max fashion", "ounass", "aliexpress", "temu", "تيمو"]),
        (.bills, ["stc", "اس تي سي", "mobily", "موبايلي", "zain", "زين", "salam", "سلام", "virgin", "كهرباء",
                  "electricity", "sec", "مياه", "water", "nwc", "sadad", "سداد"]),
        (.entertainment, ["netflix", "نتفلكس", "shahid", "شاهد", "spotify", "سبوتيفاي", "anghami", "أنغامي",
                          "apple.com", "itunes", "youtube", "osn", "disney", "vox", "ڤوكس", "muvi", "موفي",
                          "cinema", "سينما", "playstation", "steam", "xbox", "nintendo"]),
        (.health, ["pharmacy", "صيدلية", "صيدليات", "nahdi", "النهدي", "aldawaa", "الدواء", "hospital", "مستشفى",
                   "clinic", "عيادة", "مجمع طبي", "medical", "dental", "أسنان"]),
    ]

    /// Guess a category from the merchant name. Falls back to `.other`.
    public static func guess(merchant: String?, kind: TransactionKind) -> SpendCategory {
        if kind == .outgoingTransfer { return .transfers }
        if kind == .billPayment { return .bills }
        guard let merchant, !merchant.isEmpty else { return .other }
        let haystack = merchant.lowercased()
        for (category, words) in keywords where words.contains(where: { matches($0, in: haystack) }) {
            return category
        }
        return .other
    }

    /// Short Latin keywords ("stc", "sec", "noon") must match a whole word,
    /// so "second cup" is not read as the electricity company.
    static func matches(_ keyword: String, in haystack: String) -> Bool {
        let isShortLatin = keyword.count <= 5 && keyword.unicodeScalars.allSatisfy { $0.isASCII }
        guard isShortLatin else { return haystack.contains(keyword) }
        let words = haystack.split(whereSeparator: { !($0.isLetter || $0.isNumber || $0 == "&" || $0 == ".") })
        return words.contains { $0 == keyword }
    }
}
