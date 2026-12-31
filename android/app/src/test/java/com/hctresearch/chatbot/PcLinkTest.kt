package com.hctresearch.chatbot

import java.io.DataInputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.ByteBuffer
import java.util.concurrent.Executor
import kotlin.concurrent.thread
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * The way to the PC, against a small stand-in for the program there. The real
 * program is run against this code in tests/pc/sync.mjs.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PcLinkTest {
    private val home = InetAddress.getByName("127.0.0.1")
    private val tcp = ServerSocket(0, 50, home)
    private val udp = DatagramSocket(tcp.localPort, home)

    // The stand-in's state.
    private val code = "ABCDEFGHJKMN"
    private val salt = PcCrypto.random(16)
    private val forGood = PcCrypto.random(32)
    private var offering = true
    private var paired = false
    private var answersSame = false
    private var replayOld = false
    private var oldFrame: ByteArray? = null
    private val asked = mutableListOf<JSONObject>()

    private val net = object : HomeNet {
        override fun socket() = Socket()
        override fun datagram() = DatagramSocket()
        override fun broadcasts() = listOf(home)
    }
    private val link = PcLink(net, tcp.localPort, wait = 200)

    init {
        thread(isDaemon = true) {
            while (!tcp.isClosed) {
                val socket = runCatching { tcp.accept() }.getOrNull() ?: break
                runCatching { socket.use(::serve) }
            }
        }
        thread(isDaemon = true) {
            while (!udp.isClosed) {
                runCatching { call() }
            }
        }
    }

    @After
    fun stop() {
        tcp.close()
        udp.close()
    }

    private fun port() = byteArrayOf((tcp.localPort shr 8).toByte(), tcp.localPort.toByte())

    private fun call() {
        val packet = DatagramPacket(ByteArray(128), 128)
        udp.receive(packet)
        val message = packet.data.copyOf(packet.length)
        val nonce = message.copyOfRange(4, 20)
        val kind = String(message, 0, 4)
        val reply = when {
            kind == "LBP?" && offering -> "LBP!".toByteArray() + nonce + salt + port()
            kind == "LBF?" && paired && message.copyOfRange(20, 52).contentEquals(PcCrypto.proof(forGood, "find", nonce)) ->
                "LBF!".toByteArray() + port() + PcCrypto.proof(forGood, "here", nonce, port())
            else -> return
        }
        udp.send(DatagramPacket(reply, reply.size, packet.socketAddress))
    }

    private fun serve(socket: Socket) {
        val input = DataInputStream(socket.getInputStream())
        val output = socket.getOutputStream()
        val head = ByteArray(4).also(input::readFully)
        if (String(head) == "LBS?") {
            if (offering) output.write("LBS!".toByteArray() + salt)
            return
        }
        val nonceC = ByteArray(16).also(input::readFully)
        val mac = ByteArray(32).also(input::readFully)
        val codeKey = if (offering) PcCrypto.derive(code, salt) else null
        val key = listOfNotNull(forGood, codeKey).firstOrNull { PcCrypto.proof(it, "hello", nonceC).contentEquals(mac) } ?: return
        val nonceS = PcCrypto.random(16)
        output.write(nonceS + PcCrypto.proof(key, "welcome", nonceC, nonceS))
        val toPc = PcCrypto.proof(key, "c2s", nonceC, nonceS)
        val toPhone = PcCrypto.proof(key, "s2c", nonceC, nonceS)
        var number = 0L
        while (true) {
            val frame = ByteArray(input.readInt()).also(input::readFully)
            val question = JSONObject(String(PcCrypto.open(toPc, frame.copyOf(12), number, frame.copyOfRange(12, frame.size))))
            val answer = JSONObject()
            when (question.getString("t")) {
                "pair" -> answer.put("key", PcLink.hex(forGood))
                "hello" -> {
                    paired = true
                    offering = false
                    answer.put("name", "Büro-PC")
                }
                "sum" -> answer.put("same", answersSame)
                "sync" -> answer.put("records", JSONArray().put(JSONObject().put("k", "c|1")))
                "bye" -> paired = false
            }
            asked += question
            val nonce = PcCrypto.random(12)
            val sealed = PcCrypto.seal(toPhone, nonce, number, answer.toString().toByteArray())
            var reply = ByteBuffer.allocate(16 + sealed.size).putInt(12 + sealed.size).put(nonce).put(sealed).array()
            if (replayOld) reply = oldFrame ?: reply // an answer recorded earlier
            oldFrame = reply
            output.write(reply)
            number++
        }
    }

    private fun pair(typed: String = "") = link.pair(code, typed, "Pixel").first

    // Computed with Python's hashlib; pc/phone_test.go checks the same.
    @Test
    fun sameKeyAsThePc() {
        val nonce = ByteArray(16) { (16 + it).toByte() }
        val key = PcCrypto.derive(code, ByteArray(16) { it.toByte() })
        assertEquals("aa5e8f8e835604c34470767a7b548d6a9fcd0c517b92f431ff793931e2132729", PcLink.hex(key))
        assertEquals("7df51dfbf92293f1991be8e824cadb9ed64e28bdb659ca71a38ed35ccbfb0c6f", PcLink.hex(PcCrypto.proof(key, "hello", nonce)))
    }

    @Test
    fun sealedFramesOpenOnlyAsTheyWereMade() {
        val key = PcCrypto.random(32)
        val nonce = PcCrypto.random(12)
        val sealed = PcCrypto.seal(key, nonce, 3, "Logbuch".toByteArray())
        assertArrayEquals("Logbuch".toByteArray(), PcCrypto.open(key, nonce, 3, sealed))
        assertThrows(Exception::class.java) { PcCrypto.open(key, nonce, 4, sealed) }
        assertThrows(Exception::class.java) { PcCrypto.open(PcCrypto.random(32), nonce, 3, sealed) }
        sealed[0] = (sealed[0].toInt() xor 1).toByte()
        assertThrows(Exception::class.java) { PcCrypto.open(key, nonce, 3, sealed) }
    }

    @Test
    fun theCodeAsTyped() {
        assertEquals("ABCD2345WXYZ", PcLink.clean(" abcd-2345 wxyz "))
        for (wrong in listOf("ABCD-2345-WXY", "ABCD-2345-WXY0", "ABCD-2345-WXYI", "")) {
            assertEquals("code", assertThrows(PcError::class.java) { PcLink.clean(wrong) }.code)
        }
    }

    @Test
    fun onlyAddressesOfTheHomeNetwork() {
        for (typed in listOf("8.8.8.8", "example.com", "1.2.3.4:80", "300.1.1.1", "192.168.1.2:99999", "::1")) {
            assertEquals(typed, "address", assertThrows(PcError::class.java) { link.pair(code, typed, "P") }.code)
        }
    }

    @Test
    fun pairsByBroadcastAndByAddress() {
        val (peer, name) = link.pair("abcd-efgh-jkmn", "", "Pixel")
        assertEquals("Büro-PC", name)
        assertArrayEquals(forGood, peer.key)
        assertEquals(tcp.localPort, peer.port)
        offering = true
        assertArrayEquals(forGood, pair("127.0.0.1:${tcp.localPort}").key)
    }

    @Test
    fun aWrongCodeOrNoPcIsSaid() {
        assertEquals("code", assertThrows(PcError::class.java) { link.pair("ABCDEFGHJKMM", "", "P") }.code)
        offering = false
        assertEquals("notfound", assertThrows(PcError::class.java) { pair() }.code)
        assertEquals("notfound", assertThrows(PcError::class.java) { pair("127.0.0.1:${tcp.localPort}") }.code)
    }

    @Test
    fun findsThePcAgainAtAnotherAddress() {
        pair()
        val moved = Peer(forGood, "127.0.0.1", 1) // nothing listens there
        val (session, now) = link.open(moved)
        session.close()
        assertEquals(tcp.localPort, now.port)
        val stranger = Peer(PcCrypto.random(32), "127.0.0.1", tcp.localPort)
        assertEquals("unknown", assertThrows(PcError::class.java) { link.open(stranger) }.code)
    }

    @Test
    fun aRecordedAnswerIsNotAccepted() {
        val peer = pair()
        link.open(peer).first.use { it.ask(JSONObject().put("t", "sum")) }
        replayOld = true
        link.open(peer).first.use {
            assertEquals("broken", assertThrows(PcError::class.java) { it.ask(JSONObject().put("t", "sum")) }.code)
        }
    }

    // ------------------------------------------------------------ the messages

    private var kept: String? = null
    private val said = mutableListOf<JSONObject>()
    private var wifi: HomeNet? = net
    private val sync = PcSync(
        object : Vault {
            override fun get() = kept
            override fun put(value: String?) {
                kept = value
            }
        },
        { wifi }, "Pixel", { said += JSONObject(it) }, Executor { it.run() }, { PcLink(it, tcp.localPort, wait = 200) },
    )

    private fun say(type: String, fill: JSONObject.() -> Unit = {}): JSONObject {
        sync.handle(JSONObject().put("type", type).apply(fill))
        return said.last()
    }

    private fun exchange() = say("pc.exchange") {
        put("id", 7)
        put("sum", "x")
        put("records", JSONArray().put(JSONObject().put("k", "c|9")))
    }

    @Test
    fun theBridgeFromPairingToForgetting() {
        assertFalse(say("pc.state").getBoolean("paired"))
        assertEquals("unpaired", exchange().getString("code"))
        val done = say("pc.pair") { put("code", code) }
        assertTrue(done.getBoolean("ok"))
        assertEquals("Büro-PC", say("pc.state").getString("name"))
        assertFalse(kept!!.contains(code))

        asked.clear()
        val changed = exchange()
        assertEquals(7, changed.getInt("id"))
        assertEquals("c|1", changed.getJSONArray("records").getJSONObject(0).getString("k"))
        assertEquals(listOf("sum", "sync"), asked.map { it.getString("t") })

        answersSame = true
        asked.clear()
        assertTrue(exchange().getBoolean("same"))
        assertEquals(listOf("sum"), asked.map { it.getString("t") }) // nothing else is sent

        // When screenshot text is wanted, the whole question goes, with what is wanted.
        asked.clear()
        assertTrue(
            say("pc.exchange") {
                put("id", 8)
                put("sum", "x")
                put("records", JSONArray())
                put("want", JSONArray().put("e|2026-12-30|a"))
            }.has("records"),
        )
        assertEquals(listOf("sync"), asked.map { it.getString("t") })
        assertEquals("e|2026-12-30|a", asked.single().getJSONArray("want").getString(0))

        wifi = null
        assertEquals("nowifi", exchange().getString("code"))
        wifi = net

        asked.clear()
        assertFalse(say("pc.forget").getBoolean("paired"))
        assertNull(kept)
        assertEquals(listOf("bye"), asked.map { it.getString("t") })
    }
}
