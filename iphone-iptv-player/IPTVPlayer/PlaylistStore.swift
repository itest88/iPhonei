import Foundation

@MainActor
final class PlaylistStore: ObservableObject {
    @Published var playlistURL: String
    @Published private(set) var channels: [Channel] = []
    @Published private(set) var groups: [ChannelGroup] = []
    @Published private(set) var isLoading = false
    @Published private(set) var errorMessage: String?

    private let defaultsKey = "playlistUrl"

    init() {
        playlistURL = UserDefaults.standard.string(forKey: defaultsKey) ?? ""
    }

    /// Downloads and parses the playlist. The URL is saved only after a successful load.
    func load() async {
        let text = playlistURL.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: text), let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else {
            errorMessage = "يجب أن يبدأ الرابط بـ http:// أو https://"
            return
        }

        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            var request = URLRequest(url: url)
            request.timeoutInterval = 60
            let (data, response) = try await URLSession.shared.data(for: request)

            if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
                errorMessage = "تعذر تحميل القائمة (رمز الحالة: \(http.statusCode))"
                return
            }

            let parsed = M3UParser.parse(String(decoding: data, as: UTF8.self))
            guard !parsed.isEmpty else {
                errorMessage = "لم يتم العثور على قنوات في هذه القائمة"
                return
            }

            playlistURL = text
            channels = parsed
            groups = Self.buildGroups(parsed)
            UserDefaults.standard.set(text, forKey: defaultsKey)
        } catch {
            errorMessage = "تعذر الاتصال بالرابط: \(error.localizedDescription)"
        }
    }

    /// "All" first, then groups in the order they first appear in the playlist.
    private static func buildGroups(_ channels: [Channel]) -> [ChannelGroup] {
        var order: [String] = []
        var byName: [String: [Channel]] = [:]
        for channel in channels {
            if byName[channel.group] == nil {
                order.append(channel.group)
                byName[channel.group] = []
            }
            byName[channel.group]?.append(channel)
        }
        var result = [ChannelGroup(id: "__all__", name: "الكل", channels: channels)]
        for name in order {
            result.append(ChannelGroup(id: name, name: name, channels: byName[name] ?? []))
        }
        return result
    }
}
