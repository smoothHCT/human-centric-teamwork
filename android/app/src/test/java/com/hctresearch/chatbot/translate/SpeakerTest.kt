package com.hctresearch.chatbot.translate

import android.os.Looper
import android.speech.tts.TextToSpeech
import java.util.Locale
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowTextToSpeech

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class SpeakerTest {
    private val sent = mutableListOf<JSONObject>()
    private val speaker = Speaker(RuntimeEnvironment.getApplication(), { sent += it })

    @After
    fun forget() = ShadowTextToSpeech.reset()

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()
    private fun engine() = shadowOf(ShadowTextToSpeech.getLastTextToSpeechInstance())
    private fun start(status: Int = TextToSpeech.SUCCESS) {
        engine().onInitListener.onInit(status)
        idle()
    }

    @Test
    fun readsAloudAndSaysWhenItIsDone() {
        ShadowTextToSpeech.addLanguageAvailability(Locale.forLanguageTag("es-ES"))
        speaker.say(3, "Hola, ¿qué tal?", "es-ES")
        assertTrue(sent.isEmpty())
        start()
        idle()
        assertEquals("Hola, ¿qué tal?", engine().lastSpokenText)
        assertEquals("tr.said", sent.single().getString("type"))
        assertEquals(3, sent.single().getInt("id"))
        assertFalse(sent.single().has("error"))
    }

    @Test
    fun namesTheLanguageWithoutAVoice() {
        speaker.say(1, "Bonjour", "fr-FR")
        start()
        assertTrue(sent.single().getString("error").contains("Französisch"))
    }

    @Test
    fun saysWhenTheEngineCannotStartAndHushEndsTheWait() {
        speaker.say(1, "Hallo", "de-DE")
        start(TextToSpeech.ERROR)
        assertTrue(sent.single().getString("error").contains("Sprachausgabe"))
        speaker.say(2, "Hallo", "de-DE") // tries again
        speaker.hush()
        assertEquals(2, sent.last().getInt("id"))
        assertFalse(sent.last().has("error"))
        speaker.hush()
        assertEquals(2, sent.size)
    }

    @Test
    fun cutsLongTextsAfterSentences() {
        val text = "Eins zwei drei. Vier fünf sechs. Sieben acht neun."
        assertEquals(listOf("Eins zwei drei.", "Vier fünf sechs.", "Sieben acht neun."), Speaker.parts(text, 20))
        assertEquals(listOf("abcde", "fgh"), Speaker.parts("abcdefgh", 5))
    }
}
