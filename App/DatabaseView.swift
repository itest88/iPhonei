import SwiftUI

/// عرض القاعدة والبحث فيها وإضافة / حذف الأسماء
struct DatabaseView: View {
    @EnvironmentObject private var store: ContactStore
    @State private var search = ""
    @State private var showingAdd = false

    private let displayLimit = 500

    private var results: [Int64] {
        let q = search.trimmingCharacters(in: .whitespaces)
        let all = store.entries
        let keys: [Int64]
        if q.isEmpty {
            keys = Array(all.keys)
        } else {
            let digits = String(q.compactMap(\.wholeNumberValue).map(String.init).joined().drop { $0 == "0" })
            keys = all.compactMap { number, names in
                if !digits.isEmpty, String(number).contains(digits) { return number }
                if names.contains(where: { $0.localizedCaseInsensitiveContains(q) }) { return number }
                return nil
            }
        }
        return Array(keys.sorted().prefix(displayLimit))
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(results, id: \.self) { number in
                        NavigationLink(value: number) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(ContactStore.label(for: store.entries[number] ?? []))
                                    .font(.headline)
                                Text(PhoneNumber.display(number))
                                    .font(.subheadline.monospacedDigit())
                                    .foregroundStyle(.secondary)
                                    .environment(\.layoutDirection, .leftToRight)
                            }
                        }
                    }
                    .onDelete { offsets in
                        let list = results
                        store.remove(numbers: offsets.map { list[$0] })
                    }
                } footer: {
                    Text("\(store.numberCount) رقم • \(store.nameCount) اسم")
                }
            }
            .searchable(text: $search, prompt: "ابحث بالاسم أو الرقم")
            .navigationTitle("قاعدة البيانات")
            .navigationDestination(for: Int64.self) { NumberDetailView(number: $0) }
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { showingAdd = true } label: { Image(systemName: "plus") }
                }
            }
            .sheet(isPresented: $showingAdd) { AddEntryView() }
        }
    }
}

struct NumberDetailView: View {
    @EnvironmentObject private var store: ContactStore
    let number: Int64
    @State private var newName = ""

    var body: some View {
        let names = store.entries[number] ?? []
        Form {
            Section("الرقم") {
                Text(PhoneNumber.display(number))
                    .font(.title3.monospacedDigit())
                    .environment(\.layoutDirection, .leftToRight)
                    .textSelection(.enabled)
            }
            Section {
                ForEach(names, id: \.self) { Text($0) }
                    .onDelete { offsets in
                        offsets.map { names[$0] }.forEach { store.remove(name: $0, from: number) }
                    }
                HStack {
                    TextField("إضافة اسم آخر", text: $newName)
                    Button("إضافة") {
                        store.add(name: newName, to: number)
                        newName = ""
                    }
                    .disabled(ContactStore.cleanName(newName).isEmpty)
                }
            } header: {
                Text("الأسماء")
            } footer: {
                Text("سيظهر عند الاتصال: \(ContactStore.label(for: names))")
            }
        }
        .navigationTitle("تفاصيل")
    }
}

struct AddEntryView: View {
    @EnvironmentObject private var store: ContactStore
    @Environment(\.dismiss) private var dismiss
    @State private var number = ""
    @State private var name = ""
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                TextField("الاسم", text: $name)
                TextField("الرقم (مثال 0501234567)", text: $number)
                    .keyboardType(.phonePad)
                if let error {
                    Text(error).foregroundStyle(.red)
                }
            }
            .navigationTitle("إضافة")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("إلغاء") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("حفظ") {
                        if store.add(number: number, name: name) {
                            dismiss()
                        } else {
                            error = "تأكد من الاسم والرقم"
                        }
                    }
                }
            }
        }
    }
}
