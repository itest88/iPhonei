import SwiftUI

struct SettingsView: View {
    @ObservedObject var store: PlaylistStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("رابط قائمة M3U / M3U8") {
                    TextField("https://example.com/playlist.m3u", text: $store.playlistURL)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }

                Section {
                    Button {
                        Task {
                            await store.load()
                            if store.errorMessage == nil {
                                dismiss()
                            }
                        }
                    } label: {
                        HStack {
                            Text("حفظ وتحميل")
                            Spacer()
                            if store.isLoading {
                                ProgressView()
                            }
                        }
                    }
                    .disabled(store.isLoading)
                }

                if let error = store.errorMessage {
                    Section {
                        Text(error)
                            .foregroundStyle(.red)
                    }
                }

                if !store.channels.isEmpty {
                    Section {
                        Text("عدد القنوات: \(store.channels.count)")
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("الإعدادات")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("إغلاق") { dismiss() }
                }
            }
        }
    }
}
