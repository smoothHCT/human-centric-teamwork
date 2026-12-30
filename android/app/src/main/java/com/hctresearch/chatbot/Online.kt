package com.hctresearch.chatbot

import java.io.IOException
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.NoRouteToHostException
import java.net.SocketTimeoutException
import java.net.URL
import java.net.URLEncoder
import java.net.UnknownHostException
import javax.net.ssl.SSLException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

// The online services, each used with the person's own key. Blocking; free
// of Android classes so they can be tested on a desktop JVM.

/** A failure already put into words for the person. */
class OnlineError(message: String, val code: Int = 0) : IOException(message) {
    /** The key is no good or used up: asking again would not help. */
    val spent get() = code == 401 || code == 402 || code == 432 || code == 433
}

// A pasted key may carry invisible characters. They would make the request fail
// with an error that repeats the whole key.
fun cleanKey(raw: String) = raw.filter { it in '!'..'~' }

/** What to tell the person. Never the text of the exception: it can hold a key. */
fun explain(service: String, e: Throwable): String = when (e) {
    is OnlineError -> e.message.orEmpty()
    is UnknownHostException, is ConnectException, is NoRouteToHostException -> "$service ist nicht erreichbar. Bist du online?"
    is SocketTimeoutException -> "$service antwortet nicht. Versuch es noch einmal."
    is SSLException -> "Keine sichere Verbindung zu $service. Zeigt das WLAN eine Anmeldeseite?"
    is JSONException -> "$service hat etwas Unlesbares geschickt. Zeigt das WLAN eine Anmeldeseite?"
    is IOException -> "$service: Die Verbindung wurde unterbrochen."
    else -> "$service: Das hat nicht geklappt. Prüfe den Schlüssel unter Optionen."
}

private fun connect(address: String, headers: Map<String, String>, body: JSONObject?): HttpURLConnection {
    val connection = URL(address).openConnection() as HttpURLConnection
    connection.connectTimeout = 10_000
    connection.readTimeout = 30_000
    headers.forEach(connection::setRequestProperty)
    if (body != null) {
        connection.requestMethod = "POST"
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json")
        connection.outputStream.use { it.write(body.toString().toByteArray()) }
    }
    return connection
}

private fun HttpURLConnection.check(service: String, vararg alsoFine: Int) {
    val code = responseCode
    if (code == 200 || code in alsoFine) return
    val text = errorStream?.use { it.readBytes().decodeToString() }.orEmpty()
    // {"detail": {"message": "…"}}, {"detail": {"error": "…"}} or {"detail": "…"}
    val reason = runCatching {
        val detail = JSONObject(text).get("detail")
        if (detail is JSONObject) detail.optString("message", detail.optString("error")) else detail.toString()
    }.getOrDefault("")
    val said = when {
        "quota" in text -> "Dein Kontingent ist aufgebraucht."
        "permission" in text -> "Dem Schlüssel fehlt eine Berechtigung: $reason"
        code == 401 -> "Der Schlüssel ist ungültig. Trag ihn unter Optionen neu ein."
        code == 402 || code == 432 || code == 433 -> "Dein Kontingent ist aufgebraucht."
        code == 429 -> "Zu viele Anfragen. Warte einen Moment."
        code in 500..599 -> "Der Dienst ist gerade überlastet."
        else -> reason.ifEmpty { "Fehler" }
    }
    throw OnlineError("$service: $said (HTTP $code)", code)
}

/** Web search: https://docs.tavily.com */
class Tavily(private val key: String, private val base: String = "https://api.tavily.com") {
    private companion object {
        const val PAGE = 16_000 // characters of one page; the notebook keeps less
        const val REPORT = 40_000 // characters of a research report
    }

    /** With [full], each result also carries the page's own words, for a notebook's source. */
    fun search(query: String, full: Boolean = false): JSONArray {
        val body = JSONObject().put("query", query).put("max_results", 4).put("search_depth", "basic")
        if (full) body.put("include_raw_content", "text")
        val connection = connect("$base/search", mapOf("Authorization" to "Bearer $key"), body)
        try {
            connection.check("Suche")
            val answer = JSONObject(connection.inputStream.use { it.readBytes().decodeToString() })
            val found = answer.getJSONArray("results")
            return JSONArray(
                List(found.length()) {
                    val entry = found.getJSONObject(it)
                    val result = JSONObject()
                        .put("title", entry.optString("title"))
                        .put("url", entry.optString("url"))
                        .put("content", entry.optString("content").take(400))
                    // (A page without them says null.)
                    if (full && !entry.isNull("raw_content")) result.put("text", entry.optString("raw_content").take(PAGE))
                    result
                },
            )
        } finally {
            connection.disconnect()
        }
    }

    private fun ask(path: String, body: JSONObject?, vararg alsoFine: Int): JSONObject {
        val connection = connect("$base$path", mapOf("Authorization" to "Bearer $key"), body)
        try {
            connection.check("Recherche", *alsoFine)
            return JSONObject(connection.inputStream.use { it.readBytes().decodeToString() })
        } finally {
            connection.disconnect()
        }
    }

    /** Starts a research task and returns its number; the service works on it for a while. */
    fun startResearch(input: String, deep: Boolean): String = ask(
        "/research",
        JSONObject().put("input", input).put("model", if (deep) "pro" else "mini").put("stream", false),
        201,
    ).getString("request_id")

    /** {status}, and once it is "completed" the report and the pages it used. */
    fun research(job: String): JSONObject {
        require(job.matches(Regex("[A-Za-z0-9-]{8,80}"))) { "Unbekannte Recherche" }
        val answer = ask("/research/$job", null, 202)
        val result = JSONObject().put("status", answer.optString("status"))
        if (answer.optString("status") != "completed") return result
        val found = answer.optJSONArray("sources") ?: JSONArray()
        return result.put("report", answer.optString("content").take(REPORT)).put(
            "sources",
            JSONArray(
                List(found.length()) {
                    val entry = found.getJSONObject(it)
                    JSONObject().put("title", entry.optString("title")).put("url", entry.optString("url"))
                },
            ),
        )
    }

    /** The words of up to six pages: [{url, text}]. A page that cannot be read is left out. */
    fun pages(urls: List<String>): JSONArray {
        val answer = ask("/extract", JSONObject().put("urls", JSONArray(urls.take(6))).put("format", "text"))
        val found = answer.getJSONArray("results")
        return JSONArray(
            List(found.length()) {
                val entry = found.getJSONObject(it)
                JSONObject().put("url", entry.optString("url")).put("text", entry.optString("raw_content").take(PAGE))
            },
        )
    }
}

/**
 * Looking something up in the German Wikipedia: free and without a key
 * (https://www.mediawiki.org/wiki/API:Search). One request after the other and
 * with a name of its own, as Wikimedia asks. The text is CC BY-SA 4.0; the page
 * says where it is from.
 */
class Wikipedia(private val base: String = "https://de.wikipedia.org/w/api.php") {
    companion object {
        const val AGENT = "GemmaChat/20 (Android app; looks up what its user asks)"
        private const val INTRO = 600 // characters of an article's opening, for the chat
        private const val PAGE = 16_000 // characters of one article; the notebook keeps less

        // The lists at the end of an article are no text to learn from.
        private val TAIL = Regex("\n==+ *(Literatur|Weblinks|Einzelnachweise|Siehe auch|Anmerkungen) *==+")

        private val FILLER = (
            "wer was wie wo wann warum wieso weshalb welche welcher welches ist sind war waren wird werden wurde " +
                "hat haben hatte heißt bedeutet der die das den dem des ein eine einen einem einer eines " +
                "eigentlich denn mal mir uns du ich er sie es ihn ihm dort davon dazu darüber kennst weißt kannst " +
                "könntest erzähl erzähle erklär erkläre sag sage bitte such suche schlag nach im internet in " +
                "wikipedia über etwas genau so gibt"
            ).split(" ").toSet()

        /** Wikipedia wants the words looked for, not the question around them. */
        fun terms(query: String): String = query.split(Regex("\\s+"))
            .map { it.trim('?', '!', '.', ',', ';', ':', '"', '„', '“', '”', '(', ')') }
            .filter { it.isNotEmpty() && it.lowercase() !in FILLER }
            .joinToString(" ")
            .ifEmpty { query.trim() }
            .take(250)
    }

    /** Like [Tavily.search]: [{title, url, content}], with [full] also the article's [text]. */
    fun search(query: String, full: Boolean = false): JSONArray {
        val words = terms(query)
        val count = if (full) 2 else 3
        var pages = find(words, count)
        // A verb or an adjective too many finds nothing: then only the nouns and names.
        val names = words.split(" ").filter { it.first().isUpperCase() }.joinToString(" ")
        if (pages.isEmpty() && names.isNotEmpty() && names != words) pages = find(names, count)
        return JSONArray(
            pages.map { page ->
                val intro = page.optString("extract").trim()
                val result = JSONObject()
                    .put("title", page.optString("title"))
                    .put("url", page.optString("fullurl"))
                    .put("content", intro.take(INTRO))
                if (full) {
                    // (Without the whole article the opening is still a source.)
                    val text = runCatching { article(page.getInt("pageid")) }.getOrDefault("")
                    result.put("text", text.ifEmpty { intro })
                }
                result
            },
        )
    }

    private fun find(words: String, count: Int): List<JSONObject> = pages(
        "generator=search&gsrnamespace=0&gsrlimit=$count&gsrsearch=${URLEncoder.encode(words, "UTF-8")}" +
            "&prop=extracts%7Cinfo&inprop=url&exintro=1&explaintext=1&exlimit=max",
    ).filter { it.optString("extract").isNotBlank() }.sortedBy { it.optInt("index") }

    // Whole articles come only one at a time.
    private fun article(id: Int): String {
        val text = pages("pageids=$id&prop=extracts&explaintext=1").firstOrNull()?.optString("extract").orEmpty()
        return (TAIL.find(text)?.let { text.substring(0, it.range.first) } ?: text).trim().take(PAGE)
    }

    private fun pages(question: String): List<JSONObject> {
        val address = "$base?action=query&format=json&formatversion=2&$question"
        val connection = connect(address, mapOf("User-Agent" to AGENT), null)
        try {
            connection.check("Wikipedia")
            val answer = JSONObject(connection.inputStream.use { it.readBytes().decodeToString() })
            answer.optJSONObject("error")?.let { throw OnlineError("Wikipedia: ${it.optString("info")}") }
            // (Nothing found: there is no "query" at all.)
            val pages = answer.optJSONObject("query")?.optJSONArray("pages") ?: return emptyList()
            return List(pages.length()) { pages.getJSONObject(it) }
        } finally {
            connection.disconnect()
        }
    }
}

/** Speech: https://elevenlabs.io/docs */
class ElevenLabs(private val key: String, private val base: String = "https://api.elevenlabs.io") {
    class Speaker(val id: String, val name: String)

    // The newest expressive model first. If the account or the service refuses
    // it, the long-established one is used.
    private var newest = true

    /** The sound being received, so that stopping need not wait for it. */
    @Volatile
    var receiving: HttpURLConnection? = null
        private set

    /** The female voices of this account, those that speak German first. */
    fun voices(): List<Speaker> {
        val connection = connect("$base/v2/voices?page_size=100", mapOf("xi-api-key" to key), null)
        try {
            connection.check("ElevenLabs")
            val all = JSONObject(connection.inputStream.use { it.readBytes().decodeToString() }).getJSONArray("voices")
            return List(all.length()) { all.getJSONObject(it) }
                .filter { it.optJSONObject("labels")?.optString("gender") == "female" }
                .sortedByDescending { speaksGerman(it) }
                .map { Speaker(it.getString("voice_id"), it.getString("name").substringBefore(" - ")) }
        } finally {
            connection.disconnect()
        }
    }

    /** Speaks [text], in the language [language], handing over 24 kHz sound while it arrives. */
    fun speak(voice: String, text: String, stopped: () -> Boolean, language: String = "de", play: (FloatArray) -> Unit) {
        if (newest) {
            val body = JSONObject()
                .put("inputs", JSONArray().put(JSONObject().put("text", text).put("voice_id", voice)))
                .put("model_id", "eleven_v4_turbo")
                .put("language_code", language)
            val connection = connect("$base/v1/text-to-dialogue/stream?output_format=pcm_24000", mapOf("xi-api-key" to key), body)
            if (connection.responseCode !in listOf(400, 401, 403, 404, 422)) return receive(connection, stopped, play)
            newest = false
            connection.disconnect()
        }
        // (This model takes no language: it tells it from the text.)
        val body = JSONObject().put("text", text).put("model_id", "eleven_multilingual_v2")
        receive(connect("$base/v1/text-to-speech/$voice/stream?output_format=pcm_24000", mapOf("xi-api-key" to key), body), stopped, play)
    }

    // 16-bit little-endian samples; a read may end in the middle of one. The
    // connection is left open afterwards: a new one for every sentence would
    // cause a pause between sentences.
    private fun receive(connection: HttpURLConnection, stopped: () -> Boolean, play: (FloatArray) -> Unit) {
        receiving = connection
        connection.readTimeout = 15_000
        connection.check("ElevenLabs")
        connection.inputStream.use { input ->
            val buffer = ByteArray(9600) // 0.2 s
            var held = 0
            while (!stopped()) {
                val count = input.read(buffer, held, buffer.size - held)
                if (count >= 0) held += count
                if (held == buffer.size || count < 0) {
                    val samples = held / 2
                    if (samples > 0) {
                        play(FloatArray(samples) {
                            val low = buffer[2 * it].toInt() and 255
                            val high = buffer[2 * it + 1].toInt()
                            ((high shl 8) or low) / 32768f
                        })
                    }
                    if (held % 2 == 1) buffer[0] = buffer[held - 1]
                    held %= 2
                }
                if (count < 0) break
            }
            if (stopped()) connection.disconnect() // do not load the rest
        }
    }

    private fun speaksGerman(voice: JSONObject): Boolean {
        if (voice.optJSONObject("labels")?.optString("language") == "de") return true
        val verified = voice.optJSONArray("verified_languages") ?: return false
        return (0 until verified.length()).any { verified.getJSONObject(it).optString("language") == "de" }
    }
}

/**
 * A model online that answers instead of the one on the phone, spoken to the way
 * of OpenAI. [options] complete the request; they are tried in this order until
 * one is not refused as a bad request.
 */
class CloudModel private constructor(
    private val name: String,
    private val base: String,
    private val key: String,
    private val model: String,
    private val maxTokens: Int,
    private val options: List<JSONObject.() -> Unit>,
) {
    @Volatile
    private var cancelled = false

    @Volatile
    private var connection: HttpURLConnection? = null

    /** The reply, piece by piece. [image] is a JPEG in base64 sent along with [text]. */
    fun reply(systemPrompt: String, history: List<Turn>, text: String, image: String? = null): Flow<String> = flow {
        val messages = JSONArray().put(message("system", systemPrompt))
        history.forEach { messages.put(message(if (it.role == "user") "user" else "assistant", it.content)) }
        messages.put(
            message(
                "user",
                if (image == null) {
                    text
                } else {
                    JSONArray()
                        .put(JSONObject().put("type", "text").put("text", text))
                        .put(
                            JSONObject().put("type", "image_url")
                                .put("image_url", JSONObject().put("url", "data:image/jpeg;base64,$image")),
                        )
                },
            ),
        )
        try {
            var open: HttpURLConnection? = null
            for (option in options) {
                open?.disconnect()
                val body = JSONObject()
                    .put("model", model)
                    .put("messages", messages)
                    .put("stream", true)
                    .put("max_tokens", maxTokens)
                    .apply(option)
                open = connect("$base/chat/completions", mapOf("Authorization" to "Bearer $key"), body)
                connection = open
                if (cancelled) return@flow
                if (open.responseCode != 400) break
            }
            val answering = checkNotNull(open)
            refuse(answering)
            var finished = false
            var said = false
            var cut = false
            answering.inputStream.bufferedReader().use { lines ->
                while (!finished && !cancelled) {
                    val line = lines.readLine() ?: break
                    if (!line.startsWith("data:")) continue // empty, or keeping the line open
                    val data = line.removePrefix("data:").trim()
                    if (data == "[DONE]") {
                        finished = true
                        continue
                    }
                    val chunk = JSONObject(data)
                    // Something went wrong after the reply had already begun.
                    chunk.optJSONObject("error")?.let { throw OnlineError("$name: ${it.optString("message", "Fehler")}") }
                    val choice = chunk.optJSONArray("choices")?.optJSONObject(0)
                    if (choice?.optString("finish_reason") == "length") cut = true
                    val delta = choice?.optJSONObject("delta")
                    if (delta != null && !delta.isNull("content")) {
                        val piece = delta.getString("content")
                        if (piece.isNotEmpty()) {
                            said = said || piece.isNotBlank()
                            emit(piece)
                        }
                    }
                }
            }
            if (cancelled) return@flow
            if (!finished) throw OnlineError("$name: Die Verbindung wurde unterbrochen.")
            if (!said) throw OnlineError("$name: Es kam keine Antwort. Versuch es noch einmal oder wähle ein anderes Modell.")
            if (cut) emit(" …") // the length limit was reached
        } catch (e: IOException) {
            if (!cancelled) throw OnlineError(explain(name, e)) // closing to stop also ends up here
        } catch (e: JSONException) {
            if (!cancelled) throw OnlineError(explain(name, e))
        } catch (e: IllegalArgumentException) {
            if (!cancelled) throw OnlineError(explain(name, e))
        } finally {
            connection?.disconnect()
            connection = null
        }
    }.flowOn(Dispatchers.IO)

    /** Stops the reply. Not for the main thread. */
    fun cancel() {
        cancelled = true
        connection?.disconnect()
    }

    private fun message(role: String, content: Any) = JSONObject().put("role", role).put("content", content)

    private fun refuse(connection: HttpURLConnection) {
        val code = connection.responseCode
        if (code == 200) return
        val said = runCatching {
            val text = connection.errorStream?.use { it.readBytes().decodeToString() }.orEmpty()
            JSONObject(text).getJSONObject("error").getString("message")
        }.getOrDefault("")
        val reason = when {
            code == 401 -> "Der Schlüssel ist ungültig."
            code == 402 -> "Dein Guthaben ist aufgebraucht."
            code == 429 && model.endsWith(":free") -> "Das Limit für kostenlose Modelle ist erreicht. Versuch es später oder wähle ein anderes."
            code == 429 -> "Zu viele Anfragen. Warte einen Moment."
            "data policy" in said -> "Deine Datenschutz-Einstellung lässt für dieses Modell keinen Anbieter zu (openrouter.ai/settings/privacy)."
            code in 500..599 -> "Der Dienst ist gerade überlastet."
            else -> said.ifEmpty { "Fehler" }
        }
        throw OnlineError("$name: $reason (HTTP $code)")
    }

    companion object {
        /** https://api-docs.deepseek.com */
        fun deepSeek(key: String, base: String = "https://api.deepseek.com") = CloudModel(
            "DeepSeek", base, key, "deepseek-flash", 1500,
            // Thinking first would delay every reply.
            listOf<JSONObject.() -> Unit>({ put("thinking", JSONObject().put("type", "disabled")) }),
        )

        /** https://openrouter.ai/docs */
        fun openRouter(key: String, model: String, base: String = "https://openrouter.ai/api/v1") = CloudModel(
            // Room for some thinking by the models that cannot do without it.
            "OpenRouter", base, key, model, 4000,
            listOf("none", "low").map<String, JSONObject.() -> Unit> { effort ->
                {
                    put("reasoning", JSONObject().put("effort", effort))
                    // Only providers that keep nothing for themselves; free models have no such one.
                    if (!model.endsWith(":free")) put("provider", JSONObject().put("data_collection", "deny"))
                }
            },
        )
    }
}
