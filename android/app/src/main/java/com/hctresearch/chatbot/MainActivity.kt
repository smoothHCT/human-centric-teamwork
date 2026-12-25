package com.hctresearch.chatbot

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.content.res.Configuration
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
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
import java.io.File

/** Shows the web interface from the APK's assets and connects it to the model. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private lateinit var controller: ChatController
    private var page: JavaScriptReplyProxy? = null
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

        // Keep clear of the status bar, navigation bar and keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val area = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.setPadding(area.left, area.top, area.right, area.bottom)
            WindowInsetsCompat.CONSUMED
        }

        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            Toast.makeText(this, "Bitte aktualisiere „Android System WebView“.", Toast.LENGTH_LONG).show()
            finish()
            return
        }

        controller = ChatController(applicationContext) { page?.postMessage(it) }

        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true // remembers that the voice is muted
        web.settings.allowFileAccess = false
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)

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
                pickPhoto()
                return true
            }
        }
        // Only our bundled page may talk to the model.
        WebViewCompat.addWebMessageListener(web, "GemmaNative", setOf(ORIGIN)) { _, message, _, _, reply ->
            page = reply
            message.data?.let(controller::handle)
        }
        web.loadUrl("$ORIGIN/assets/index.html")
    }

    // Light or dark as the phone is set, also when that changes while running.
    override fun onConfigurationChanged(newConfig: Configuration) {
        theme.applyStyle(R.style.Theme_Chatbot, true) // before the page is told
        super.onConfigurationChanged(newConfig)
        if (::root.isInitialized) matchColours()
    }

    private fun matchColours() {
        val background = getColor(R.color.background)
        root.setBackgroundColor(background) // shows behind the system bars
        web.setBackgroundColor(background)
        val light = resources.getBoolean(R.bool.light_bars)
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    // Back first closes an open sheet.
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!::controller.isInitialized) return leave()
        web.evaluateJavascript(CLOSE_SHEET) { closed -> if (closed != "true") leave() }
    }

    @Suppress("DEPRECATION")
    private fun leave() = super.onBackPressed()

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
        val chooser = Intent.createChooser(gallery, "Foto wählen").putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
        startActivityForResult(chooser, PHOTO)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != PHOTO) return
        val photo = if (resultCode != RESULT_OK) {
            null
        } else {
            data?.data ?: cameraFile.takeIf { it.length() > 0 }
                ?.let { FileProvider.getUriForFile(this, "$packageName.photos", it) }
        }
        chosenFiles?.onReceiveValue(photo?.let { arrayOf(it) })
        chosenFiles = null
    }

    override fun onStop() {
        // No talking from the background.
        if (::controller.isInitialized) controller.pause()
        super.onStop()
    }

    override fun onDestroy() {
        page = null
        if (::controller.isInitialized) controller.close()
        web.destroy()
        super.onDestroy()
    }

    private companion object {
        const val ORIGIN = "https://appassets.androidplatform.net"
        const val PHOTO = 1
        const val CLOSE_SHEET = "(() => { const sheet = document.querySelector('dialog[open]'); sheet?.close(); return !!sheet; })()"
    }
}
