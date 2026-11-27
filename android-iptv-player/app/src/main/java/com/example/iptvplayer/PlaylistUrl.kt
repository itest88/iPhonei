package com.example.iptvplayer

import java.net.URLEncoder

object PlaylistUrl {
    // Default subscription, pre-filled in the settings dialog and used on first start.
    const val DEFAULT_SERVER = "http://saixb.zibak.ru"
    const val DEFAULT_USER = "CX9YL3Q"
    const val DEFAULT_PASS = "Z7ATGWR"

    /** Builds the M3U URL used by Xtream-style providers from server, username and password. */
    fun build(server: String, username: String, password: String): String {
        val base = server.trim().trimEnd('/')
        val user = URLEncoder.encode(username.trim(), "UTF-8")
        val pass = URLEncoder.encode(password.trim(), "UTF-8")
        return "$base/get.php?username=$user&password=$pass&type=m3u_plus&output=mpegts"
    }
}
