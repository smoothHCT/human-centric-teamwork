package com.hctresearch.chatbot

import java.util.concurrent.Executor
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject

/** Where the pairing is kept. */
interface Vault {
    fun get(): String?
    fun put(value: String?)
}

/**
 * Answers the page's "pc." messages (see chatbot/logbook/pc.js). The page does
 * the merging; here is only the way to the PC and the key to it. Everything on
 * the network runs one after another, away from the main thread. Nothing runs
 * unless the page asks, so there is nothing that would keep the phone awake.
 */
class PcSync(
    private val vault: Vault,
    private val net: () -> HomeNet?, // null: not in a Wi-Fi
    private val phoneName: String,
    private val send: (String) -> Unit,
    private val worker: Executor = shared,
    private val link: (HomeNet) -> PcLink = { PcLink(it) },
) {
    private companion object {
        // One for the app's life: the screen may be built anew, the order stays.
        val shared: Executor by lazy { Executors.newSingleThreadExecutor() }
    }

    fun handle(message: JSONObject) {
        when (message.optString("type")) {
            "pc.state" -> send(state().put("type", "pc.state").toString())
            "pc.pair" -> worker.execute { pair(message) }
            "pc.exchange" -> worker.execute { exchange(message) }
            "pc.forget" -> forget()
        }
    }

    private fun stored(): JSONObject? = vault.get()?.let { runCatching { JSONObject(it) }.getOrNull() }

    private fun peer(): Peer? {
        val kept = stored() ?: return null
        val key = PcLink.unhex(kept.optString("key"))
        return if (key.size == 32) Peer(key, kept.optString("host"), kept.optInt("port")) else null
    }

    private fun state(): JSONObject {
        val paired = peer() != null
        return JSONObject().put("paired", paired).put("name", if (paired) stored()?.optString("name") else "")
    }

    private fun keep(peer: Peer, name: String) = vault.put(
        JSONObject().put("key", PcLink.hex(peer.key)).put("host", peer.host).put("port", peer.port).put("name", name).toString(),
    )

    private fun reachable(): PcLink = link(net() ?: throw PcError("nowifi", "Das Handy ist nicht im WLAN."))

    // Every outcome becomes a message; a fault must not end the app.
    private fun answer(reply: JSONObject, work: () -> Unit) {
        try {
            work()
            reply.put("ok", true)
        } catch (error: PcError) {
            reply.put("ok", false).put("code", error.code).put("error", error.message)
        } catch (error: Exception) {
            reply.put("ok", false).put("code", "broken").put("error", "Das Abgleichen ging nicht.")
        }
        send(reply.toString())
    }

    private fun pair(message: JSONObject) {
        val reply = JSONObject().put("type", "pc.paired")
        answer(reply) {
            val (peer, name) = reachable().pair(message.optString("code"), message.optString("address"), phoneName)
            keep(peer, name)
            reply.put("paired", true).put("name", name)
        }
    }

    private fun exchange(message: JSONObject) {
        val reply = JSONObject().put("type", "pc.synced").put("id", message.optInt("id"))
        answer(reply) {
            val peer = peer() ?: throw PcError("unpaired", "Nicht verbunden.")
            val records = message.optJSONArray("records") ?: JSONArray()
            val (session, now) = reachable().open(peer)
            session.use {
                // Mostly nothing has changed: then one word each way is all.
                // (Unless the page asks for screenshot text, to summarise it.)
                val want = message.optJSONArray("want")?.takeIf { list -> list.length() > 0 }
                val same = want == null &&
                    it.ask(JSONObject().put("t", "sum").put("sum", message.optString("sum"))).optBoolean("same")
                if (same) {
                    reply.put("same", true)
                } else {
                    val question = JSONObject().put("t", "sync").put("records", records)
                    want?.let { keys -> question.put("want", keys) }
                    val answer = it.ask(question)
                    reply.put("records", answer.getJSONArray("records"))
                }
            }
            // The PC may have another address by now; but not if "Trennen" came between.
            if ((now.host != peer.host || now.port != peer.port) && peer()?.key?.contentEquals(peer.key) == true) {
                keep(now, stored()?.optString("name").orEmpty())
            }
        }
    }

    // Gone here at once; the PC is told if it can be.
    private fun forget() {
        val peer = peer()
        vault.put(null)
        send(state().put("type", "pc.state").toString())
        if (peer == null) return
        worker.execute {
            runCatching { reachable().open(peer).first.use { it.ask(JSONObject().put("t", "bye")) } }
        }
    }
}
