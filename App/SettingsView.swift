import SwiftUI
import UniformTypeIdentifiers

struct SettingsView: View {
    @EnvironmentObject private var store: ContactStore
    @State private var showingImporter = false
    @State private var confirmDelete = false

    var body: some View {
        NavigationStack {
            Form {
                Section("الحالة") {
                    StatusRow()
                    Button {
                        store.syncWithPhone()
                    } label: {
                        Label("تحديث الأسماء في شاشة المكالمات", systemImage: "arrow.triangle.2.circlepath")
                    }
                    .disabled(store.isBusy)
                    if store.isBusy { ProgressView() }
                    if let message = store.message {
                        Text(message).font(.footnote)
                    }
                }

                Section {
                    Button {
                        showingImporter = true
                    } label: {
                        Label("استيراد ملف CSV", systemImage: "square.and.arrow.down")
                    }
                    .disabled(store.isBusy)
                } header: {
                    Text("استيراد قاعدة البيانات")
                } footer: {
                    Text("ملف فيه عمودان: الاسم والرقم (بأي ترتيب). من Excel: ملف ← حفظ باسم ← CSV UTF-8. الاستيراد يضيف للقاعدة ولا يحذف الموجود، وإذا تكرر الرقم بأسماء مختلفة تُحفظ كل الأسماء.")
                }

                Section {
                    HStack {
                        Text("رمز الدولة")
                        Spacer()
                        TextField("966", text: $store.countryCode)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                            .frame(width: 80)
                    }
                } footer: {
                    Text("يُستخدم لتحويل الأرقام المحلية (مثل 05xxxxxxxx) إلى الصيغة الدولية. اضبطه قبل الاستيراد.")
                }

                Section("طريقة التفعيل (مرة واحدة)") {
                    Text("١. افتح الإعدادات ← التطبيقات ← الهاتف ← حظر المكالمات والتعرّف عليها.")
                    Text("٢. فعّل «هوية المتصل».")
                    Text("٣. ارجع هنا واضغط «تحديث الأسماء».")
                    Button("فتح الإعدادات") { store.openPhoneSettings() }
                }

                Section {
                    Button("حذف كل القاعدة", role: .destructive) { confirmDelete = true }
                }
            }
            .navigationTitle("الإعدادات")
            .fileImporter(isPresented: $showingImporter,
                          allowedContentTypes: [.commaSeparatedText, .tabSeparatedText, .plainText, .text]) { result in
                if case .success(let url) = result {
                    store.importFile(at: url)
                }
            }
            .confirmationDialog("حذف كل الأسماء والأرقام؟", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("حذف الكل", role: .destructive) { store.removeAll() }
            }
        }
    }
}
