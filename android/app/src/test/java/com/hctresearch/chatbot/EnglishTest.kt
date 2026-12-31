package com.hctresearch.chatbot

import android.content.Intent
import android.content.pm.ResolveInfo
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.os.Looper
import android.speech.RecognitionService
import android.speech.RecognizerIntent
import java.io.File
import java.io.InputStream
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.ServerSocket
import java.time.Duration
import java.util.Collections
import kotlin.concurrent.thread
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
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
class EnglishTest {
    private val context = RuntimeEnvironment.getApplication()
    private val sent = mutableListOf<JSONObject>()
    private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    private val requests = Collections.synchronizedList(mutableListOf<Pair<String, String>>()) // first line, body
    @Volatile private var mode = "ok"

    // Plays ElevenLabs and, for the download, a file server.
    @Before
    fun start() {
        Minor.set(context, false) // a grown-up has answered the age question
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: break
                thread(isDaemon = true) {
                    socket.use {
                        val input = it.getInputStream()
                        val first = input.line()
                        var length = 0
                        while (true) {
                            val line = input.line()
                            if (line.isEmpty()) break
                            if (line.startsWith("Content-Length:", true)) length = line.substringAfter(':').trim().toInt()
                        }
                        val body = ByteArray(length)
                        var at = 0
                        while (at < length) at += input.read(body, at, length - at).also { n -> check(n >= 0) }
                        requests.add(first to body.decodeToString())
                        val (status, answer) = when {
                            mode == "gone" -> "404 Not Found" to ByteArray(0)
                            "voices" in first && "embeddings" !in first ->
                                "200 OK" to """{"voices":[{"voice_id":"d","name":"Lena","labels":{"gender":"female"}}]}""".toByteArray()
                            "text-to" in first && mode == "mute" -> "500 Oops" to ByteArray(0)
                            "text-to" in first -> "200 OK" to ByteArray(9600) // 0.2 s of silence
                            else -> "200 OK" to "not the file".toByteArray()
                        }
                        it.getOutputStream().apply {
                            write("HTTP/1.1 $status\r\nContent-Length: ${answer.size}\r\nConnection: close\r\n\r\n".toByteArray())
                            write(answer)
                            flush()
                        }
                    }
                }
            }
        }
    }

    private fun InputStream.line(): String {
        val text = StringBuilder()
        while (true) {
            val next = read()
            if (next < 0 || next == '\n'.code) return text.toString().trimEnd('\r')
            text.append(next.toChar())
        }
    }

    @After
    fun stop() = server.close()

    private val base get() = "http://127.0.0.1:${server.localPort}"
    private fun localStore() = VoiceStore(context, english = true) { it.replace("https://huggingface.co", base) }
    private fun voice() = Voice(context, { sent += JSONObject(it) }, localStore()) { ElevenLabs(it, base) }

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()
    private fun waitFor(what: () -> Boolean) {
        repeat(500) {
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(10))
            if (what()) return
            Thread.sleep(10)
        }
        throw AssertionError("timed out: $sent")
    }

    private fun of(type: String) = sent.filter { it.getString("type") == type }
    private fun english() = of("english").last()

    // Without the warm-up of the German zeros, which reports on its own when it fails.
    private fun answers() = sent.map { it.getString("type") }.filter { it != "voice" }

    private fun parts(name: String): List<Triple<String, String, Long>> {
        val field = VoiceStore::class.java.getDeclaredField(name).apply { isAccessible = true }
        return (field.get(null) as List<*>).map { part ->
            fun read(what: String) = part!!.javaClass.getDeclaredField(what).apply { isAccessible = true }.get(part)
            Triple(read("name") as String, read("url") as String, read("size") as Long)
        }
    }

    // Files of the right size make a voice count as downloaded.
    private fun downloaded(list: String, folder: String) {
        val into = File(context.getExternalFilesDir(null), folder).apply { mkdirs() }
        for ((name, _, size) in parts(list)) RandomAccessFile(File(into, name), "rw").use { it.setLength(size) }
    }

    @Test
    fun theGermanVoiceStaysWhereAndAsItWas() {
        val german = parts("PARTS")
        assertEquals(139_471_093L, german.sumOf { it.third })
        assertEquals(
            "https://huggingface.co/KevinAHM/pocket-tts-onnx/resolve/58a6d00cf13d239b6748cb0769f35c580a8f606c/onnx/german/bundle.json",
            german.first().second,
        )
        assertEquals(
            "https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/" +
                "e041936c75475d350b405bc870bcf7c22da4e9e6/languages/german/embeddings/mary.safetensors",
            german.last().second,
        )
        val english = parts("ENGLISH_PARTS")
        assertEquals(german.map { it.first }, english.map { it.first })
        assertEquals(139_470_614L, english.sumOf { it.third })
        assertTrue(english.all { "english_2026-04" in it.second && "german" !in it.second })
        assertEquals("pocket", VoiceStore(context).folder.name)
        assertEquals("pocket-en", VoiceStore(context, english = true).folder.name)

        downloaded("PARTS", "pocket")
        assertTrue("an update finds it", VoiceStore(context).isComplete)
        assertTrue(!VoiceStore(context, english = true).isComplete)
    }

    @Test
    fun withoutAnEnglishVoiceNothingIsSaidAndThePageDoesNotWait() {
        downloaded("PARTS", "pocket") // only German
        val voice = voice()
        val audio = shadowOf(context.getSystemService(AudioManager::class.java))
        sent.clear()
        voice.say("Good morning!", english = true)
        idle()
        assertEquals(listOf("spoken"), answers())
        assertNull("the German model is not asked", audio.lastAudioFocusRequest)
        voice.reportEnglish()
        assertEquals("""{"type":"english","state":"missing"}""", english().toString())
        assertTrue("nothing is loaded unasked", requests.isEmpty())
        voice.close()
    }

    @Test
    fun aBrokenEnglishVoiceLeavesTheGermanOneAlone() {
        downloaded("PARTS", "pocket")
        downloaded("ENGLISH_PARTS", "pocket-en") // the right sizes, but only zeros
        val voice = voice()
        voice.reportEnglish()
        assertEquals("ready", english().getString("state"))
        voice.say("Good morning!", english = true)
        waitFor { of("spoken").isNotEmpty() && english().getString("state") == "error" }
        assertTrue(english().getString("text").startsWith("Englische Stimme: "))
        sent.clear()
        voice.say("Again.", english = true)
        idle()
        assertEquals(listOf("spoken"), answers())
        voice.report()
        // (The German zeros may have failed their own warm-up here; the English error is not theirs.)
        assertTrue("Englische" !in of("voice").last().getString("detail"))
        voice.close()
    }

    @Test
    fun theDownloadStartsOnlyOnRequestAndIsChecked() {
        val voice = voice()
        voice.reportEnglish()
        idle()
        assertTrue(requests.isEmpty())

        voice.loadEnglish()
        assertEquals("downloading", english().getString("state"))
        assertEquals(0L, english().getLong("received"))
        assertEquals(139_470_614L, english().getLong("total"))
        waitFor { english().getString("state") == "error" }
        assertEquals("Die Stimme wurde beschädigt geladen.", english().getString("text"))
        assertEquals(
            "GET /KevinAHM/pocket-tts-onnx/resolve/58a6d00cf13d239b6748cb0769f35c580a8f606c/onnx/english_2026-04/bundle.json HTTP/1.1",
            requests.single().first,
        )
        val folder = File(context.getExternalFilesDir(null), "pocket-en")
        assertEquals("nothing half-done stays", emptyList<String>(), folder.list().orEmpty().toList())

        mode = "gone"
        voice.loadEnglish() // once more
        waitFor { english().getString("state") == "error" }
        assertEquals("Download fehlgeschlagen (HTTP 404).", english().getString("text"))

        downloaded("ENGLISH_PARTS", "pocket-en")
        voice.loadEnglish()
        assertEquals("ready", english().getString("state"))
        assertTrue("the German voice is not touched", !File(context.getExternalFilesDir(null), "pocket").exists())
        voice.close()
    }

    @Test
    fun elevenLabsSpeaksEnglishWithoutADownload() {
        context.getSharedPreferences("voice", 0).edit().putString("elevenlabs", "k").commit()
        val voice = voice()
        voice.reportEnglish() // asked before the sign-in is through
        assertEquals("missing", english().getString("state"))
        waitFor { english().getString("state") == "ready" } // told by itself
        voice.loadEnglish()
        assertEquals("ready", english().getString("state"))
        assertTrue(requests.none { "huggingface" in it.first || "resolve" in it.first })

        fun say(text: String, english: Boolean, speed: Float): Double {
            sent.clear()
            voice.say(text, english, speed)
            waitFor { of("spoken").isNotEmpty() }
            return of("sound").first().getDouble("step")
        }
        val slow = say("Nice to meet you.", english = true, speed = 0.8f)
        assertEquals("en", JSONObject(requests.last().second).getString("language_code"))
        val german = say("Hallo.", english = false, speed = 0.8f)
        assertEquals("de", JSONObject(requests.last().second).getString("language_code"))
        assertEquals("only English is slowed", german / 0.8, slow, 0.001)

        // It fails and there is no English model: the page is told, nothing else speaks.
        mode = "mute"
        sent.clear()
        voice.say("See you.", english = true)
        waitFor { of("spoken").isNotEmpty() }
        assertEquals(1, of("notice").size)
        assertTrue(of("sound").isEmpty())

        voice.connect("")
        assertEquals("missing", english().getString("state"))
        voice.close()
    }

    @Test
    fun thePageReachesItThroughTheController() {
        downloaded("PARTS", "pocket")
        val controller = ChatController(context) { sent += JSONObject(it) }
        controller.handle("""{"type":"english"}""")
        assertEquals("missing", english().getString("state"))
        sent.clear()
        controller.handle("""{"type":"say","text":"Hello.","speed":0.85,"lang":"en"}""")
        idle()
        assertEquals(listOf("spoken"), answers())
    }

    @Test
    fun listensForBritishEnglishAndSaysWhatToDoWhenItCannot() {
        val info = ResolveInfo().apply { serviceInfo = ServiceInfo().apply { packageName = "speech"; name = "Service" } }
        shadowOf(context.packageManager).addResolveInfoForIntent(Intent(RecognitionService.SERVICE_INTERFACE), info)
        ShadowSpeechRecognizer.setIsOnDeviceRecognitionAvailable(true)
        val ears = Ears(context) { sent += JSONObject(it) }
        fun listen(language: String? = null): ShadowSpeechRecognizer {
            if (language == null) ears.listen() else ears.listen(language)
            idle()
            return shadowOf(ShadowSpeechRecognizer.getLatestSpeechRecognizer())
        }
        fun ShadowSpeechRecognizer.asked() = lastRecognizerIntent.getStringExtra(RecognizerIntent.EXTRA_LANGUAGE)

        val onDevice = listen("en-GB")
        assertEquals("en-GB", onDevice.asked())
        onDevice.triggerOnError(13) // English is not installed on the phone
        idle()
        val other = shadowOf(ShadowSpeechRecognizer.getLatestSpeechRecognizer())
        assertNotSame(onDevice, other)
        assertEquals("the other one is asked for English too", "en-GB", other.asked())
        for (error in listOf(13, 12, android.speech.SpeechRecognizer.ERROR_NETWORK)) {
            val shadow = listen("en-GB")
            sent.clear()
            shadow.triggerOnError(error)
            idle()
            assertEquals("off", sent.single().getString("state"))
            assertTrue(sent.single().getString("error").startsWith("Englisch kann dein Handy gerade nicht erkennen."))
        }

        // German is as before, still on the device.
        val german = listen()
        assertEquals("de-DE", german.asked())
        german.triggerOnReadyForSpeech(android.os.Bundle())
        idle()
        assertEquals(true, sent.last().getBoolean("onDevice"))
    }
}
