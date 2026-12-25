package com.hctresearch.chatbot

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import java.io.File
import java.security.MessageDigest

/**
 * The model file: far too large for the APK, so Android's download manager
 * fetches it once. It keeps running when the app is closed.
 */
class ModelStore(private val context: Context) {
    private val manager = context.getSystemService(DownloadManager::class.java)
    private val prefs = context.getSharedPreferences("model", Context.MODE_PRIVATE)

    private val folder: File
        get() = context.getExternalFilesDir(null) ?: error("Kein Speicher verfügbar.")
    private val part get() = File(folder, "$NAME.part")
    val file get() = File(folder, NAME)

    val isComplete get() = file.length() == SIZE
    val isDownloading get() = prefs.contains(KEY)

    sealed interface Progress {
        data class Running(val fraction: Double, val waiting: Boolean) : Progress
        data object Finished : Progress
        data class Failed(val message: String) : Progress
    }

    fun startDownload() {
        check(folder.usableSpace > SIZE + 300_000_000) {
            "Zu wenig Speicher: Es werden etwa 3 GB freier Platz gebraucht."
        }
        part.delete()
        val request = DownloadManager.Request(Uri.parse(URL))
            .setTitle("Gemma 4 E2B (Chatbot-Modell)")
            .setDestinationInExternalFilesDir(context, null, part.name)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
        prefs.edit().putLong(KEY, manager.enqueue(request)).apply()
    }

    fun progress(): Progress {
        if (isComplete) return Progress.Finished // another screen has checked it already
        val id = prefs.getLong(KEY, -1)
        manager.query(DownloadManager.Query().setFilterById(id)).use { row ->
            if (!row.moveToFirst()) return fail("Der Download wurde abgebrochen.")
            fun long(column: String) = row.getLong(row.getColumnIndexOrThrow(column))
            return when (long(DownloadManager.COLUMN_STATUS).toInt()) {
                DownloadManager.STATUS_SUCCESSFUL -> Progress.Finished
                DownloadManager.STATUS_FAILED ->
                    fail("Download fehlgeschlagen (Code ${long(DownloadManager.COLUMN_REASON)}).")
                else -> Progress.Running(
                    long(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR).toDouble() / SIZE,
                    long(DownloadManager.COLUMN_STATUS).toInt() == DownloadManager.STATUS_PAUSED,
                )
            }
        }
    }

    /** Checks the finished download against the published checksum. Slow. */
    fun install() = synchronized(INSTALL) {
        if (!isComplete) verify()
    }

    private fun verify() {
        val digest = MessageDigest.getInstance("SHA-256")
        part.inputStream().use { input ->
            val buffer = ByteArray(1 shl 20)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                digest.update(buffer, 0, count)
            }
        }
        val actual = digest.digest().joinToString("") { "%02x".format(it) }
        val valid = actual == SHA256 && part.renameTo(file)
        forget() // also removes the .part file if it is still there
        check(valid) { "Die geladene Datei ist beschädigt. Bitte erneut laden." }
    }

    private fun fail(message: String): Progress {
        forget()
        return Progress.Failed(message)
    }

    private fun forget() {
        val id = prefs.getLong(KEY, -1)
        prefs.edit().remove(KEY).apply()
        manager.remove(id)
    }

    private companion object {
        val INSTALL = Any() // one check at a time in the whole app
        const val KEY = "download"
        const val NAME = "gemma-4-E2B-it.litertlm"
        const val SIZE = 2_481_831_936L
        const val SHA256 = "3bbd6af6e175fec302cf1a0ebbbf13a0dd15a446215e20abec980042d9f27415"
        const val URL = "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/" +
            "resolve/c6a1202a829ddd234650c1adaebfa7215c935c8b/$NAME"
    }
}
