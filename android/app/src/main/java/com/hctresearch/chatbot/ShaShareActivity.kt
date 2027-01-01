package com.hctresearch.chatbot

import android.app.Activity
import android.os.Bundle

/**
 * „SHA prüfen“ in the share menu of other apps. Like [ShareActivity] it has no
 * screen of its own and hands over to the one chat.
 */
class ShaShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startActivity(Checksum.forward(this, intent))
        finish()
    }
}
