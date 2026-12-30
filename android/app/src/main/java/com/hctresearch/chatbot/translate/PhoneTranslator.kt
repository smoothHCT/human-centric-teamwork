package com.hctresearch.chatbot.translate

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.webkit.PermissionRequest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * The phone's side of /Übersetzen: every message "tr.…" from the page (see
 * chatbot/translate/bridge.js) ends up here. Main thread only.
 */
class PhoneTranslator(
    private val activity: Activity,
    private val origin: String,
    private val quiet: () -> Unit, // stops the figure's voice
    private val send: (String) -> Unit,
) {
    private val scope = MainScope()
    private val engine = MlKit()
    private val post: (JSONObject) -> Unit = { send(it.toString()) }
    private val translations = Translations(engine, ::online, post)
    private val reader = Reader(engine, translations, post)
    private val pdf = PdfText(engine, activity.cacheDir, post)
    private var pdfJob: Job? = null // one PDF at a time
    private val speaker = Speaker(activity.applicationContext, post)
    private val extras = PhoneExtras(activity, post)
    private val cameraAsked = mutableListOf<Int>() // ids waiting for Android's question
    private var ready = false // the page listens for tr.open
    private var openAsked = false

    fun handle(json: JSONObject) {
        val id = json.optInt("id")
        when (json.optString("type")) {
            "tr.ready" -> {
                ready = true
                deliverOpen()
            }
            "tr.translate" -> answer(id) {
                val texts = json.getJSONArray("texts")
                translations.translate(id, List(texts.length()) { texts.getString(it) }, json.optString("from"), json.getString("to"))
            }
            "tr.scan" -> answer(id) { reader.scan(id, json.getString("image")) }
            "tr.read" -> answer(id) {
                reader.read(id, json.getString("image"), json.optString("from"), json.getString("to"))
            }
            "tr.pdf" -> {
                pdfJob?.cancel()
                val data = json.getString("data")
                pdfJob = answer(id) { pdf.read(id, data) }
            }
            "tr.pdfstop" -> pdfJob?.cancel()
            "tr.langs" -> answer(id) { translations.langs(id) }
            "tr.delete" -> answer(id) { translations.delete(id, json.getString("lang")) }
            "tr.say" -> if (away) {
                // Nothing is read aloud from the background.
                post(JSONObject().put("type", "tr.said").put("id", id))
            } else {
                quiet()
                speaker.say(id, json.optString("text"), json.optString("lang"))
            }
            "tr.hush" -> speaker.hush()
            "tr.camera" -> camera(id)
            "tr.calendar" -> extras.calendar(json)
            "tr.save" -> extras.save(json)
            "tr.sharefile" -> extras.shareFile(json)
            "tr.print" -> extras.print(json)
        }
    }

    // Whatever goes wrong, the page hears of it in words.
    private fun answer(id: Int, work: suspend () -> Unit): Job =
        scope.launch {
            try {
                work()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Problem) {
                problem(id, e.message.orEmpty())
            } catch (e: OutOfMemoryError) {
                problem(id, "Dafür reicht der Speicher gerade nicht.")
            } catch (e: Throwable) {
                problem(id, "Das hat nicht geklappt. Versuche es noch einmal.")
            }
        }

    private fun problem(id: Int, words: String) = post(Translations.message("tr.error", id).put("message", words))

    private fun online(): Boolean {
        val network = activity.getSystemService(ConnectivityManager::class.java)
        return network.getNetworkCapabilities(network.activeNetwork)
            ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
    }

    // -------------------------------------------------------------- the camera

    private fun camera(id: Int) {
        if (cameraGranted()) return tellCamera(id, true)
        cameraAsked += id
        if (cameraAsked.size == 1) activity.requestPermissions(arrayOf(Manifest.permission.CAMERA), CAMERA)
    }

    private fun cameraGranted() =
        activity.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    private fun tellCamera(id: Int, granted: Boolean) = post(Translations.message("tr.camera", id).put("granted", granted))

    /** The page wants the camera's picture: only ours gets it, and never the microphone this way. */
    fun webPermission(request: PermissionRequest) {
        val video = PermissionRequest.RESOURCE_VIDEO_CAPTURE
        if (isOurs(request.origin, origin) && video in request.resources && cameraGranted()) {
            request.grant(arrayOf(video))
        } else {
            request.deny()
        }
    }

    fun permission(requestCode: Int) {
        if (requestCode != CAMERA) return
        val granted = cameraGranted()
        cameraAsked.toList().forEach { tellCamera(it, granted) }
        cameraAsked.clear()
    }

    // ---------------------------------------------------- tile, shortcut, rest

    /** Opened by the quick tile or the app shortcut: the page is told once it listens. */
    fun open(intent: Intent?): Boolean {
        if (intent?.action != ACTION_OPEN) return false
        intent.action = null // only once, also after the screen is rebuilt
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) {
            openAsked = true
            deliverOpen()
        }
        return true
    }

    private fun deliverOpen() {
        if (!ready || !openAsked) return
        openAsked = false
        post(JSONObject().put("type", "tr.open"))
    }

    fun result(requestCode: Int, resultCode: Int, data: Intent?): Boolean {
        if (requestCode != PhoneExtras.SAVE) return false
        extras.saveTo(data?.data?.takeIf { resultCode == Activity.RESULT_OK })
        return true
    }

    fun hush() = speaker.hush()

    private var away = false // the app is not on the screen

    fun background(hidden: Boolean) {
        away = hidden
        if (hidden) speaker.hush()
    }

    fun close() {
        scope.cancel()
        speaker.close()
        extras.close()
        engine.close()
    }

    companion object {
        const val ACTION_OPEN = "com.hctresearch.chatbot.TRANSLATE"
        const val CAMERA = 11

        fun isOurs(asking: Uri, origin: String): Boolean {
            val own = Uri.parse(origin)
            return asking.scheme == own.scheme && asking.host == own.host && asking.port == own.port
        }
    }
}
