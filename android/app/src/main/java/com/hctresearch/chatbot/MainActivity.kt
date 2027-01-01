package com.hctresearch.chatbot

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.provider.MediaStore
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.hctresearch.chatbot.translate.PhoneTranslator
import java.io.File
import kotlin.concurrent.thread
import kotlin.math.roundToInt
import org.json.JSONObject

/** Shows the web interface from the APK's assets and connects it to the model. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private lateinit var controller: ChatController
    private lateinit var ears: Ears
    private lateinit var translator: PhoneTranslator // /Übersetzen
    private val clock = PhoneClock(this)
    private val dictation by lazy { Dictation(this) { page?.postMessage(it) } } // „Aufnehmen“
    private val checksum by lazy { Checksum(applicationContext) { runOnUiThread { page?.postMessage(it) } } }
    private var recordOnline = false // for after the question about the microphone
    private val checkIn by lazy { CheckIn(this) }
    private val pc by lazy { // the Logbuch's sync with the PC
        val kept = getSharedPreferences("pc", MODE_PRIVATE) // stays on this phone (data_rules.xml)
        val vault = object : Vault {
            override fun get() = kept.getString("pairing", null)
            override fun put(value: String?) = kept.edit().putString("pairing", value).apply()
        }
        PcSync(vault, { WifiNet.of(applicationContext) }, Build.MODEL, { runOnUiThread { page?.postMessage(it) } })
    }
    private var askingToNotify = false
    private var listeningIn = Ears.GERMAN // for after the question about the microphone
    private var page: JavaScriptReplyProxy? = null
    private var clockHeight = 0f // of the status bar, in the page's pixels
    private var shared: JSONObject? = null // from another app, waiting for the page
    private var chosenFiles: ValueCallback<Array<Uri>>? = null // waiting for a photo
    private val cameraFile get() = File(cacheDir, "photos/camera.jpg")

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        volumeControlStream = AudioManager.STREAM_MUSIC // volume keys control the voice
        web = WebView(this)
        root = FrameLayout(this).apply { addView(web) }
        setContentView(root)
        matchColours()
        fastestScreen()

        // The page reaches up behind the status bar, so that its colours do, and
        // keeps clear of it itself. Navigation bar and keyboard stay outside it.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val area = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime() or
                    WindowInsetsCompat.Type.displayCutout(), // the camera, held sideways
            )
            view.setPadding(area.left, 0, area.right, area.bottom)
            clockHeight = area.top / resources.displayMetrics.density
            keepClear()
            WindowInsetsCompat.CONSUMED
        }

        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            Toast.makeText(this, "Bitte aktualisiere „Android System WebView“.", Toast.LENGTH_LONG).show()
            finish()
            return
        }

        controller = ChatController(applicationContext) { page?.postMessage(it) }
        ears = Ears(this) { page?.postMessage(it) }
        translator = PhoneTranslator(this, ORIGIN, controller::pause) { page?.postMessage(it) }

        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true // remembers that the voice is muted
        web.settings.allowFileAccess = false
        web.settings.mediaPlaybackRequiresUserGesture = false // the camera's preview starts by itself
        fitFont()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)

            override fun onPageFinished(view: WebView, url: String) = keepClear()

            // Android may end the page to free memory: build the screen anew
            // instead of closing the app.
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                root.removeView(view)
                view.destroy()
                recreate()
                return true
            }

            // The app never leaves its own page.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams,
            ): Boolean {
                chosenFiles?.onReceiveValue(null)
                chosenFiles = callback
                // A picture for the chat or the camera, or a file to translate.
                if (params.acceptTypes.any { it.startsWith("image/") }) {
                    choosePhoto()
                } else {
                    // PDFs only where the page asks for them (a notebook's sources).
                    pickDocument(pdf = params.acceptTypes.any { it.contains("pdf") })
                }
                return true
            }

            override fun onPermissionRequest(request: PermissionRequest) = translator.webPermission(request)
        }
        // Only our bundled page may talk to the model.
        WebViewCompat.addWebMessageListener(web, "GemmaNative", setOf(ORIGIN)) { _, message, _, _, reply ->
            page = reply
            message.data?.let(::handle)
        }
        web.loadUrl("$ORIGIN/assets/index.html")
        if (savedInstanceState == null) receive(intent)
    }

    // The microphone and the clock belong to the screen, everything else to the controller.
    private fun handle(message: String) {
        val json = runCatching { JSONObject(message) }.getOrNull() ?: return
        deliverShared() // the page is listening now
        if (json.optString("type").startsWith("tr.")) return translator.handle(json)
        if (json.optString("type").startsWith("pc.")) return pc.handle(json)
        if (json.optString("type").startsWith("rec.")) return record(json)
        if (json.optString("type").startsWith("sha.")) return sha(json.optString("type"))
        when (json.optString("type")) {
            "listen" -> listen(json.optString("lang").ifEmpty { Ears.GERMAN })
            "unlisten" -> if (json.optBoolean("finish")) ears.finish() else ears.stop()
            "alarm" -> page?.postMessage(
                JSONObject().put("type", "alarmed").put("id", json.getInt("id")).put("error", clock.set(json)).toString(),
            )
            "clock" -> clock.show(json.optBoolean("timers"))
            // While Android's question is open, nothing is blocked yet: its answer follows.
            "checkin" -> if (!checkIn.plan(json) && !askingToNotify) answerCheckIn()
            "checkinPermission" -> if (!Minor.isSet(this)) askToNotify()
            "restrict" -> {
                controller.handle(message)
                if (Minor.isSet(this)) checkIn.plan(JSONObject()) // takes back a waiting one
            }
            "awake" -> web.keepScreenOn = json.optBoolean("on")
            "haptic" -> haptic(json.optString("kind"))
            "copy" -> copy(json.optString("text"))
            "share" -> share(json.optString("text"))
            else -> controller.handle(message)
        }
    }

    private fun record(json: JSONObject) {
        if (json.optString("type") != "rec.start") return dictation.stop()
        recordOnline = json.optBoolean("online")
        controller.pause() // she must not talk into it
        translator.hush()
        ears.abandon()
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            dictation.start(recordOnline)
        } else {
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), RECORD)
        }
    }

    private fun sha(type: String) {
        when (type) {
            "sha.ready" -> checksum.ready()
            "sha.stop" -> checksum.stop()
            "sha.pick" -> {
                val open = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                runCatching { startActivityForResult(open, SHA_FILE) }
            }
        }
    }

    // A short tick under the finger. It needs no permission and stays silent where the
    // phone's own setting for touch vibration is off.
    private fun haptic(kind: String) {
        web.performHapticFeedback(
            when {
                kind == "answer" -> HapticFeedbackConstants.CONTEXT_CLICK
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> HapticFeedbackConstants.CONFIRM
                else -> HapticFeedbackConstants.KEYBOARD_TAP
            },
        )
    }

    private fun copy(text: String) {
        getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Nachricht", text))
    }

    private fun share(text: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        startActivity(Intent.createChooser(send, "Teilen"))
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        receive(intent)
    }

    private fun receive(intent: Intent?) {
        if (::translator.isInitialized && translator.open(intent)) return
        if (checksum.open(intent)) return
        val offer = Incoming.read(intent) ?: return
        intent?.action = null // only once, also after the screen is rebuilt
        val picture = offer.picture ?: return offer(offer.text, "")
        thread {
            val image = Incoming.dataUrl(contentResolver, picture, offer.type)
            runOnUiThread { offer(offer.text, image) }
        }
    }

    private fun offer(text: String, image: String) {
        shared = JSONObject().put("type", "shared").put("text", text).put("image", image)
        deliverShared()
    }

    private fun deliverShared() {
        val waiting = shared ?: return
        val listener = page ?: return
        shared = null
        listener.postMessage(waiting.toString())
    }

    private fun listen(language: String) {
        listeningIn = language
        controller.pause() // she must not hear herself
        translator.hush() // nor the translation
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            ears.listen(language)
        } else {
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MICROPHONE)
        }
    }

    // Android asks about notifications from version 13 on.
    private fun askToNotify() {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            askingToNotify = true
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), NOTIFICATIONS)
        } else {
            answerCheckIn()
        }
    }

    private fun answerCheckIn() {
        page?.postMessage(checkIn.answer())
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == PHOTO_CAMERA) {
            if (chosenFiles != null) pickPhoto()
            return
        }
        if (::translator.isInitialized) translator.permission(requestCode)
        if (requestCode == RECORD) {
            if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
                dictation.start(recordOnline)
            } else {
                page?.postMessage(
                    JSONObject().put("type", "rec.state").put("state", "error").put("onDevice", false)
                        .put("error", "Ohne die Erlaubnis für das Mikrofon kann ich nicht aufnehmen.").toString(),
                )
            }
            return
        }
        if (requestCode == NOTIFICATIONS) {
            askingToNotify = false
            return answerCheckIn()
        }
        if (requestCode != MICROPHONE || !::ears.isInitialized) return
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) ears.listen(listeningIn) else ears.refused()
    }

    // The page is dark whatever the phone says: the bars must be too.
    override fun onConfigurationChanged(newConfig: Configuration) {
        theme.applyStyle(R.style.Theme_Chatbot, true) // before the page is told
        super.onConfigurationChanged(newConfig)
        if (::root.isInitialized) matchColours()
        if (::controller.isInitialized) fitFont()
    }

    // Screens with 120 pictures a second often hold an app like this one at 60:
    // ask for the fastest the screen has at its present size. (The phone's own
    // setting for smooth motion, and battery saving, still have the last word.)
    private fun fastestScreen() {
        @Suppress("DEPRECATION")
        val screen = windowManager.defaultDisplay ?: return
        val now = screen.mode
        val fastest = screen.supportedModes
            .filter { it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight }
            .maxByOrNull { it.refreshRate } ?: return
        window.attributes = window.attributes.apply { preferredDisplayModeId = fastest.modeId }
    }

    // The system's large print is followed, but only as far as the page holds it.
    private fun fitFont() {
        web.settings.textZoom = (resources.configuration.fontScale * 100).roundToInt().coerceAtMost(120)
    }

    private fun matchColours() {
        val background = getColor(R.color.background)
        root.setBackgroundColor(background) // behind the navigation bar
        web.setBackgroundColor(background)
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = false // white on the night
            isAppearanceLightNavigationBars = false
        }
    }

    private fun keepClear() {
        web.evaluateJavascript("document.documentElement.style.setProperty('--top', '${clockHeight}px')", null)
    }

    // Back first goes back inside the page.
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!::controller.isInitialized) return leave()
        web.evaluateJavascript(CLOSE_SHEET) { closed -> if (closed != "true") leave() }
    }

    @Suppress("DEPRECATION")
    private fun leave() = super.onBackPressed()

    // Since the app may use the camera itself, Android wants its permission
    // also for the camera app: ask first, and without it offer only the gallery.
    private fun choosePhoto() {
        if (mayUseCamera() || !packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) return pickPhoto()
        requestPermissions(arrayOf(Manifest.permission.CAMERA), PHOTO_CAMERA)
    }

    private fun mayUseCamera() = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    // Word, text and Markdown files. Phones often don't know .md and call it
    // "octet-stream"; the page looks at the name again.
    private fun pickDocument(pdf: Boolean) {
        val types = listOfNotNull(DOCX, "text/*", "application/octet-stream", "application/pdf".takeIf { pdf })
        val open = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, types.toTypedArray())
        runCatching { startActivityForResult(open, DOCUMENT) }.onFailure {
            chosenFiles?.onReceiveValue(null)
            chosenFiles = null
        }
    }

    // From the gallery, or taken now with the camera.
    private fun pickPhoto() {
        val gallery = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
        cameraFile.parentFile?.mkdirs()
        cameraFile.delete()
        val target = FileProvider.getUriForFile(this, "$packageName.photos", cameraFile)
        val camera = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            .putExtra(MediaStore.EXTRA_OUTPUT, target)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        camera.clipData = ClipData.newRawUri("", target)
        val chooser = Intent.createChooser(gallery, "Foto wählen")
        if (mayUseCamera()) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
        startActivityForResult(chooser, PHOTO)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (::translator.isInitialized && translator.result(requestCode, resultCode, data)) return
        if (requestCode == SHA_FILE) {
            data?.data?.takeIf { resultCode == RESULT_OK }?.let(checksum::start)
            return
        }
        if (requestCode == DOCUMENT) {
            chosenFiles?.onReceiveValue(data?.data?.takeIf { resultCode == RESULT_OK }?.let { arrayOf(it) })
            chosenFiles = null
            return
        }
        if (requestCode != PHOTO) return
        val photo = if (resultCode != RESULT_OK) {
            null
        } else {
            data?.data ?: cameraFile.takeIf { it.length() > 0 }
                ?.let { FileProvider.getUriForFile(this, "$packageName.photos", it) }
        }
        val waiting = chosenFiles
        chosenFiles = null
        if (waiting != null) {
            waiting.onReceiveValue(photo?.let { arrayOf(it) })
        } else if (photo != null) {
            // Android closed the app while the camera was open: hand the photo
            // to the new page the way a shared picture comes.
            thread {
                val image = Incoming.dataUrl(contentResolver, photo, "image/jpeg")
                runOnUiThread { offer("", image) }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        if (::translator.isInitialized) translator.background(false)
    }

    override fun onStop() {
        // No talking or listening from the background.
        if (::controller.isInitialized) controller.pause()
        if (::ears.isInitialized) ears.abandon()
        // (The question about the microphone is not „gone“: it only lies over the app.)
        if (::controller.isInitialized) dictation.abandon()
        if (::translator.isInitialized) translator.background(true)
        super.onStop()
    }

    override fun onDestroy() {
        page = null
        if (::controller.isInitialized) dictation.abandon()
        checksum.stop()
        if (::controller.isInitialized) controller.close()
        if (::ears.isInitialized) ears.stop()
        if (::translator.isInitialized) translator.close()
        web.destroy()
        super.onDestroy()
    }

    private companion object {
        const val ORIGIN = "https://appassets.androidplatform.net"
        const val PHOTO = 1
        const val MICROPHONE = 2
        const val NOTIFICATIONS = 3
        const val PHOTO_CAMERA = 4
        const val DOCUMENT = 5 // (the translator's own codes start at 11)
        const val RECORD = 6
        const val SHA_FILE = 7
        const val DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        // (Not the age question at the first start: there, back leaves the app.)
        // The page's own views go back first (window.appBack), then its sheets.
        const val CLOSE_SHEET = "(() => { if (window.appBack?.()) return true; " +
            "const sheet = [...document.querySelectorAll('dialog[open]:not([data-required])')].pop(); " +
            "sheet?.close(); return !!sheet; })()"
    }
}
