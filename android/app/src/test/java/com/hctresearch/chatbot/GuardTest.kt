package com.hctresearch.chatbot

import android.content.Context
import android.os.Process
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28]) // no exit reasons: every death in between counts once
class GuardTest {
    private val context = RuntimeEnvironment.getApplication()
    private val prefs = context.getSharedPreferences("guard", Context.MODE_PRIVATE)
    private fun guard() = Guard(context, prefs, "gpu")
    private fun dieWhileTrying() {
        guard().begin()
        prefs.edit().putInt("gpuTrying", Process.myPid() + 1).commit() // noted by an earlier process
    }

    @Test
    fun oneDeathIsNotEnoughTwoAre() {
        dieWhileTrying()
        assertFalse(guard().broken)
        dieWhileTrying()
        assertTrue(guard().broken)
    }

    @Test
    fun aScreenRebuiltInTheSameProcessBlamesNothing() {
        guard().begin()
        guard(); guard()
        assertFalse(guard().broken)
    }

    @Test
    fun successForgetsEarlierStrikes() {
        dieWhileTrying()
        guard().success()
        dieWhileTrying()
        assertFalse(guard().broken)
        assertTrue(guard().proven)
    }

    @Test
    fun whatOlderVersionsNotedIsForgotten() {
        prefs.edit().putBoolean("gpuBroken", true).putBoolean("gpuProven", true).commit()
        val guard = guard()
        assertFalse(guard.broken)
        assertFalse(guard.proven)
        assertFalse(prefs.contains("gpuBroken"))
    }
}
