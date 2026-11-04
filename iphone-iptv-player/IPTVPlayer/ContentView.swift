import SwiftUI

struct ContentView: View {
    @StateObject private var store = PlaylistStore()
    @State private var showSettings = false

    var body: some View {
        NavigationStack {
            Group {
                if store.channels.isEmpty {
                    emptyState
                } else {
                    List(store.groups) { group in
                        NavigationLink {
                            ChannelListView(title: group.name, channels: group.channels)
                        } label: {
                            HStack {
                                Text(group.name)
                                Spacer()
                                Text("\(group.channels.count)")
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
            .navigationTitle("IPTV Player")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showSettings = true
                    } label: {
                        Image(systemName: "gearshape")
                    }
                    .accessibilityLabel("الإعدادات")
                }
            }
            .sheet(isPresented: $showSettings) {
                SettingsView(store: store)
            }
        }
        .task {
            // Reload the saved playlist on launch.
            if store.channels.isEmpty && !store.playlistURL.isEmpty {
                await store.load()
            }
        }
    }

    private var emptyState: some View {
        VStack(spacing: 16) {
            if store.isLoading {
                ProgressView("جارٍ تحميل القنوات...")
            } else {
                Image(systemName: "tv")
                    .font(.system(size: 56))
                    .foregroundStyle(.secondary)
                Text("أضف رابط قائمة M3U من الإعدادات")
                    .foregroundStyle(.secondary)
                if let error = store.errorMessage {
                    Text(error)
                        .foregroundStyle(.red)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal)
                }
            }
        }
    }
}

struct ChannelListView: View {
    let title: String
    let channels: [Channel]

    var body: some View {
        List {
            ForEach(Array(channels.enumerated()), id: \.element.id) { index, channel in
                NavigationLink {
                    PlayerView(channels: channels, index: index)
                } label: {
                    HStack {
                        Text("\(index + 1)")
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                            .frame(width: 44, alignment: .leading)
                        Text(channel.name)
                            .lineLimit(1)
                    }
                }
            }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
    }
}
