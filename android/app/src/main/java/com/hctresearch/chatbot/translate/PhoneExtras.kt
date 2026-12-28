package com.hctresearch.chatbot.translate

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.CalendarContract
import android.util.Base64
import android.webkit.WebResourceRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.concurrent.thread
import org.json.JSONObject

/** Calendar entry, "Speichern unter", sharing a file, printing. */
class PhoneExtras(private val activity: Activity, private val send: (JSONObject) -> Unit) {
    private var saving = 0 // the id of the save that waits for the person's choice
    private var printing: WebView? = null // kept while Android prints it
    private val waiting get() = File(activity.cacheDir, "tr/save.bin")

    fun calendar(json: JSONObject) {
        val time = if (json.isNull("time")) null else json.optString("time").ifEmpty { null }
        runCatching {
            activity.startActivity(calendarIntent(json.optString("title"), json.getString("date"), time, ZoneId.systemDefault()))
        }.onFailure { tell("Der Kalender ließ sich nicht öffnen.") }
    }

    /** Android's "Speichern unter". The bytes wait in a file, should Android end the app meanwhile. */
    fun save(json: JSONObject) {
        val id = json.optInt("id")
        if (saving != 0) send(error(saving, NOT_SAVED))
        saving = 0
        runCatching {
            waiting.parentFile?.mkdirs()
            waiting.writeBytes(Base64.decode(json.getString("data"), Base64.DEFAULT))
            val choose = Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(json.optString("mime").ifEmpty { ANY })
                .putExtra(Intent.EXTRA_TITLE, safeName(json.optString("name")))
            activity.startActivityForResult(choose, SAVE)
            saving = id
        }.onFailure { send(error(id, "Speichern geht auf diesem Handy gerade nicht.")) }
    }

    fun saveTo(target: Uri?) {
        val id = saving
        saving = 0
        if (target == null) {
            waiting.delete()
            if (id != 0) send(error(id, NOT_SAVED))
            return
        }
        thread {
            val done = runCatching {
                activity.contentResolver.openOutputStream(target, "wt")!!.use { out ->
                    waiting.inputStream().use { it.copyTo(out) }
                }
            }.isSuccess
            waiting.delete()
            activity.runOnUiThread {
                when {
                    id == 0 -> tell(if (done) "Gespeichert." else SAVE_FAILED) // the page is a new one
                    done -> send(Translations.message("tr.saved", id))
                    else -> send(error(id, SAVE_FAILED))
                }
            }
        }
    }

    fun shareFile(json: JSONObject) {
        runCatching {
            val folder = File(activity.cacheDir, "share")
            folder.deleteRecursively() // only the latest one stays
            folder.mkdirs()
            val file = File(folder, safeName(json.optString("name")))
            file.writeBytes(Base64.decode(json.getString("data"), Base64.DEFAULT))
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.photos", file)
            val share = Intent(Intent.ACTION_SEND)
                .setType(json.optString("mime").ifEmpty { ANY })
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            share.clipData = ClipData.newRawUri("", uri)
            activity.startActivity(Intent.createChooser(share, "Teilen"))
        }.onFailure { tell("Teilen hat nicht geklappt.") }
    }

    /** Prints a page of its own, without scripts and without network; "Als PDF speichern" is there too. */
    fun print(json: JSONObject) {
        val title = json.optString("title").ifEmpty { "Protokoll" }
        runCatching {
            val page = WebView(activity)
            page.settings.apply {
                javaScriptEnabled = false
                blockNetworkLoads = true
                allowFileAccess = false
                allowContentAccess = false
            }
            printing?.destroy()
            printing = page
            page.webViewClient = object : WebViewClient() {
                private var sent = false

                // Android may end the renderer to free memory: without this it
                // would take the whole app with it.
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    view.destroy()
                    if (printing === view) printing = null
                    return true
                }

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                override fun onPageFinished(view: WebView, url: String) {
                    if (sent || view !== printing) return
                    sent = true
                    runCatching {
                        (activity.getSystemService(Context.PRINT_SERVICE) as PrintManager)
                            .print(title, view.createPrintDocumentAdapter(title), PrintAttributes.Builder().build())
                    }.onFailure { tell("Drucken geht auf diesem Handy gerade nicht.") }
                }
            }
            page.loadDataWithBaseURL(null, json.getString("html"), "text/html", "utf-8", null)
        }.onFailure { tell("Drucken geht auf diesem Handy gerade nicht.") }
    }

    fun close() {
        printing?.destroy()
        printing = null
    }

    private fun tell(words: String) = Toast.makeText(activity, words, Toast.LENGTH_LONG).show()

    private fun error(id: Int, words: String) = Translations.message("tr.error", id).put("message", words)

    companion object {
        const val SAVE = 12
        private const val ANY = "application/octet-stream"
        private const val NOT_SAVED = "Nicht gespeichert."
        private const val SAVE_FAILED = "Die Datei ließ sich nicht speichern."

        /** The calendar's form, filled in; the person saves it there. */
        fun calendarIntent(title: String, date: String, time: String?, zone: ZoneId): Intent {
            val day = LocalDate.parse(date)
            val intent = Intent(Intent.ACTION_INSERT)
                .setData(CalendarContract.Events.CONTENT_URI)
                .putExtra(CalendarContract.Events.TITLE, title)
            val begin: Long
            val end: Long
            if (time == null) {
                // Whole days are counted in UTC.
                begin = day.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
                end = day.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
                intent.putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, true)
            } else {
                begin = day.atTime(LocalTime.parse(time)).atZone(zone).toInstant().toEpochMilli()
                end = begin + 60 * 60 * 1000
            }
            return intent.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
                .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, end)
        }

        // Only a name, never a path.
        fun safeName(name: String): String {
            val clean = name.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim().trimStart('.', ' ')
            if (clean.isEmpty()) return "Datei"
            if (clean.length <= 80) return clean
            val ending = clean.substringAfterLast('.', "").takeIf { it.length in 1..8 }
            return if (ending == null) clean.take(80) else clean.take(79 - ending.length) + "." + ending
        }
    }
}
