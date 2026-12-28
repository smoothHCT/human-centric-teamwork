package com.hctresearch.chatbot

import android.app.Activity
import android.os.Bundle

/**
 * Where "Teilen" in other apps arrives. It has no screen of its own: it hands
 * over to the one chat, so that there is never a second one with a second model.
 */
class ShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startActivity(Incoming.forward(this, intent))
        finish()
    }
}
