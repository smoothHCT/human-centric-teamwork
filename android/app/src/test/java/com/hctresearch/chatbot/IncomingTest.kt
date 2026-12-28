package com.hctresearch.chatbot

import android.content.Intent
import android.net.Uri
import java.io.ByteArrayInputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class IncomingTest {
    private val resolver = RuntimeEnvironment.getApplication().contentResolver
    private fun send(type: String) = Intent(Intent.ACTION_SEND).setType(type)

    @Test
    fun takesASharedText() {
        val offer = Incoming.read(send("text/plain").putExtra(Intent.EXTRA_TEXT, "https://example.org"))!!
        assertEquals("https://example.org", offer.text)
        assertNull(offer.picture)
    }

    @Test
    fun ignoresOtherStartsAndReturnsFromRecents() {
        assertNull(Incoming.read(Intent(Intent.ACTION_MAIN)))
        assertNull(Incoming.read(send("text/plain")))
        val old = send("text/plain").putExtra(Intent.EXTRA_TEXT, "alt").addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)
        assertNull(Incoming.read(old))
    }

    @Test
    fun readsOnlyGrantedContentNeverFiles() {
        val file = send("image/jpeg").putExtra(Intent.EXTRA_STREAM, Uri.parse("file:///data/data/x/shared_prefs/keys.xml"))
        assertNull(Incoming.read(file))
        val picture = Uri.parse("content://gallery/1")
        assertEquals(picture, Incoming.read(send("image/jpeg").putExtra(Intent.EXTRA_STREAM, picture))!!.picture)
    }

    @Test
    fun turnsThePictureIntoADataUrlWithinALimit() {
        val picture = Uri.parse("content://gallery/1")
        shadowOf(resolver).registerInputStreamSupplier(picture) { ByteArrayInputStream(byteArrayOf(1, 2, 3)) }
        assertEquals("data:image/jpeg;base64,AQID", Incoming.dataUrl(resolver, picture, "image/jpeg"))
        assertEquals("data:,", Incoming.dataUrl(resolver, picture, "image/jpeg", limit = 2))
    }

    @Test
    fun handsOverToTheOneChatWithTheShare() {
        val shared = send("image/png").putExtra(Intent.EXTRA_STREAM, Uri.parse("content://gallery/1"))
        val forwarded = Incoming.forward(RuntimeEnvironment.getApplication(), shared)
        assertEquals(MainActivity::class.java.name, forwarded.component!!.className)
        assertEquals(Uri.parse("content://gallery/1"), Incoming.read(forwarded)!!.picture)
        val needed = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_NEW_TASK
        assertEquals(needed, forwarded.flags and needed)
        val again = Incoming.forward(RuntimeEnvironment.getApplication(), shared.addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY))
        assertNull(Incoming.read(again))
    }
}
