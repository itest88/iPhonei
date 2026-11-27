package com.example.iptvplayer

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.net.Uri
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class MainActivity : Activity() {

    companion object {
        private const val REQ_OPEN_FILE = 42
    }

    private lateinit var prefs: SharedPreferences
    private lateinit var leftColumn: View
    private lateinit var middleColumn: View
    private lateinit var groupList: ListView
    private lateinit var channelList: ListView
    private lateinit var channelTitle: TextView
    private lateinit var playerView: PlayerView
    private lateinit var statusText: TextView
    private lateinit var nowText: TextView
    private lateinit var settingsButton: Button
    private lateinit var player: ExoPlayer
    private lateinit var groupAdapter: ArrayAdapter<String>
    private lateinit var channelAdapter: ArrayAdapter<String>

    private var groups: List<ChannelGroup> = emptyList()
    private var groupIdx = 0
    private var zapList: List<Channel> = emptyList()
    private var zapIdx = -1
    private var playing = false
    private var fullscreen = false

    private val numBuf = StringBuilder()
    private val handler = Handler(Looper.getMainLooper())
    private val commitNumberRunnable = Runnable { commitNumber() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = getSharedPreferences("iptv", MODE_PRIVATE)
        leftColumn = findViewById(R.id.leftColumn)
        middleColumn = findViewById(R.id.middleColumn)
        groupList = findViewById(R.id.groupList)
        channelList = findViewById(R.id.channelList)
        channelTitle = findViewById(R.id.channelTitle)
        playerView = findViewById(R.id.playerView)
        statusText = findViewById(R.id.statusText)
        nowText = findViewById(R.id.nowText)
        settingsButton = findViewById(R.id.settingsButton)

        groupAdapter = makeAdapter()
        channelAdapter = makeAdapter()
        groupList.adapter = groupAdapter
        channelList.adapter = channelAdapter

        // On TV, moving the focus over a group shows its channels.
        groupList.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                groupIdx = position
                refreshChannels()
            }

            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }
        channelList.onItemClickListener = AdapterView.OnItemClickListener { _, _, position, _ ->
            onChannelClicked(position)
        }
        settingsButton.setOnClickListener { showSettings() }

        player = ExoPlayer.Builder(this).build()
        playerView.player = player
        player.addListener(object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
                playing = false
                if (fullscreen) exitFullscreen()
                showError("تعذر تشغيل هذه القناة")
                refreshChannels()
                updateNow()
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (!playing) return
                when (playbackState) {
                    Player.STATE_BUFFERING -> showStatus("جارٍ التحميل...")
                    Player.STATE_READY -> hideStatus()
                    else -> {}
                }
            }
        })

        // Start with the last successful playlist, or the built-in default if there is none.
        val saved = prefs.getString("url", "") ?: ""
        val defaultUrl = PlaylistUrl.build(PlaylistUrl.DEFAULT_SERVER, PlaylistUrl.DEFAULT_USER, PlaylistUrl.DEFAULT_PASS)
        val startUrl = if (saved.isNotEmpty()) saved else defaultUrl
        loadPlaylist(startUrl)
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        player.release()
        super.onDestroy()
    }

    // ---------- remote control ----------

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action != KeyEvent.ACTION_DOWN) return super.dispatchKeyEvent(event)
        val code = event.keyCode

        if (fullscreen) {
            when (code) {
                KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> {
                    exitFullscreen()
                    return true
                }
                KeyEvent.KEYCODE_DPAD_UP -> { zapBy(1); return true }
                KeyEvent.KEYCODE_DPAD_DOWN -> { zapBy(-1); return true }
                KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT -> return true
            }
        }

        when (code) {
            KeyEvent.KEYCODE_CHANNEL_UP -> { zapBy(1); return true }
            KeyEvent.KEYCODE_CHANNEL_DOWN -> { zapBy(-1); return true }
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            KeyEvent.KEYCODE_MEDIA_PLAY,
            KeyEvent.KEYCODE_MEDIA_PAUSE -> { togglePause(); return true }
            KeyEvent.KEYCODE_MEDIA_STOP -> { stopPlayback(); return true }
        }

        if (code in KeyEvent.KEYCODE_0..KeyEvent.KEYCODE_9) {
            appendDigit(code - KeyEvent.KEYCODE_0)
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    // ---------- playlist ----------

    private fun showSettings() {
        val pad = (16 * resources.displayMetrics.density).toInt()
        val form = LinearLayout(this)
        form.orientation = LinearLayout.VERTICAL
        form.setPadding(pad, pad, pad, pad)

        val server = EditText(this)
        server.hint = "السيرفر، مثال: http://example.com"
        server.setText(prefs.getString("server", PlaylistUrl.DEFAULT_SERVER))
        server.setSingleLine(true)

        val user = EditText(this)
        user.hint = "اسم المستخدم"
        user.setText(prefs.getString("user", PlaylistUrl.DEFAULT_USER))
        user.setSingleLine(true)

        val pass = EditText(this)
        pass.hint = "كلمة السر"
        pass.setText(prefs.getString("pass", PlaylistUrl.DEFAULT_PASS))
        pass.setSingleLine(true)

        val full = EditText(this)
        full.hint = "أو الرابط الكامل (M3U)"
        full.setText(prefs.getString("url", ""))
        full.setSingleLine(true)

        form.addView(server)
        form.addView(user)
        form.addView(pass)
        form.addView(full)

        AlertDialog.Builder(this)
            .setTitle("إعدادات القائمة")
            .setView(form)
            .setPositiveButton("تحميل") { _, _ ->
                val serverText = server.text.toString().trim()
                val userText = user.text.toString().trim()
                val passText = pass.text.toString()
                val fullText = full.text.toString().trim()
                prefs.edit()
                    .putString("server", serverText)
                    .putString("user", userText)
                    .putString("pass", passText)
                    .apply()
                val url = if (fullText.isNotEmpty()) fullText else PlaylistUrl.build(serverText, userText, passText)
                loadPlaylist(url)
            }
            .setNeutralButton("فتح ملف") { _, _ -> openFilePicker() }
            .setNegativeButton("إلغاء", null)
            .show()
    }

    private fun openFilePicker() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
        intent.addCategory(Intent.CATEGORY_OPENABLE)
        intent.type = "*/*"
        startActivityForResult(intent, REQ_OPEN_FILE)
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_OPEN_FILE || resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        loadFromFile(uri)
    }

    private fun loadFromFile(uri: Uri) {
        showStatus("جارٍ فتح الملف...")
        thread {
            try {
                val text = contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                    ?: throw IOException("تعذر فتح الملف")
                val parsed = M3UParser.parse(text)
                runOnUiThread {
                    if (parsed.isEmpty()) showError("لم يتم العثور على قنوات في الملف") else applyChannels(parsed)
                }
            } catch (e: Exception) {
                runOnUiThread { showError("تعذر قراءة الملف: ${e.message ?: ""}") }
            }
        }
    }

    private fun loadPlaylist(url: String) {
        if (!url.startsWith("http://", true) && !url.startsWith("https://", true)) {
            showError("يجب أن يبدأ الرابط بـ http:// أو https://")
            return
        }
        showStatus("جارٍ تحميل القائمة...")

        thread {
            try {
                val parsed = M3UParser.parse(fetch(url))
                runOnUiThread {
                    if (parsed.isEmpty()) {
                        showError("لم يتم العثور على قنوات في هذه القائمة")
                    } else {
                        prefs.edit().putString("url", url).apply()
                        applyChannels(parsed)
                    }
                }
            } catch (e: Exception) {
                runOnUiThread { showError("تعذر التحميل: ${e.message ?: "خطأ في الشبكة"}") }
            }
        }
    }

    @Throws(IOException::class)
    private fun fetch(url: String): String {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 15000
        conn.readTimeout = 60000
        // Many IPTV providers reject the default Android user agent; players like VLC are accepted.
        conn.setRequestProperty("User-Agent", "VLC/3.0.20 LibVLC/3.0.20")
        conn.setRequestProperty("Accept", "*/*")
        try {
            if (conn.responseCode !in 200..299) {
                throw IOException("رمز الحالة ${conn.responseCode}")
            }
            return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    private fun applyChannels(parsed: List<Channel>) {
        stopPlayback()
        groups = M3UParser.buildGroups(parsed)
        groupIdx = 0

        groupAdapter.clear()
        for (group in groups) {
            groupAdapter.add("${group.name} (${group.channels.size})")
        }
        groupList.setSelection(0)
        refreshChannels()
        hideStatus()
        showToast("تم تحميل ${parsed.size} قناة")
        groupList.requestFocus()
    }

    private fun visibleChannels(): List<Channel> = groups.getOrNull(groupIdx)?.channels ?: emptyList()

    private fun refreshChannels() {
        val list = visibleChannels()
        channelAdapter.clear()
        for ((i, channel) in list.withIndex()) {
            val marker = if (playing && zapList === list && zapIdx == i) "▶ " else ""
            channelAdapter.add("$marker${i + 1}. ${channel.name}")
        }
        channelTitle.text = "القنوات (${list.size})"
    }

    // ---------- playback ----------

    private fun onChannelClicked(position: Int) {
        val list = visibleChannels()
        // OK on the channel that is already playing goes fullscreen.
        if (playing && zapList === list && zapIdx == position) {
            enterFullscreen()
        } else {
            playAt(list, position)
        }
    }

    private fun playAt(list: List<Channel>, index: Int) {
        val channel = list.getOrNull(index) ?: return
        zapList = list
        zapIdx = index
        playing = true

        player.setMediaItem(MediaItem.fromUri(channel.url))
        player.prepare()
        player.playWhenReady = true

        if (list === visibleChannels()) channelList.setSelection(index)
        refreshChannels()
        updateNow()
    }

    private fun zapBy(delta: Int) {
        val list = if (playing) zapList else visibleChannels()
        if (list.isEmpty()) return
        val base = if (playing) zapIdx else maxOf(0, channelList.selectedItemPosition)
        val next = ((base + delta) % list.size + list.size) % list.size
        playAt(list, next)
    }

    private fun togglePause() {
        if (!playing) return
        if (player.isPlaying) {
            player.pause()
            showStatus("إيقاف مؤقت")
        } else {
            player.play()
            hideStatus()
        }
    }

    private fun stopPlayback() {
        player.stop()
        playing = false
        updateNow()
        refreshChannels()
    }

    private fun appendDigit(digit: Int) {
        if (numBuf.length >= 4) numBuf.setLength(0)
        numBuf.append(digit)
        showStatus("القناة $numBuf")
        handler.removeCallbacks(commitNumberRunnable)
        handler.postDelayed(commitNumberRunnable, 1200)
    }

    private fun commitNumber() {
        val n = numBuf.toString().toIntOrNull() ?: 0
        numBuf.setLength(0)
        val list = if (playing) zapList else visibleChannels()
        if (n in 1..list.size) {
            playAt(list, n - 1)
        } else {
            hideStatus()
            showToast("لا توجد قناة بهذا الرقم")
        }
    }

    private fun enterFullscreen() {
        fullscreen = true
        leftColumn.visibility = View.GONE
        middleColumn.visibility = View.GONE
        nowText.visibility = View.GONE
    }

    private fun exitFullscreen() {
        fullscreen = false
        leftColumn.visibility = View.VISIBLE
        middleColumn.visibility = View.VISIBLE
        nowText.visibility = View.VISIBLE
        channelList.requestFocus()
    }

    private fun updateNow() {
        val channel = if (playing) zapList.getOrNull(zapIdx) else null
        nowText.text = if (channel != null) {
            "${zapIdx + 1}. ${channel.name}  •  ${channel.group}"
        } else {
            "لا توجد قناة قيد التشغيل"
        }
    }

    // ---------- helpers ----------

    private fun makeAdapter(): ArrayAdapter<String> =
        object : ArrayAdapter<String>(this, android.R.layout.simple_list_item_1, ArrayList<String>()) {
            override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
                val view = super.getView(position, convertView, parent) as TextView
                view.setTextColor(Color.WHITE)
                view.textSize = 20f
                return view
            }
        }

    private fun showStatus(message: String) {
        statusText.text = message
        statusText.visibility = View.VISIBLE
    }

    private fun hideStatus() {
        statusText.visibility = View.GONE
    }

    private fun showError(message: String) {
        showStatus(message)
        showToast(message)
    }

    private fun showToast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }
}
