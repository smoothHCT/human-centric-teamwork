package com.hctresearch.chatbot

import com.google.ai.edge.litertlm.Content
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.Message
import com.google.ai.edge.litertlm.SamplerConfig
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow

data class Turn(val role: String, val content: String)

/**
 * One chat on top of a loaded [Engine]. The interface sends the whole history
 * with every message; the running conversation is reused while that history
 * matches, and rebuilt otherwise (new chat, stopped reply, trimmed history).
 *
 * Free of Android classes so it can be tested on a desktop JVM.
 */
class ChatSession(private val engine: Engine) : AutoCloseable {
    @Volatile
    private var conversation: Conversation? = null
    private var system = ""
    private var known: List<Turn>? = null

    /** [image] is a photo (JPEG) the person sends along with [text]. */
    fun reply(systemPrompt: String, history: List<Turn>, text: String, image: ByteArray? = null): Flow<String> = flow {
        val chat = conversation?.takeIf { systemPrompt == system && history == known }
            ?: restart(systemPrompt, history)
        known = null // unusable until this reply has finished
        val answer = StringBuilder()
        val question = if (image == null) {
            Contents.of(text)
        } else {
            Contents.of(Content.ImageBytes(image), Content.Text(text))
        }
        chat.sendMessageAsync(question).collect { message ->
            val piece = message.contents.contents
                .filterIsInstance<Content.Text>()
                .joinToString("") { it.text }
            if (piece.isNotEmpty()) {
                answer.append(piece)
                emit(piece)
            }
        }
        known = history + Turn("user", text) + Turn("assistant", answer.toString())
    }

    /** Stops the reply being generated, if any. */
    fun cancel() {
        known = null
        conversation?.cancelProcess()
    }

    private fun restart(systemPrompt: String, history: List<Turn>): Conversation {
        conversation?.close()
        conversation = null
        system = systemPrompt
        val config = ConversationConfig(
            systemInstruction = Contents.of(systemPrompt),
            initialMessages = history.map {
                if (it.role == "user") Message.user(it.content) else Message.model(it.content)
            },
            samplerConfig = SamplerConfig(topK = 64, topP = 0.95, temperature = 1.0, seed = kotlin.random.Random.nextInt()),
        )
        return engine.createConversation(config).also { conversation = it }
    }

    override fun close() {
        conversation?.close()
        conversation = null
    }
}
