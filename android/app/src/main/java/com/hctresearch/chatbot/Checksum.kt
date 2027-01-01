package com.hctresearch.chatbot

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import android.provider.OpenableColumns
import java.io.InputStream
import java.security.MessageDigest
import kotlin.concurrent.thread
import org.json.JSONObject

/**
 * The SHA-256 of a file, worked out on the phone as it is read: nothing of the
 * file is kept, and nothing goes anywhere. The page gets {type: "sha.file",
 * name, size}, then "sha.progress" {done} and "sha.done" {hash} or "sha.error".
 */
class Checksum(private val context: Context, private val send: (String) -> Unit) {
    @Volatile
    private var run = 0 // raised by each start and stop: an older reading gives up

    private var waiting: Uri? = null // shared from another app, before the page listens
    private var listening = false

    /** The page is there; a file shared meanwhile is read now. */
    fun ready() {
        listening = true
        val shared = waiting ?: return
        waiting = null
        start(shared)
    }

    /** A file another app hands over with "Teilen" → „SHA prüfen“. */
    fun open(intent: Intent?): Boolean {
        if (intent?.action != ACTION) return false
        intent.action = null // only once, also after the screen is rebuilt
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return true
        val file = intent.data?.takeIf(::allowed) ?: return true
        if (listening) start(file) else waiting = file
        return true
    }

    fun start(file: Uri) {
        val mine = ++run
        thread {
            try {
                var name = "Datei"
                var size = -1L
                runCatching {
                    context.contentResolver.query(file, null, null, null, null)?.use { row ->
                        if (row.moveToFirst()) {
                            val named = row.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            if (named >= 0) name = row.getString(named) ?: name
                            val sized = row.getColumnIndex(OpenableColumns.SIZE)
                            if (sized >= 0 && !row.isNull(sized)) size = row.getLong(sized)
                        }
                    }
                }
                tell(mine, message("sha.file").put("name", name.take(200)).put("size", size))
                var told = SystemClock.uptimeMillis()
                var count = 0L
                val hash = context.contentResolver.openInputStream(file)!!.use { stream ->
                    sha256(stream, { mine != run }) { done ->
                        count = done
                        val now = SystemClock.uptimeMillis()
                        if (now - told >= 200) {
                            told = now
                            tell(mine, message("sha.progress").put("done", done))
                        }
                    }
                } ?: return@thread
                tell(mine, message("sha.done").put("hash", hash).put("size", count))
            } catch (e: Exception) {
                tell(mine, message("sha.error").put("message", "Diese Datei ließ sich nicht lesen."))
            }
        }
    }

    fun stop() {
        run += 1
    }

    private fun tell(mine: Int, json: JSONObject) {
        if (mine == run) send(json.toString())
    }

    private fun message(type: String) = JSONObject().put("type", type)

    companion object {
        const val ACTION = "com.hctresearch.chatbot.SHA"
        private const val OWN = "com.hctresearch.chatbot.photos"

        // Only content another app has granted, never a path and never our own files.
        fun allowed(file: Uri) =
            file.scheme == ContentResolver.SCHEME_CONTENT && !file.authority.orEmpty().endsWith(OWN)

        // The same share, addressed to the chat. The permission to read goes along.
        fun forward(context: Context, share: Intent): Intent {
            @Suppress("DEPRECATION")
            val file = share.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.takeIf(::allowed)
            val old = share.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
            val intent = Intent(context, MainActivity::class.java).setFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_GRANT_READ_URI_PERMISSION,
            )
            if (file != null && !old) intent.setAction(ACTION).setData(file)
            return intent
        }

        /** In hexadecimal; null once [stopped]. */
        fun sha256(input: InputStream, stopped: () -> Boolean = { false }, progress: (Long) -> Unit = {}): String? {
            val digest = MessageDigest.getInstance("SHA-256")
            val buffer = ByteArray(1 shl 16)
            var done = 0L
            while (true) {
                if (stopped()) return null
                val count = input.read(buffer)
                if (count < 0) break
                digest.update(buffer, 0, count)
                done += count
                progress(done)
            }
            return digest.digest().joinToString("") { "%02x".format(it) }
        }
    }
}
