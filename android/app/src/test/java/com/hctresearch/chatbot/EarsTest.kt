package com.hctresearch.chatbot

import android.content.ComponentName
import android.content.pm.ResolveInfo
import android.content.pm.ServiceInfo
import android.os.Bundle
import android.os.Looper
import android.speech.RecognitionService
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.content.Intent
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSpeechRecognizer

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class EarsTest {
    private val context = RuntimeEnvironment.getApplication()
    private val sent = mutableListOf<JSONObject>()
    private val ears = Ears(context) { sent += JSONObject(it) }

    private fun installService() {
        val info = ResolveInfo().apply { serviceInfo = ServiceInfo().apply { packageName = "speech"; name = "Service" } }
        shadowOf(context.packageManager).addResolveInfoForIntent(Intent(RecognitionService.SERVICE_INTERFACE), info)
        ShadowSpeechRecognizer.setIsOnDeviceRecognitionAvailable(false)
    }

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()
    private fun listen(): ShadowSpeechRecognizer {
        ears.listen()
        idle()
        return shadowOf(ShadowSpeechRecognizer.getLatestSpeechRecognizer())
    }
    private fun results(text: String) = Bundle().apply { putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(text)) }

    @Test
    fun withoutAnyRecognitionItSaysSo() {
        ShadowSpeechRecognizer.setIsOnDeviceRecognitionAvailable(false)
        ears.listen()
        assertEquals("off", sent.single().getString("state"))
        assertTrue(sent.single().getString("error").contains("Spracherkennung"))
    }

    @Test
    fun hearsASentenceInGerman() {
        installService()
        val shadow = listen()
        val intent = shadow.lastRecognizerIntent
        assertEquals("de-DE", intent.getStringExtra(RecognizerIntent.EXTRA_LANGUAGE))
        assertTrue(intent.getBooleanExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false))
        shadow.triggerOnReadyForSpeech(Bundle())
        shadow.triggerOnPartialResults(results("Wie geht"))
        shadow.triggerOnResults(results("Wie geht es dir"))
        idle()
        assertEquals(
            listOf("mic listening", "heard Wie geht false", "heard Wie geht es dir true", "mic off"),
            sent.map {
                if (it.getString("type") == "mic") "mic ${it.getString("state")}"
                else "heard ${it.getString("text")} ${it.getBoolean("final")}"
            },
        )
        assertEquals("", sent.last().getString("error"))
    }

    @Test
    fun silenceIsNoErrorAndProblemsAreNamed() {
        installService()
        var shadow = listen()
        shadow.triggerOnError(SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
        idle()
        assertEquals("", sent.last().getString("error"))
        shadow = listen()
        shadow.triggerOnError(SpeechRecognizer.ERROR_NETWORK)
        idle()
        assertEquals("Die Spracherkennung braucht gerade Internet.", sent.last().getString("error"))
    }

    @Test
    fun afterStoppingNothingMoreArrives() {
        installService()
        val shadow = listen()
        ears.stop()
        idle()
        sent.clear()
        shadow.triggerOnResults(results("zu spät"))
        idle()
        assertTrue(sent.isEmpty())
    }

    @Test
    fun fallsBackWhenTheDeviceCannotDoGerman() {
        installService()
        ShadowSpeechRecognizer.setIsOnDeviceRecognitionAvailable(true)
        val first = listen()
        val onDevice = ShadowSpeechRecognizer.getLatestSpeechRecognizer()
        first.triggerOnError(13)
        idle()
        val second = ShadowSpeechRecognizer.getLatestSpeechRecognizer()
        assertTrue(second !== onDevice)
        shadowOf(second).triggerOnReadyForSpeech(Bundle())
        idle()
        assertEquals(false, sent.last().getBoolean("onDevice"))
        assertTrue(sent.none { it.getString("state") == "off" })
    }

    @Test
    fun namesTheLanguageItCannotHear() {
        installService()
        ears.listen("es-ES")
        idle()
        shadowOf(ShadowSpeechRecognizer.getLatestSpeechRecognizer()).triggerOnError(13)
        idle()
        assertTrue(sent.last().getString("error").startsWith("Spanisch kann dein Handy"))
    }
}
