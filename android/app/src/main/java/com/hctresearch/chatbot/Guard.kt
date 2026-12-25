package com.hctresearch.chatbot

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.os.Process

/**
 * Remembers whether something native (the GPU, the voice) took the app down.
 * [begin] is noted before the risky part; if a later process still finds the
 * note, the app died in between. A swipe away or a memory kill is not held
 * against it, and every new version of the app tries afresh.
 */
class Guard(private val context: Context, private val prefs: SharedPreferences, private val name: String) {
    private val trying = "${name}Trying" // the process that is at it, or 0
    private val strikes = "${name}Strikes"
    private val works = "${name}Works"

    init {
        @Suppress("DEPRECATION")
        val version = context.packageManager.getPackageInfo(context.packageName, 0).versionCode
        if (prefs.getInt("${name}Version", 0) != version) {
            prefs.edit().remove(trying).remove(strikes).remove(works).putInt("${name}Version", version)
                // What versions up to 3.8 noted, without telling why.
                .remove("${name}Broken").remove("${name}Proven").commit()
        }
        val process = runCatching { prefs.getInt(trying, 0) }.getOrDefault(0)
        if (process != 0 && process != Process.myPid()) {
            prefs.edit().putInt(strikes, prefs.getInt(strikes, 0) + blame(process)).remove(trying).commit()
        }
    }

    val broken get() = prefs.getInt(strikes, 0) >= LIMIT
    val proven get() = prefs.getBoolean(works, false)

    fun begin() {
        prefs.edit().putInt(trying, Process.myPid()).commit()
    }

    /** It worked. */
    fun success() {
        prefs.edit().remove(trying).remove(strikes).putBoolean(works, true).commit()
    }

    /** It failed, but the app lives. */
    fun fail() {
        prefs.edit().remove(trying).putInt(strikes, prefs.getInt(strikes, 0) + 1).commit()
    }

    /** Over without telling anything, e.g. stopped by the person. */
    fun end() {
        prefs.edit().remove(trying).commit()
    }

    fun reset() {
        prefs.edit().remove(trying).remove(strikes).commit()
    }

    // How much the death of that process speaks against what it was trying.
    private fun blame(process: Int): Int {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return 1 // no way to know
        val manager = context.getSystemService(ActivityManager::class.java)
        val reason = manager.getHistoricalProcessExitReasons(context.packageName, process, 1).firstOrNull()?.reason
        return when (reason) {
            ApplicationExitInfo.REASON_CRASH_NATIVE -> LIMIT
            null, ApplicationExitInfo.REASON_UNKNOWN, ApplicationExitInfo.REASON_CRASH,
            ApplicationExitInfo.REASON_SIGNALED, ApplicationExitInfo.REASON_ANR -> 1
            else -> 0
        }
    }

    private companion object {
        const val LIMIT = 2
    }
}
