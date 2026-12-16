import Foundation
import CallKit

/// امتداد "حظر المكالمات والتعرّف عليها".
/// يقرأ ملف القاعدة المرتّب من المجلد المشترك ويسلّم كل رقم واسمه لنظام iOS،
/// فيظهر الاسم على شاشة المكالمة الواردة للأرقام غير المحفوظة في جهات الاتصال.
final class CallDirectoryHandler: CXCallDirectoryProvider {

    override func beginRequest(with context: CXCallDirectoryExtensionContext) {
        context.delegate = self

        // نعيد تحميل القاعدة كاملة في كل مرة.
        if context.isIncremental {
            context.removeAllIdentificationEntries()
        }

        do {
            try addIdentificationEntries(to: context)
            context.completeRequest()
        } catch {
            context.cancelRequest(withError: error)
        }
    }

    private func addIdentificationEntries(to context: CXCallDirectoryExtensionContext) throws {
        guard let url = AppConfig.identificationFileURL,
              FileManager.default.fileExists(atPath: url.path) else {
            return // لا توجد قاعدة بعد
        }

        let data = try Data(contentsOf: url, options: .mappedIfSafe)
        var lastNumber: Int64 = 0

        data.withUnsafeBytes { (raw: UnsafeRawBufferPointer) in
            let bytes = raw.bindMemory(to: UInt8.self)
            let count = bytes.count
            var i = 0

            while i < count {
                // 1) قراءة الرقم
                var number: Int64 = 0
                var digits = 0
                while i < count, bytes[i] >= 48, bytes[i] <= 57 {
                    if digits < 15 {
                        number = number * 10 + Int64(bytes[i] - 48)
                    }
                    digits += 1
                    i += 1
                }

                // 2) يجب أن يليه Tab
                guard i < count, bytes[i] == 9, digits > 0, digits <= 15 else {
                    while i < count, bytes[i] != 10 { i += 1 }
                    i += 1
                    continue
                }
                i += 1

                // 3) قراءة الاسم حتى نهاية السطر
                let start = i
                while i < count, bytes[i] != 10 { i += 1 }
                let label = String(decoding: UnsafeBufferPointer(rebasing: bytes[start..<i]), as: UTF8.self)
                i += 1

                // يشترط النظام أن تكون الأرقام تصاعدية وغير مكررة
                if number > lastNumber, !label.isEmpty {
                    context.addIdentificationEntry(withNextSequentialPhoneNumber: number, label: label)
                    lastNumber = number
                }
            }
        }
    }
}

extension CallDirectoryHandler: CXCallDirectoryExtensionContextDelegate {
    func requestFailed(for extensionContext: CXCallDirectoryExtensionContext, withError error: Error) {
        // يمكن تسجيل الخطأ هنا عند الحاجة.
    }
}
