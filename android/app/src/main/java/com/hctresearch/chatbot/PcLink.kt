package com.hctresearch.chatbot

import java.io.DataInputStream
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec
import org.json.JSONObject

// The phone's side of talking to the Logbuch on the PC, over the home network
// only. The protocol is written down in pc/phone.go. Nothing here needs Android,
// so that it can be run against the PC program on a computer. Blocking: not for
// the main thread.

/** Where sockets go: the home Wi-Fi. */
interface HomeNet {
    fun socket(): Socket
    fun datagram(): DatagramSocket
    fun broadcasts(): List<InetAddress>
}

/** `code` is for the page, the message for the person. */
class PcError(val code: String, message: String) : Exception(message)

/** The PC this phone is paired with. */
class Peer(val key: ByteArray, val host: String, val port: Int)

object PcCrypto {
    private val random = SecureRandom()
    const val ROUNDS = 600_000

    fun random(size: Int) = ByteArray(size).also(random::nextBytes)

    fun derive(code: String, salt: ByteArray): ByteArray =
        SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
            .generateSecret(PBEKeySpec(code.toCharArray(), salt, ROUNDS, 256)).encoded

    fun proof(key: ByteArray, label: String, vararg parts: ByteArray): ByteArray {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(key, "HmacSHA256"))
        mac.update(label.toByteArray())
        parts.forEach(mac::update)
        return mac.doFinal()
    }

    fun seal(key: ByteArray, nonce: ByteArray, number: Long, plain: ByteArray): ByteArray =
        gcm(Cipher.ENCRYPT_MODE, key, nonce, number).doFinal(plain)

    fun open(key: ByteArray, nonce: ByteArray, number: Long, sealed: ByteArray): ByteArray =
        gcm(Cipher.DECRYPT_MODE, key, nonce, number).doFinal(sealed)

    private fun gcm(mode: Int, key: ByteArray, nonce: ByteArray, number: Long) =
        Cipher.getInstance("AES/GCM/NoPadding").apply {
            init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
            updateAAD(ByteBuffer.allocate(8).putLong(number).array())
        }
}

/** One connection, both ends proven, everything sealed. */
class PcSession(private val socket: Socket, key: ByteArray, nonceC: ByteArray, nonceS: ByteArray) : AutoCloseable {
    private val toPc = PcCrypto.proof(key, "c2s", nonceC, nonceS)
    private val toPhone = PcCrypto.proof(key, "s2c", nonceC, nonceS)
    private val input = DataInputStream(socket.getInputStream())
    private var sent = 0L
    private var got = 0L

    /** One question, one answer. */
    fun ask(message: JSONObject): JSONObject {
        try {
            val nonce = PcCrypto.random(12)
            val sealed = PcCrypto.seal(toPc, nonce, sent++, message.toString().toByteArray())
            if (sealed.size > MAX_MESSAGE) throw PcError("big", "Das Logbuch ist zu groß zum Abgleichen.")
            socket.getOutputStream().write(
                ByteBuffer.allocate(4 + 12 + sealed.size).putInt(12 + sealed.size).put(nonce).put(sealed).array(),
            )
            val size = input.readInt()
            if (size < 12 + 16 || size > MAX_MESSAGE + 12 + 16) throw IOException("size")
            val frame = ByteArray(size).also(input::readFully)
            val plain = PcCrypto.open(toPhone, frame.copyOf(12), got++, frame.copyOfRange(12, size))
            val answer = JSONObject(String(plain))
            if (answer.has("error")) throw PcError("pc", answer.getString("error").take(200))
            return answer
        } catch (error: PcError) {
            throw error
        } catch (error: Exception) {
            throw PcError("broken", "Die Verbindung zum PC ist abgebrochen.")
        }
    }

    override fun close() = socket.close()

    private companion object {
        const val MAX_MESSAGE = 8 shl 20
    }
}

class PcLink(
    private val net: HomeNet,
    private val port: Int = PORT, // where the PC is looked for
    private val wait: Int = 500, // ms for answers to a call, per round
) {
    /**
     * Pairs with the PC that shows `code`; `typed` is its address if it was not
     * found by itself. → the peer and the PC's name.
     */
    fun pair(code: String, typed: String, name: String): Pair<Peer, String> {
        val letters = clean(code)
        val places = if (typed.isBlank()) offers() else listOf(offerAt(typed))
        if (places.isEmpty()) {
            throw PcError("notfound", "Keinen PC gefunden. Ist dort „Handy verbinden“ offen? Gleiches WLAN? Sonst tippe die Adresse ein.")
        }
        var failed: PcError? = null
        for (place in places) {
            val codeKey = PcCrypto.derive(letters, place.salt)
            try {
                val first = connect(place.host, place.port, codeKey)
                    ?: throw PcError("code", "Der Code passt nicht.")
                val key = first.use { unhex(it.ask(JSONObject().put("t", "pair").put("name", name)).getString("key")) }
                if (key.size != 32) throw PcError("broken", "Die Verbindung zum PC ist abgebrochen.")
                val second = connect(place.host, place.port, key)
                    ?: throw PcError("broken", "Die Verbindung zum PC ist abgebrochen.")
                val pc = second.use { it.ask(JSONObject().put("t", "hello").put("name", name)).optString("name") }
                return Peer(key, place.host, place.port) to pc.take(40).ifBlank { "PC" }
            } catch (error: PcError) {
                failed = error
            } catch (error: IOException) {
                failed = PcError("notfound", "Unter dieser Adresse antwortet kein PC.")
            }
        }
        throw failed!!
    }

    /**
     * Connects to the paired PC, at the address it had last or wherever it now
     * answers. → the session and the peer with that address.
     */
    fun open(peer: Peer): Pair<PcSession, Peer> {
        var silent = false // something is there, but does not know us
        try {
            connect(peer.host, peer.port, peer.key)?.let { return it to peer }
            silent = true
        } catch (error: IOException) {
            // not there (any more)
        }
        find(peer.key)?.let { moved ->
            try {
                connect(moved.host, moved.port, peer.key)?.let { return it to moved }
                silent = true
            } catch (error: IOException) {
                // found, but the way is blocked
            }
        }
        if (silent) {
            throw PcError("unknown", "Der PC erkennt dieses Handy nicht. Falls er neu verbunden wurde: hier „Trennen“ und neu verbinden.")
        }
        throw PcError(
            "notfound",
            "PC nicht gefunden. Ist das Logbuch dort offen? Gleiches WLAN? Erlaubt die Windows-Firewall das private Netz?",
        )
    }

    /** A new session, or null if the PC says nothing to this key. */
    private fun connect(host: String, port: Int, key: ByteArray): PcSession? {
        val socket = net.socket()
        var kept = false
        try {
            socket.connect(InetSocketAddress(home(host), port), CONNECT_MS)
            socket.soTimeout = HELLO_MS
            val nonceC = PcCrypto.random(16)
            socket.getOutputStream().write("LBS1".toByteArray() + nonceC + PcCrypto.proof(key, "hello", nonceC))
            val answer = ByteArray(48)
            try {
                DataInputStream(socket.getInputStream()).readFully(answer)
            } catch (error: SocketTimeoutException) {
                throw error // a PC that hangs is not one that refuses
            } catch (error: IOException) {
                return null // closed without a word
            }
            val nonceS = answer.copyOf(16)
            val proven = PcCrypto.proof(key, "welcome", nonceC, nonceS)
            if (!MessageDigest.isEqual(proven, answer.copyOfRange(16, 48))) return null
            socket.soTimeout = ANSWER_MS
            kept = true
            return PcSession(socket, key, nonceC, nonceS)
        } finally {
            if (!kept) socket.close()
        }
    }

    private class Offer(val host: String, val port: Int, val salt: ByteArray)

    /** The PCs that show a code just now. */
    private fun offers(): List<Offer> {
        val nonce = PcCrypto.random(16)
        return call("LBP?".toByteArray() + nonce, first = false) { host, reply ->
            if (reply.size != 4 + 16 + 16 + 2 || !reply.startsWith("LBP!") || !reply.copyOfRange(4, 20).contentEquals(nonce)) {
                null
            } else {
                Offer(host, port16(reply, 36), reply.copyOfRange(20, 36))
            }
        }.distinctBy { it.salt.contentToString() }.take(3)
    }

    private fun find(key: ByteArray): Peer? {
        val nonce = PcCrypto.random(16)
        return call("LBF?".toByteArray() + nonce + PcCrypto.proof(key, "find", nonce), first = true) { host, reply ->
            val at = reply.copyOfRange(4.coerceAtMost(reply.size), 6.coerceAtMost(reply.size))
            if (reply.size != 4 + 2 + 32 || !reply.startsWith("LBF!") ||
                !MessageDigest.isEqual(reply.copyOfRange(6, 38), PcCrypto.proof(key, "here", nonce, at))
            ) {
                null
            } else {
                Peer(key, host, port16(reply, 4))
            }
        }.firstOrNull()
    }

    // Broadcasts `message`, up to three times, and reads the answers.
    private fun <T : Any> call(message: ByteArray, first: Boolean, read: (String, ByteArray) -> T?): List<T> {
        val found = mutableListOf<T>()
        try {
            net.datagram().use { socket ->
                socket.broadcast = true
                repeat(3) {
                    for (target in net.broadcasts()) {
                        runCatching { socket.send(DatagramPacket(message, message.size, target, port)) }
                    }
                    val end = System.nanoTime() + wait * 1_000_000L
                    while (true) {
                        val left = ((end - System.nanoTime()) / 1_000_000).toInt()
                        if (left <= 0) break
                        socket.soTimeout = left
                        val packet = DatagramPacket(ByteArray(128), 128)
                        try {
                            socket.receive(packet)
                        } catch (error: SocketTimeoutException) {
                            break
                        }
                        if (!isHome(packet.address)) continue
                        read(packet.address.hostAddress!!, packet.data.copyOf(packet.length))?.let(found::add)
                        if (first && found.isNotEmpty()) return found
                    }
                    if (found.isNotEmpty()) return found
                }
            }
        } catch (error: IOException) {
            // no network just now: nothing found
        }
        return found
    }

    /** The salt from a typed address. */
    private fun offerAt(typed: String): Offer {
        val match = ADDRESS.matchEntire(typed.trim())
            ?: throw PcError("address", "Die Adresse sieht so aus: 192.168.1.20")
        val host = match.groupValues[1]
        val at = match.groupValues[2].ifEmpty { null }?.toInt() ?: port
        if (at !in 1..65535) throw PcError("address", "Die Adresse sieht so aus: 192.168.1.20")
        home(host)
        val answer = ByteArray(20)
        try {
            net.socket().use { socket ->
                socket.connect(InetSocketAddress(home(host), at), CONNECT_MS)
                socket.soTimeout = HELLO_MS
                socket.getOutputStream().write("LBS?".toByteArray())
                DataInputStream(socket.getInputStream()).readFully(answer)
            }
        } catch (error: IOException) {
            throw PcError("notfound", "Unter dieser Adresse wartet kein PC. Ist dort „Handy verbinden“ offen?")
        }
        if (!answer.startsWith("LBS!")) throw PcError("notfound", "Unter dieser Adresse wartet kein Logbuch.")
        return Offer(host, at, answer.copyOfRange(4, 20))
    }

    companion object {
        const val PORT = 47615
        const val LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
        private const val CONNECT_MS = 1500
        private const val HELLO_MS = 4000
        private const val ANSWER_MS = 30_000 // the PC's window has to look at its logbook
        private val ADDRESS = Regex("""((?:\d{1,3}\.){3}\d{1,3})(?::(\d{1,5}))?""")

        /** The code as typed → as made. */
        fun clean(code: String): String {
            val letters = code.uppercase().filter { it.isLetterOrDigit() }
            if (letters.any { it !in LETTERS }) {
                throw PcError("code", "Im Code gibt es kein O, 0, I, 1 und L. Sieh noch einmal hin.")
            }
            if (letters.length != 12) throw PcError("code", "Der Code hat 12 Zeichen.")
            return letters
        }

        private fun isHome(address: InetAddress) =
            address.isSiteLocalAddress || address.isLinkLocalAddress || address.isLoopbackAddress

        // Only an address in the home network, given as numbers: no name is looked up.
        private fun home(host: String): InetAddress {
            val valid = ADDRESS.matches(host) && host.split('.').all { it.toInt() <= 255 }
            val address = if (valid) InetAddress.getByName(host) else null
            if (address == null || !isHome(address)) throw PcError("address", "Das ist keine Adresse in deinem WLAN.")
            return address
        }

        private fun ByteArray.startsWith(text: String) = size >= text.length && String(this, 0, text.length) == text

        private fun port16(bytes: ByteArray, at: Int) =
            (bytes[at].toInt() and 0xff shl 8) or (bytes[at + 1].toInt() and 0xff)

        fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }

        fun unhex(text: String): ByteArray =
            if (text.length % 2 != 0 || text.any { it !in "0123456789abcdef" }) {
                ByteArray(0)
            } else {
                text.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
            }
    }
}
