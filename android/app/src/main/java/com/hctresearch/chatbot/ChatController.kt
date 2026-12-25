package com.hctresearch.chatbot

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Base64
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
class ChatController(
    private val context: Context,
    private val cloudModel: (provider: String, key: String, model: String) -> CloudModel = { provider, key, model ->
        if (provider == OPENROUTER) CloudModel.openRouter(key, model) else CloudModel.deepSeek(key)
    },
    private val send: (String) -> Unit,
) {
    private val scope = MainScope()
    private val store = ModelStore(context)
    private val voice = Voice(context, send)
    private val prefs = context.getSharedPreferences("engine", Context.MODE_PRIVATE)
    private val generation = Mutex()
    private val keys = context.getSharedPreferences("keys", Context.MODE_PRIVATE)

    private var engine: Engine? = null
    private var session: ChatSession? = null
    private var onGpu = false
    private var setup: Job? = null
    private var state = status("missing")
    private var activeId = 0
    private var stoppedId = 0
    private var remote: CloudModel? = null // the online reply being received

    private fun keyFor(provider: String) = keys.getString(provider, "").orEmpty()

    // The service that answers instead of the phone: only one that was chosen and has a key.
    private val cloud get() = keys.getString(PROVIDER, "").orEmpty().takeIf { it in CLOUD && keyFor(it).isNotEmpty() }
    private val online get() = cloud != null
    private val openRouterModel get() = keys.getString(MODEL_CHOICE, "").orEmpty().ifEmpty { DEFAULT_MODEL }

    init {
        runCatching {
            if (!online && (store.isComplete || store.isDownloading)) prepare()
        }.onFailure { show(status("error", detail = it.message.orEmpty())) }
    }

    fun handle(message: String) {
        val json = JSONObject(message)
        when (json.getString("type")) {
            "status" -> {
                send(current())
                voice.report()
                reportKeys()
            }
            "voice" -> voice.load()
            "nextVoice" -> voice.next()
            "say" -> voice.say(json.getString("text"))
            "hush" -> voice.hush()
            "keys" -> {
                // A missing entry stays as it is; an empty one is removed.
                if (json.has("tavily")) keys.edit().putString(TAVILY, json.getString("tavily").trim()).apply()
                if (json.has("elevenlabs")) voice.connect(json.getString("elevenlabs"))
                val answering = listOf(DEEPSEEK, OPENROUTER, PROVIDER, MODEL_CHOICE).filter(json::has)
                if (answering.isNotEmpty()) {
                    val edit = keys.edit()
                    answering.forEach { edit.putString(it, json.getString(it).trim()) }
                    edit.apply()
                    switched()
                }
                reportKeys()
            }
            "search" -> search(json.getInt("id"), json.getString("query"))
            "open" -> open(json.getString("url"))
            "setup" -> prepare()
            "generate" -> generate(json)
            "stop" -> if (json.getInt("id") == activeId) {
                stoppedId = activeId
                session?.cancel()
                stopRemote()
            }
        }
    }

    // The page only learns whether there is a key, never the key itself.
    private fun reportKeys() = send(
        JSONObject()
            .put("type", "keys")
            .put("tavily", !keys.getString(TAVILY, "").isNullOrEmpty())
            .put("elevenlabs", voice.hasKey)
            .put(DEEPSEEK, keyFor(DEEPSEEK).isNotEmpty())
            .put(OPENROUTER, keyFor(OPENROUTER).isNotEmpty())
            .put(PROVIDER, cloud ?: "gemma")
            .put(MODEL_CHOICE, openRouterModel)
            .toString(),
    )

    // Who answers has changed. The model on the phone is only kept in memory
    // while it is in use.
    private fun switched() {
        stopRemote()
        if (online) {
            session?.cancel()
            scope.launch { generation.withLock { if (online) release() } }
        } else if (engine == null && setup?.isActive != true) {
            state = status("missing")
            runCatching {
                if (store.isComplete || store.isDownloading) prepare()
            }.onFailure { state = status("error", detail = it.message.orEmpty()) }
        }
        send(current())
    }

    private fun current() = cloud?.let { status("ready", engine = it) } ?: state

    private fun stopRemote() {
        val reply = remote ?: return
        scope.launch(Dispatchers.IO) { reply.cancel() }
    }

    private fun search(id: Int, query: String) {
        scope.launch {
            val answer = JSONObject().put("type", "results").put("id", id)
            try {
                val key = keys.getString(TAVILY, "").orEmpty()
                answer.put("results", withContext(Dispatchers.IO) { Tavily(key).search(query) })
            } catch (e: Exception) {
                Log.w(TAG, "search failed", e)
                answer.put("error", e.message ?: "Keine Verbindung.")
            }
            send(answer.toString())
        }
    }

    // Sources found on the web open in the browser.
    private fun open(url: String) {
        val address = Uri.parse(url)
        if (address.scheme != "https" && address.scheme != "http") return
        runCatching {
            context.startActivity(Intent(Intent.ACTION_VIEW, address).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    /** Downloads the model if needed, then loads it. */
    private fun prepare() {
        if (setup?.isActive == true || engine != null) return
        setup = scope.launch {
            try {
                if (!store.isComplete) download()
                if (online) return@launch // loaded once it is wanted again
                show(status("loading"))
                val loaded = withContext(Dispatchers.Default) { loadEngine() }
                if (online) {
                    loaded.close()
                    state = status("missing")
                    return@launch
                }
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
            // Looking at photos runs on the GPU too, unless that ever crashed.
            val eyes = if (prefs.getBoolean("visionBroken", false)) Backend.CPU() else Backend.GPU()
            val proven = prefs.getBoolean("gpuProven", false)
            if (!proven) prefs.edit().putBoolean("gpuBroken", true).commit()
            try {
                val gpu = try {
                    start(Backend.GPU(), eyes)
                } catch (e: Exception) {
                    Log.w(TAG, "GPU not usable for photos", e)
                    start(Backend.GPU(), Backend.CPU())
                }
                prefs.edit().putBoolean("gpuBroken", false).commit()
                onGpu = true
                return gpu
            } catch (e: Exception) {
                Log.w(TAG, "GPU not usable, falling back to CPU", e)
                prefs.edit().putBoolean("gpuBroken", true).commit()
            }
        }
        onGpu = false
        return start(Backend.CPU(), Backend.CPU())
    }

    private fun start(backend: Backend, vision: Backend): Engine {
        val engine = Engine(
            EngineConfig(
                modelPath = store.file.path,
                backend = backend,
                visionBackend = vision,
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
        val image = json.optString("image").takeIf { it.isNotEmpty() }?.let { Base64.decode(it, Base64.DEFAULT) }
        activeId = id
        if (online) return answerOnline(id, system, history, text, json.optString("image").takeIf { it.isNotEmpty() })
        scope.launch {
            generation.withLock {
                if (id != activeId || id == stoppedId) return@withLock
                val chat = session ?: return@withLock reply(id, "error", "message", "Das Modell ist noch nicht bereit.")
                // The first reply on a new GPU may crash inside the driver.
                val trial = onGpu && !prefs.getBoolean("gpuProven", false)
                if (trial) prefs.edit().putBoolean("gpuBroken", true).commit()
                // Likewise the first photo.
                val firstPhoto = image != null && onGpu && !prefs.getBoolean("visionProven", false) &&
                    !prefs.getBoolean("visionBroken", false)
                if (firstPhoto) prefs.edit().putBoolean("visionBroken", true).commit()
                try {
                    chat.reply(system, history, text, image).flowOn(Dispatchers.Default).collect { piece ->
                        // A stop can arrive before generation has really started.
                        if (id == stoppedId) chat.cancel() else reply(id, "token", "text", piece)
                    }
                    if (trial) prefs.edit().putBoolean("gpuProven", true).putBoolean("gpuBroken", false).commit()
                    if (firstPhoto) prefs.edit().putBoolean("visionProven", true).putBoolean("visionBroken", false).commit()
                    reply(id, "done")
                } catch (e: CancellationException) {
                    if (trial) prefs.edit().putBoolean("gpuBroken", false).commit()
                    if (firstPhoto) prefs.edit().putBoolean("visionBroken", false).commit()
                    reply(id, "done")
                } catch (e: Exception) {
                    Log.e(TAG, "generation failed", e)
                    reply(id, "error", "message", e.message.orEmpty())
                    if (firstPhoto) {
                        release()
                        prepare() // visionBroken is still set
                    } else if (trial) {
                        reloadOnCpu()
                    }
                }
            }
        }
    }

    private fun answerOnline(id: Int, system: String, history: List<Turn>, text: String, image: String?) {
        stopRemote()
        val provider = cloud ?: return reply(id, "done")
        val service = cloudModel(provider, keyFor(provider), openRouterModel)
        remote = service
        scope.launch {
            try {
                if (id != stoppedId) {
                    service.reply(system, history, text, image).collect { piece ->
                        if (id != stoppedId) reply(id, "token", "text", piece)
                    }
                }
                reply(id, "done")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "Online model failed", e)
                reply(id, "error", "message", e.message ?: "Keine Verbindung.")
            } finally {
                if (remote === service) remote = null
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

    fun close() {
        voice.close()
        stoppedId = activeId
        session?.cancel()
        remote?.let { CoroutineScope(Dispatchers.IO).launch { it.cancel() } }
        scope.cancel()
        // Never free the model while native code is still generating.
        CoroutineScope(Dispatchers.Main).launch { generation.withLock { release() } }
    }

    private fun status(state: String, progress: Double = 0.0, detail: String = "", engine: String = "gemma") = JSONObject()
        .put("type", "status")
        .put("state", state)
        .put("engine", engine)
        .put("progress", progress)
        .put("detail", detail.ifEmpty { if (state == "missing") "Am besten im WLAN laden." else "" })
        .toString()

    // The state of the model on the phone; only shown while it is in use.
    private fun show(status: String) {
        state = status
        if (!online) send(status)
    }

    private fun reply(id: Int, type: String, key: String? = null, value: String? = null) {
        val json = JSONObject().put("type", type).put("id", id)
        if (key != null) json.put(key, value)
        send(json.toString())
    }

    private companion object {
        const val TAG = "Chatbot"
        const val TAVILY = "tavily"
        const val DEEPSEEK = "deepseek"
        const val OPENROUTER = "openrouter"
        val CLOUD = listOf(DEEPSEEK, OPENROUTER)
        const val MODEL_CHOICE = "openrouterModel"
        const val DEFAULT_MODEL = "google/gemma-4-31b-it:free"
        const val PROVIDER = "provider"
    }
}
