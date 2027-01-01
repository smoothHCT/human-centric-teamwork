package com.hctresearch.chatbot

import android.content.Intent
import android.content.pm.ResolveInfo
import android.content.pm.ServiceInfo
import android.os.Bundle
import android.os.Looper
import android.speech.RecognitionService
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.time.Duration
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSpeechRecognizer

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class DictationTest {
    private val context = RuntimeEnvironment.getApplication()
    private val sent = mutableListOf<JSONObject>()
    private val dictation = Dictation(context) { sent += JSONObject(it) }

    private fun install(onDevice: Boolean) {
        val info = ResolveInfo().apply { serviceInfo = ServiceInfo().apply { packageName = "speech"; name = "Service" } }
        shadowOf(context.packageManager).addResolveInfoForIntent(Intent(RecognitionService.SERVICE_INTERFACE), info)
        ShadowSpeechRecognizer.setIsOnDeviceRecognitionAvailable(onDevice)
    }

    private fun idle(millis: Long = 0) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(millis))
    private fun recognizer() = ShadowSpeechRecognizer.getLatestSpeechRecognizer()
    private fun results(text: String) = Bundle().apply { putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(text)) }
    private fun states() = sent.filter { it.getString("type") == "rec.state" }.map { it.getString("state") }
    private fun words() = sent.filter { it.getString("type") == "rec.part" }.map { it.getString("text") }

    @Test
    fun withoutRecognitionOnThePhoneItAsksFirst() {
        install(onDevice = false)
        dictation.start(false)
        idle()
        assertEquals(listOf("needsOnline"), states())
        assertTrue(!dictation.active)
        // With a yes it records.
        sent.clear()
        dictation.start(true)
        idle()
        assertEquals(listOf("listening"), states())
    }

    @Test
    fun goesOnFromSentenceToSentenceUntilStopped() {
        install(onDevice = true)
        dictation.start(false)
        idle()
        assertEquals(listOf("listening"), states())
        var shadow = shadowOf(recognizer())
        assertEquals("de-DE", shadow.lastRecognizerIntent.getStringExtra(RecognizerIntent.EXTRA_LANGUAGE))
        shadow.triggerOnResults(results("Erster Satz."))
        idle()
        shadow = shadowOf(recognizer())
        shadow.triggerOnError(SpeechRecognizer.ERROR_NO_MATCH) // a pause is no failure
        idle(200)
        shadow = shadowOf(recognizer())
        shadow.triggerOnPartialResults(results("Zweiter"))
        dictation.stop()
        idle()
        shadow.triggerOnResults(results("Zweiter Satz."))
        idle()
        assertEquals(listOf("Erster Satz.", "Zweiter Satz."), words())
        assertEquals("done", states().last())
    }

    @Test
    fun aBrokenRecognizerIsReplacedAndAfterAWhileGivenUp() {
        install(onDevice = true)
        dictation.start(false)
        idle()
        val first = recognizer()
        shadowOf(first).triggerOnPartialResults(results("halb gesagt"))
        idle()
        shadowOf(first).triggerOnError(SpeechRecognizer.ERROR_CLIENT)
        idle(1000)
        assertNotSame(first, recognizer())
        assertEquals(listOf("halb gesagt"), words())
        repeat(8) {
            shadowOf(recognizer()).triggerOnError(SpeechRecognizer.ERROR_CLIENT)
            idle(3000)
        }
        assertEquals("done", states().last())
        assertTrue(sent.last().getString("error").isNotEmpty())
        assertTrue(!dictation.active)
    }

    @Test
    fun leavingTheAppEndsItAndKeepsTheWords() {
        install(onDevice = true)
        dictation.start(false)
        idle()
        shadowOf(recognizer()).triggerOnPartialResults(results("noch mitten drin"))
        idle()
        dictation.abandon()
        assertEquals(listOf("noch mitten drin"), words())
        assertEquals("done", states().last())
    }
}
