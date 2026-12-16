import Foundation
import CallKit

/// قاعدة البيانات الخاصة: كل رقم يمكن أن يرتبط بأكثر من اسم.
@MainActor
final class ContactStore: ObservableObject {

    @Published private(set) var entries: [Int64: [String]] = [:]
    @Published var message: String?
    @Published private(set) var isBusy = false
    @Published private(set) var extensionStatus: CXCallDirectoryManager.EnabledStatus = .unknown

    @Published var countryCode: String {
        didSet { UserDefaults.standard.set(countryCode, forKey: "countryCode") }
    }

    private var databaseURL: URL {
        let dir = AppConfig.sharedContainerURL
            ?? FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return dir.appendingPathComponent("database.json")
    }

    init() {
        countryCode = UserDefaults.standard.string(forKey: "countryCode") ?? "966"
        load()
        refreshExtensionStatus()
    }

    // MARK: - معلومات

    var numberCount: Int { entries.count }
    var nameCount: Int { entries.values.reduce(0) { $0 + $1.count } }

    func lookup(_ raw: String) -> (number: Int64, names: [String])? {
        guard let n = PhoneNumber.normalize(raw, countryCode: countryCode) else { return nil }
        return (n, entries[n] ?? [])
    }

    /// النص الذي سيظهر على شاشة المكالمة
    nonisolated static func label(for names: [String]) -> String {
        names.joined(separator: " / ")
    }

    // MARK: - تعديل

    @discardableResult
    func add(number raw: String, name: String) -> Bool {
        let clean = Self.cleanName(name)
        guard !clean.isEmpty, let n = PhoneNumber.normalize(raw, countryCode: countryCode) else { return false }
        var copy = entries
        Self.insert(n, clean, into: &copy)
        entries = copy
        persistAndSync()
        return true
    }

    func add(name: String, to number: Int64) {
        let clean = Self.cleanName(name)
        guard !clean.isEmpty else { return }
        var copy = entries
        Self.insert(number, clean, into: &copy)
        entries = copy
        persistAndSync()
    }

    func remove(name: String, from number: Int64) {
        guard var list = entries[number] else { return }
        list.removeAll { $0 == name }
        entries[number] = list.isEmpty ? nil : list
        persistAndSync()
    }

    func remove(numbers: [Int64]) {
        for n in numbers { entries[n] = nil }
        persistAndSync()
    }

    func removeAll() {
        entries = [:]
        persistAndSync()
    }

    func importFile(at url: URL) {
        isBusy = true
        message = "جارٍ الاستيراد…"
        let cc = countryCode
        Task {
            let result: (rows: [CSVImporter.Row], skipped: Int)? = await Task.detached {
                let accessing = url.startAccessingSecurityScopedResource()
                defer { if accessing { url.stopAccessingSecurityScopedResource() } }
                guard let data = try? Data(contentsOf: url), let text = CSVImporter.decode(data) else { return nil }
                return CSVImporter.parse(text, countryCode: cc)
            }.value

            guard let result else {
                isBusy = false
                message = "تعذّرت قراءة الملف. تأكد أنه ملف CSV أو نص."
                return
            }

            var copy = entries
            var added = 0
            for row in result.rows where Self.insert(row.number, row.name, into: &copy) {
                added += 1
            }
            entries = copy
            message = "تمت إضافة \(added) اسم. سطور متجاهلة: \(result.skipped)."
            persistAndSync()
        }
    }

    // MARK: - مساعدات

    nonisolated static func cleanName(_ name: String) -> String {
        name.components(separatedBy: .whitespacesAndNewlines)
            .filter { !$0.isEmpty }
            .joined(separator: " ")
    }

    @discardableResult
    private static func insert(_ number: Int64, _ name: String, into dict: inout [Int64: [String]]) -> Bool {
        var list = dict[number, default: []]
        let exists = list.contains {
            $0.compare(name, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame
        }
        guard !exists else { return false }
        list.append(name)
        dict[number] = list
        return true
    }

    // MARK: - الحفظ

    private func load() {
        guard let data = try? Data(contentsOf: databaseURL),
              let stored = try? JSONDecoder().decode([String: [String]].self, from: data) else { return }
        var result: [Int64: [String]] = [:]
        for (key, names) in stored {
            if let n = Int64(key) { result[n] = names }
        }
        entries = result
    }

    private func persistAndSync() {
        isBusy = true
        let snapshot = entries
        let dbURL = databaseURL
        Task {
            let error: Error? = await Task.detached {
                do {
                    try Self.write(snapshot, databaseURL: dbURL)
                    return nil
                } catch {
                    return error
                }
            }.value
            if let error {
                isBusy = false
                message = "خطأ في الحفظ: \(error.localizedDescription)"
                return
            }
            syncWithPhone()
        }
    }

    nonisolated private static func write(_ entries: [Int64: [String]], databaseURL: URL) throws {
        // 1) نسخة كاملة من القاعدة
        let stored = Dictionary(uniqueKeysWithValues: entries.map { (String($0.key), $0.value) })
        try JSONEncoder().encode(stored).write(to: databaseURL, options: .atomic)

        // 2) ملف مرتّب تصاعدياً للامتداد
        guard let idURL = AppConfig.identificationFileURL else { return }
        var out = ""
        out.reserveCapacity(entries.count * 32)
        for number in entries.keys.sorted() {
            guard let names = entries[number], !names.isEmpty else { continue }
            out += "\(number)\t\(label(for: names))\n"
        }
        try out.write(to: idURL, atomically: true, encoding: .utf8)
    }

    // MARK: - الربط مع شاشة المكالمات

    /// يطلب من iOS إعادة تحميل القاعدة في امتداد هوية المتصل.
    func syncWithPhone() {
        isBusy = true
        CXCallDirectoryManager.sharedInstance.reloadExtension(withIdentifier: AppConfig.extensionBundleID) { error in
            Task { @MainActor in
                self.isBusy = false
                if let error {
                    let code = (error as NSError).code
                    if code == CXErrorCodeCallDirectoryManagerError.Code.extensionDisabled.rawValue {
                        self.message = "تم الحفظ، لكن الميزة غير مفعّلة. فعّلها من الإعدادات (انظر التعليمات)."
                    } else {
                        self.message = "تم الحفظ، لكن تعذّر تحديث شاشة المكالمات: \(error.localizedDescription)"
                    }
                } else {
                    self.message = "تم التحديث ✅ (\(self.numberCount) رقم)"
                }
                self.refreshExtensionStatus()
            }
        }
    }

    func refreshExtensionStatus() {
        CXCallDirectoryManager.sharedInstance.getEnabledStatusForExtension(withIdentifier: AppConfig.extensionBundleID) { status, _ in
            Task { @MainActor in self.extensionStatus = status }
        }
    }

    func openPhoneSettings() {
        CXCallDirectoryManager.sharedInstance.openSettings { _ in }
    }
}
