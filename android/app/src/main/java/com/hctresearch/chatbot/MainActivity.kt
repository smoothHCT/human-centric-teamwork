package com.hctresearch.chatbot

import android.annotation.SuppressLint
import android.app.Activity
import android.media.AudioManager
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/** Shows the web interface from the APK's assets and connects it to the model. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var controller: ChatController
    private var page: JavaScriptReplyProxy? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        volumeControlStream = AudioManager.STREAM_MUSIC // volume keys control the voice
        web = WebView(this)
        val root = FrameLayout(this).apply { addView(web) }
        setContentView(root)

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
        web.settings.allowContentAccess = false
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)

            // The app never leaves its own page.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
        }
        // Only our bundled page may talk to the model.
        WebViewCompat.addWebMessageListener(web, "GemmaNative", setOf(ORIGIN)) { _, message, _, _, reply ->
            page = reply
            message.data?.let(controller::handle)
        }
        web.loadUrl("$ORIGIN/assets/index.html")
    }

    override fun onResume() {
        super.onResume()
        if (::controller.isInitialized) controller.resume()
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
    }
}
