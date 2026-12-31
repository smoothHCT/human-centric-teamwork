package com.hctresearch.chatbot

import java.net.DatagramSocket
import java.net.InetAddress
import java.net.Socket
import java.util.concurrent.Executor
import org.json.JSONObject

/**
 * The phone's Kotlin side on a computer, for the run from end to end
 * (tests/pc/sync.mjs): the page's "pc." messages come in as lines, the answers
 * go out as lines. Not a test by itself.
 *
 * Arguments: the port the PC listens on.
 */
object PcBridge {
    @JvmStatic
    fun main(args: Array<String>) {
        val net = object : HomeNet {
            override fun socket() = Socket()
            override fun datagram() = DatagramSocket()
            override fun broadcasts() = listOf(InetAddress.getByName("127.0.0.1")) // this computer is the network
        }
        var kept: String? = null
        val vault = object : Vault {
            override fun get() = kept
            override fun put(value: String?) {
                kept = value
            }
        }
        val out = System.out.bufferedWriter()
        val sync = PcSync(
            vault, { net }, "Testhandy",
            { out.write(it + "\n"); out.flush() },
            Executor { it.run() }, // one after another, in this thread
            { PcLink(it, args[0].toInt()) },
        )
        System.`in`.bufferedReader().forEachLine { sync.handle(JSONObject(it)) }
    }
}
