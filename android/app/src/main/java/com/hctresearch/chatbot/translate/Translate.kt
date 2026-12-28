package com.hctresearch.chatbot.translate

import java.util.Locale
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject

/** What Google's libraries on the phone do for us (see MlKit.kt). */
interface Engine {
    /** Codes the translator knows. */
    val languages: Set<String>

    /** Codes whose language pack is on the phone. */
    suspend fun downloaded(): Set<String>

    /** Loads what is missing for this pair; does nothing if it is there. */
    suspend fun download(from: String, to: String)

    suspend fun translate(from: String, to: String, text: String): String

    suspend fun delete(language: String)

    /** The language of a text as BCP-47, "und" if unsure. */
    suspend fun identify(text: String): String

    fun close()
}

/** Something that went wrong, in words for the person. */
class Problem(message: String) : Exception(message)

/** Translating and the language packs: everything behind tr.translate, tr.langs and tr.delete. */
class Translations(
    private val engine: Engine,
    private val online: () -> Boolean,
    private val send: (JSONObject) -> Unit,
) {
    /** Answers tr.translate: tr.downloading if needed, then tr.translated. */
    suspend fun translate(id: Int, texts: List<String>, from: String, to: String) {
        val source = from.ifEmpty { detect(texts.joinToString("\n")) }
        val result = if (source == to) texts else run {
            prepare(id, source, to)
            texts.map { lines(source, to, it) }
        }
        send(message("tr.translated", id).put("from", source).put("texts", JSONArray(result)))
    }

    suspend fun detect(text: String): String {
        // Nothing but numbers and signs has no language, and needs none.
        if (text.none(Char::isLetter)) throw Problem(UNKNOWN_LANGUAGE)
        val tag = guard(UNKNOWN_LANGUAGE) { engine.identify(text.take(5000)) }
        return code(tag)?.takeIf { it in engine.languages } ?: throw Problem(UNKNOWN_LANGUAGE)
    }

    private suspend fun prepare(id: Int, from: String, to: String) {
        if (from !in engine.languages || to !in engine.languages) throw Problem("Diese Sprache kann ich nicht übersetzen.")
        val here = guard(FAILED) { engine.downloaded() }
        // English is part of the library itself.
        val missing = listOf(from, to).filter { it != ENGLISH && it !in here }
        if (missing.isNotEmpty()) {
            val names = missing.joinToString(" und ", transform = ::germanName)
            if (!online()) {
                throw Problem("Für $names lädt dein Handy einmal ein Sprachpaket. Dafür braucht es Internet.")
            }
            send(message("tr.downloading", id).put("langs", JSONArray(missing)))
        }
        try {
            withTimeoutOrNull(DOWNLOAD_LIMIT) { engine.download(from, to) }
                ?: throw Problem("Das Sprachpaket lädt zu lange. Prüfe deine Internetverbindung und versuche es noch einmal.")
        } catch (e: Problem) {
            throw e
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            val full = e.message.orEmpty().contains("space", ignoreCase = true)
            throw Problem(
                if (full) {
                    "Auf dem Handy ist nicht genug Platz für das Sprachpaket."
                } else {
                    "Das Sprachpaket ließ sich nicht laden. Prüfe Internet und freien Speicher und versuche es noch einmal."
                },
            )
        }
    }

    // Line by line, so that the text keeps its shape. What has no letters
    // (numbers, prices, dates) is left exactly as it is.
    private suspend fun lines(from: String, to: String, text: String): String =
        text.split("\n").map { line ->
            if (line.none(Char::isLetter)) {
                line
            } else {
                guard(FAILED) {
                    withTimeoutOrNull(TRANSLATE_LIMIT) { engine.translate(from, to, line) } ?: throw Problem(FAILED)
                }
            }
        }.joinToString("\n")

    suspend fun langs(id: Int) {
        val here = guard("Die Sprachpakete lassen sich gerade nicht lesen.") { engine.downloaded() } + ENGLISH
        send(
            message("tr.langs", id)
                .put("all", JSONArray(engine.languages.sorted()))
                .put("downloaded", JSONArray(here.sorted())),
        )
    }

    suspend fun delete(id: Int, language: String) {
        if (language != ENGLISH && language in engine.languages) {
            guard("Das Sprachpaket ließ sich nicht löschen.") { engine.delete(language) }
        }
        langs(id)
    }

    private suspend fun <T> guard(words: String, work: suspend () -> T): T = try {
        work()
    } catch (e: Problem) {
        throw e
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        throw Problem(words)
    }

    companion object {
        private const val ENGLISH = "en"
        const val DOWNLOAD_LIMIT = 180_000L
        private const val TRANSLATE_LIMIT = 60_000L
        private const val FAILED = "Das Übersetzen hat nicht geklappt. Versuche es noch einmal."
        const val UNKNOWN_LANGUAGE = "Ich erkenne die Sprache nicht. Wähle sie selbst aus."

        fun message(type: String, id: Int): JSONObject = JSONObject().put("type", type).put("id", id)

        fun germanName(code: String): String =
            Locale.forLanguageTag(code).getDisplayLanguage(Locale.GERMAN).ifEmpty { code }

        /** A language tag as the translator names it; null if unsure. */
        fun code(tag: String): String? {
            val parts = tag.split("-", "_")
            // Another script in Latin letters ("ru-Latn"): the translator cannot read that.
            if (parts.drop(1).any { it.equals("Latn", ignoreCase = true) }) return null
            return when (val language = parts.first().lowercase(Locale.ROOT)) {
                "", "und" -> null
                "iw" -> "he"
                "in" -> "id"
                "fil" -> "tl"
                "nb", "nn" -> "no"
                else -> language
            }
        }
    }
}
