import SwiftUI

/// البحث اليدوي عن رقم في القاعدة
struct LookupView: View {
    @EnvironmentObject private var store: ContactStore
    @State private var query = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack {
                        TextField("اكتب أو الصق الرقم", text: $query)
                            .keyboardType(.phonePad)
                            .environment(\.layoutDirection, .leftToRight)
                        Button {
                            query = UIPasteboard.general.string ?? ""
                        } label: {
                            Image(systemName: "doc.on.clipboard")
                        }
                        .buttonStyle(.borderless)
                    }
                }

                if !query.isEmpty {
                    Section("النتيجة") {
                        if let result = store.lookup(query) {
                            if result.names.isEmpty {
                                Label("الرقم غير موجود في القاعدة", systemImage: "questionmark.circle")
                                    .foregroundStyle(.secondary)
                            } else {
                                if result.names.count > 1 {
                                    Text("يوجد \(result.names.count) أسماء لهذا الرقم")
                                        .font(.footnote)
                                        .foregroundStyle(.orange)
                                }
                                ForEach(result.names, id: \.self) { name in
                                    Label(name, systemImage: "person.fill")
                                        .font(.title3)
                                }
                            }
                            Text(PhoneNumber.display(result.number))
                                .font(.footnote.monospacedDigit())
                                .foregroundStyle(.secondary)
                                .environment(\.layoutDirection, .leftToRight)
                        } else {
                            Text("الرقم غير صالح")
                                .foregroundStyle(.red)
                        }
                    }
                }

                Section {
                    StatusRow()
                }
            }
            .navigationTitle("من المتصل؟")
        }
    }
}

struct StatusRow: View {
    @EnvironmentObject private var store: ContactStore

    var body: some View {
        switch store.extensionStatus {
        case .enabled:
            Label("إظهار الاسم عند الاتصال مفعّل", systemImage: "checkmark.seal.fill")
                .foregroundStyle(.green)
        case .disabled:
            Button {
                store.openPhoneSettings()
            } label: {
                Label("الميزة غير مفعّلة — اضغط للتفعيل", systemImage: "exclamationmark.triangle.fill")
                    .foregroundStyle(.orange)
            }
        default:
            Label("حالة الميزة غير معروفة", systemImage: "questionmark.circle")
                .foregroundStyle(.secondary)
        }
    }
}
