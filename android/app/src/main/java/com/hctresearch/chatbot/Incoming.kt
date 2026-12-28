package com.hctresearch.chatbot

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Base64
import java.io.ByteArrayOutputStream

/**
 * A text or picture another app hands over with "Teilen". It only ever goes
 * into the input field, and only content the other app has granted is read.
 */
object Incoming {
    const val MAX_PICTURE = 20 * 1024 * 1024
    private const val OWN = "com.hctresearch.chatbot.photos" // our camera's folder

    class Offer(val text: String, val picture: Uri?, val type: String)

    // The same share, addressed to the chat. The permission to read the picture goes along.
    fun forward(context: Context, share: Intent): Intent {
        val old = share.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        val intent = if (old) Intent() else Intent(share)
        return intent.setClass(context, MainActivity::class.java).setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_GRANT_READ_URI_PERMISSION,
        )
    }

    fun read(intent: Intent?): Offer? {
        if (intent?.action != Intent.ACTION_SEND) return null
        // Reopened from the list of recent apps: that was handled already.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return null
        val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString().orEmpty()
        val type = intent.type.orEmpty()
        @Suppress("DEPRECATION")
        val picture = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
            // Never our own files: another app must not call up the last camera photo.
            ?.takeIf { type.startsWith("image/") && it.scheme == ContentResolver.SCHEME_CONTENT && !it.authority.orEmpty().endsWith(OWN) }
        return if (text.isEmpty() && picture == null) null else Offer(text, picture, type)
    }

    // The picture as the page takes it; "data:," (which it cannot open) on failure.
    fun dataUrl(resolver: ContentResolver, picture: Uri, type: String, limit: Int = MAX_PICTURE): String = runCatching {
        resolver.openInputStream(picture)!!.use { stream ->
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(1 shl 16)
            while (true) {
                val count = stream.read(buffer)
                if (count < 0) break
                out.write(buffer, 0, count)
                require(out.size() <= limit) { "too large" }
            }
            "data:$type;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        }
    }.getOrDefault("data:,")
}
