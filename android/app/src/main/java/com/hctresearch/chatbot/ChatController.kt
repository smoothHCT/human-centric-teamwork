package com.hctresearch.chatbot

import android.content.Context
import android.util.Log
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject

/** Answers the messages of the web interface (see backend.js). Main thread only. */
class ChatController(private val context: Context, private val send: (String) -> Unit) {
    private val scope = MainScope()
    private val store = ModelStore(context)
    private val voice = Voice(context, send)
    private val prefs = context.getSharedPreferences("engine", Context.MODE_PRIVATE)
    private val generation = Mutex()

    private var engine: Engine? = null
    private var session: ChatSession? = null
    private var onGpu = false
    private var setup: Job? = null
    private var state = status("missing")
    private var activeId = 0
    private var stoppedId = 0

    init {
        runCatching {
            if (store.isComplete || store.isDownloading) prepare()
        }.onFailure { show(status("error", detail = it.message.orEmpty())) }
    }

    fun handle(message: String) {
        val json = JSONObject(message)
        when (json.getString("type")) {
            "status" -> {
                send(state)
                voice.report()
            }
            "voice" -> voice.install()
            "nextVoice" -> voice.next()
            "say" -> voice.say(json.getString("text"), json.optDouble("speed", 1.0).toFloat())
            "hush" -> voice.hush()
            "setup" -> prepare()
            "generate" -> generate(json)
            "stop" -> if (json.getInt("id") == activeId) {
                stoppedId = activeId
                session?.cancel()
            }
        }
    }

    /** Downloads the model if needed, then loads it. */
    private fun prepare() {
        if (setup?.isActive == true || engine != null) return
        setup = scope.launch {
            try {
                if (!store.isComplete) download()
                show(status("loading"))
                val loaded = withContext(Dispatchers.Default) { loadEngine() }
                engine = loaded
                session = ChatSession(loaded)
                show(status("ready"))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "setup failed", e)
                show(status("error", detail = e.message.orEmpty()))
            }
        }
    }

    private suspend fun download() {
        if (!store.isDownloading) store.startDownload()
        while (true) {
            when (val progress = store.progress()) {
                is ModelStore.Progress.Running -> show(
                    status(
                        "downloading", progress.fraction,
                        if (progress.waiting) "Wartet auf das Netzwerk …"
                        else "Du kannst die App dabei schließen.",
                    ),
                )
                is ModelStore.Progress.Failed -> error(progress.message)
                ModelStore.Progress.Finished -> break
            }
            delay(1000)
        }
        show(status("verifying"))
        withContext(Dispatchers.IO) { store.install() }
    }

    // Prefers the GPU. If the driver ever crashed the app, stays on the CPU.
    private fun loadEngine(): Engine {
        if (!prefs.getBoolean("gpuBroken", false)) {
            val proven = prefs.getBoolean("gpuProven", false)
            if (!proven) prefs.edit().putBoolean("gpuBroken", true).commit()
            try {
                val gpu = start(Backend.GPU())
                prefs.edit().putBoolean("gpuBroken", false).commit()
                onGpu = true
                return gpu
            } catch (e: Exception) {
                Log.w(TAG, "GPU not usable, falling back to CPU", e)
                prefs.edit().putBoolean("gpuBroken", true).commit()
            }
        }
        onGpu = false
        return start(Backend.CPU())
    }

    private fun start(backend: Backend): Engine {
        val engine = Engine(
            EngineConfig(
                modelPath = store.file.path,
                backend = backend,
                maxNumTokens = 4096,
                cacheDir = context.cacheDir.path,
            ),
        )
        try {
            engine.initialize()
        } catch (e: Exception) {
            runCatching { engine.close() }
            throw e
        }
        return engine
    }

    private fun generate(json: JSONObject) {
        val id = json.getInt("id")
        val system = json.getString("system")
        val text = json.getString("text")
        val history = json.getJSONArray("history").let { array ->
            List(array.length()) {
                val turn = array.getJSONObject(it)
                Turn(turn.getString("role"), turn.getString("content"))
            }
        }
        activeId = id
        scope.launch {
            generation.withLock {
                if (id != activeId || id == stoppedId) return@withLock
                val chat = session ?: return@withLock reply(id, "error", "message", "Das Modell ist noch nicht bereit.")
                // The first reply on a new GPU may crash inside the driver.
                val trial = onGpu && !prefs.getBoolean("gpuProven", false)
                if (trial) prefs.edit().putBoolean("gpuBroken", true).commit()
                try {
                    chat.reply(system, history, text).flowOn(Dispatchers.Default).collect { piece ->
                        // A stop can arrive before generation has really started.
                        if (id == stoppedId) chat.cancel() else reply(id, "token", "text", piece)
                    }
                    if (trial) prefs.edit().putBoolean("gpuProven", true).putBoolean("gpuBroken", false).commit()
                    reply(id, "done")
                } catch (e: CancellationException) {
                    if (trial) prefs.edit().putBoolean("gpuBroken", false).commit()
                    reply(id, "done")
                } catch (e: Exception) {
                    Log.e(TAG, "generation failed", e)
                    reply(id, "error", "message", e.message.orEmpty())
                    if (trial) reloadOnCpu()
                }
            }
        }
    }

    private fun reloadOnCpu() {
        release()
        prepare() // gpuBroken is still set
    }

    private fun release() {
        runCatching { session?.close() }
        runCatching { engine?.close() }
        session = null
        engine = null
    }

    fun pause() = voice.hush(tell = true)

    fun resume() = voice.rescan()

    fun close() {
        voice.close()
        stoppedId = activeId
        session?.cancel()
        scope.cancel()
        // Never free the model while native code is still generating.
        CoroutineScope(Dispatchers.Main).launch { generation.withLock { release() } }
    }

    private fun status(state: String, progress: Double = 0.0, detail: String = "") = JSONObject()
        .put("type", "status")
        .put("state", state)
        .put("progress", progress)
        .put("detail", detail.ifEmpty { if (state == "missing") "Am besten im WLAN laden." else "" })
        .toString()

    private fun show(status: String) {
        state = status
        send(status)
    }

    private fun reply(id: Int, type: String, key: String? = null, value: String? = null) {
        val json = JSONObject().put("type", type).put("id", id)
        if (key != null) json.put(key, value)
        send(json.toString())
    }

    private companion object {
        const val TAG = "Chatbot"
    }
}
