import Foundation

struct Channel: Identifiable, Hashable {
    let id = UUID()
    let name: String
    let group: String
    let url: URL
}

struct ChannelGroup: Identifiable {
    let id: String
    let name: String
    let channels: [Channel]
}

/// Minimal M3U / M3U8 parser.
///
///     #EXTINF:-1 tvg-logo="..." group-title="News",Channel name
///     https://server/stream.m3u8
enum M3UParser {
    static func parse(_ text: String) -> [Channel] {
        var channels: [Channel] = []
        var pendingName: String?
        var pendingGroup = "Other"

        for raw in text.components(separatedBy: .newlines) {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.isEmpty { continue }

            if line.hasPrefix("#EXTINF") {
                guard let colon = line.firstIndex(of: ":") else { continue }
                let body = String(line[line.index(after: colon)...])
                let parts = splitInfo(body)
                if parts.name.isEmpty {
                    pendingName = attribute("tvg-name", in: parts.attrs)
                } else {
                    pendingName = parts.name
                }
                pendingGroup = attribute("group-title", in: parts.attrs) ?? "Other"
            } else if line.hasPrefix("#") {
                continue // #EXTM3U, #EXTVLCOPT and other directives
            } else {
                if let url = URL(string: line), let scheme = url.scheme?.lowercased(),
                   scheme == "http" || scheme == "https" {
                    channels.append(Channel(
                        name: pendingName ?? line,
                        group: pendingGroup,
                        url: url
                    ))
                }
                pendingName = nil
                pendingGroup = "Other"
            }
        }
        return channels
    }

    /// Splits `-1 attr="x",Name` at the first comma that is not inside quotes.
    private static func splitInfo(_ body: String) -> (attrs: String, name: String) {
        var inQuotes = false
        for index in body.indices {
            let ch = body[index]
            if ch == "\"" {
                inQuotes.toggle()
            } else if ch == "," && !inQuotes {
                let attrs = String(body[..<index])
                let name = String(body[body.index(after: index)...]).trimmingCharacters(in: .whitespaces)
                return (attrs, name)
            }
        }
        return (body, "")
    }

    private static func attribute(_ key: String, in text: String) -> String? {
        guard let regex = try? NSRegularExpression(pattern: "\(key)=\"([^\"]*)\"", options: [.caseInsensitive]) else {
            return nil
        }
        let range = NSRange(text.startIndex..., in: text)
        guard let match = regex.firstMatch(in: text, range: range),
              let valueRange = Range(match.range(at: 1), in: text) else {
            return nil
        }
        return String(text[valueRange])
    }
}
