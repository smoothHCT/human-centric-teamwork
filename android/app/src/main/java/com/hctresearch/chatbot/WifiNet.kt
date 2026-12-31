package com.hctresearch.chatbot

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.Socket

/** The phone's Wi-Fi: what goes to the PC never takes the mobile network. */
class WifiNet private constructor(private val manager: ConnectivityManager, private val network: Network) : HomeNet {
    override fun socket(): Socket = network.socketFactory.createSocket()

    override fun datagram(): DatagramSocket = DatagramSocket().also(network::bindSocket)

    // To all, and to all of this very network (some routers drop the first).
    override fun broadcasts(): List<InetAddress> {
        val own = manager.getLinkProperties(network)?.linkAddresses.orEmpty().mapNotNull { link ->
            val address = link.address as? Inet4Address ?: return@mapNotNull null
            val bytes = address.address
            for (bit in link.prefixLength until 32) {
                bytes[bit / 8] = (bytes[bit / 8].toInt() or (0x80 ushr (bit % 8))).toByte()
            }
            InetAddress.getByAddress(bytes)
        }
        return (listOf(InetAddress.getByName("255.255.255.255")) + own).distinct()
    }

    companion object {
        /** null: not in a Wi-Fi (or a cable network). */
        fun of(context: Context): WifiNet? {
            val manager = context.getSystemService(ConnectivityManager::class.java)
            @Suppress("DEPRECATION")
            val network = manager.allNetworks.firstOrNull { each ->
                val can = manager.getNetworkCapabilities(each)
                can != null && !can.hasTransport(NetworkCapabilities.TRANSPORT_VPN) &&
                    (can.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || can.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))
            }
            return network?.let { WifiNet(manager, it) }
        }
    }
}
