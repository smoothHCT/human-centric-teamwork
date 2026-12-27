package com.hctresearch.chatbot

import android.content.Context

/**
 * Set by the page for someone under 18 (see chatbot/age.js): nothing online and
 * no notifications. Kept here as well, so that it holds from the very start of
 * the app and while the page is not there. Until the page has said that it is a
 * grown-up, it holds too: the age is asked before anything works. Only this yes
 * or no is stored.
 */
object Minor {
    private fun store(context: Context) = context.getSharedPreferences("age", Context.MODE_PRIVATE)

    fun isSet(context: Context) = store(context).getBoolean("minor", true)

    fun set(context: Context, minor: Boolean) = store(context).edit().putBoolean("minor", minor).apply()
}
