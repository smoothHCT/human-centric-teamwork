package com.hctresearch.chatbot

import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

/**
 * Whether a model of OpenRouter can be shown a picture, as its public list of
 * models says (no key, nothing about the person goes along). Blocking.
 */
class Sight(private val base: String = "https://openrouter.ai/api/v1") {
    private val known = HashMap<String, Boolean>()

    fun openRouter(model: String): Boolean? {
        synchronized(known) { known[model] }?.let { return it }
        return runCatching {
            val connection = URL("$base/models").openConnection() as HttpURLConnection
            connection.connectTimeout = 8_000
            connection.readTimeout = 10_000
            try {
                if (connection.responseCode != 200) return null
                val list = JSONObject(connection.inputStream.use { it.readBytes().decodeToString() }).getJSONArray("data")
                val found = (0 until list.length()).map { list.getJSONObject(it) }.firstOrNull { it.optString("id") == model }
                val takes = found?.optJSONObject("architecture")?.optJSONArray("input_modalities") ?: return null
                (0 until takes.length()).any { takes.getString(it) == "image" }
            } finally {
                connection.disconnect()
            }
        }.getOrNull()?.also { synchronized(known) { known[model] = it } }
    }
}
