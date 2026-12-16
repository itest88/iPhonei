import Foundation

/// إعدادات مشتركة بين التطبيق وامتداد هوية المتصل.
/// إذا غيّرت معرّف الحزمة (Bundle ID) أو مجموعة التطبيقات (App Group)
/// في project.yml فغيّرها هنا أيضاً.
enum AppConfig {
    static let appGroupID = "group.com.example.privatecallerid"
    static let extensionBundleID = "com.example.privatecallerid.CallDirectory"

    /// المجلد المشترك بين التطبيق والامتداد.
    static var sharedContainerURL: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupID)
    }

    /// ملف مرتّب (رقم<TAB>الاسم) يقرؤه الامتداد ويسلّمه للنظام.
    static var identificationFileURL: URL? {
        sharedContainerURL?.appendingPathComponent("identification.tsv")
    }
}
