package com.example.iptvplayer

data class Channel(val name: String, val group: String, val url: String)

data class ChannelGroup(val name: String, val channels: List<Channel>)

/** Minimal M3U / M3U8 parser.
 *
 *  #EXTINF:-1 tvg-logo="..." group-title="News",Channel name
 *  https://server/stream.m3u8
 */
object M3UParser {

    private val attrRegex = Regex("([A-Za-z0-9_-]+)=\"([^\"]*)\"")

    fun parse(text: String): List<Channel> {
        val out = ArrayList<Channel>()
        var pendingName: String? = null
        var pendingGroup = "Other"

        for (raw in text.lines()) {
            val line = raw.trim()
            if (line.isEmpty()) continue

            if (line.startsWith("#EXTINF")) {
                val colon = line.indexOf(':')
                if (colon < 0) continue
                val parts = splitInfo(line.substring(colon + 1))
                val attrs = parts.first
                val name = parts.second
                pendingName = if (name.isNotEmpty()) name else attribute("tvg-name", attrs)
                pendingGroup = attribute("group-title", attrs) ?: "Other"
            } else if (line.startsWith("#")) {
                // #EXTM3U, #EXTVLCOPT and other directives are ignored.
                continue
            } else {
                if (line.startsWith("http://", ignoreCase = true) ||
                    line.startsWith("https://", ignoreCase = true)) {
                    out.add(Channel(pendingName ?: line, pendingGroup, line))
                }
                pendingName = null
                pendingGroup = "Other"
            }
        }
        return out
    }

    /** Groups in playlist order, with "All" first. */
    fun buildGroups(channels: List<Channel>): List<ChannelGroup> {
        val order = ArrayList<String>()
        val byName = HashMap<String, MutableList<Channel>>()
        for (channel in channels) {
            val list = byName[channel.group] ?: ArrayList<Channel>().also {
                byName[channel.group] = it
                order.add(channel.group)
            }
            list.add(channel)
        }
        return listOf(ChannelGroup("الكل", channels)) + order.map { ChannelGroup(it, byName[it]!!) }
    }

    /** Splits `-1 attr="x",Name` at the first comma that is not inside quotes. */
    private fun splitInfo(body: String): Pair<String, String> {
        var inQuotes = false
        for ((i, ch) in body.withIndex()) {
            if (ch == '"') {
                inQuotes = !inQuotes
            } else if (ch == ',' && !inQuotes) {
                return Pair(body.substring(0, i), body.substring(i + 1).trim())
            }
        }
        return Pair(body, "")
    }

    private fun attribute(key: String, text: String): String? =
        attrRegex.findAll(text)
            .firstOrNull { it.groupValues[1].equals(key, ignoreCase = true) }
            ?.groupValues?.get(2)
}
