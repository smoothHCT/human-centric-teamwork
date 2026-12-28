package com.hctresearch.chatbot.translate

import kotlin.math.cos
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LayoutTest {
    // A line as the reader reports it: 10 px a letter, its words one by one.
    private fun line(text: String, x: Int, y: Int, height: Int = 20, degrees: Double = 0.0, gapBeforeLast: Int = 0): OcrLine {
        val a = Math.toRadians(degrees)
        fun turned(px: Double, py: Double) = Pt(px * cos(a) - py * sin(a), px * sin(a) + py * cos(a))
        fun corners(left: Double, right: Double) = listOf(
            turned(left, y.toDouble()), turned(right, y.toDouble()),
            turned(right, y + height.toDouble()), turned(left, y + height.toDouble()),
        )
        val parts = text.split(' ')
        var at = x.toDouble()
        val words = parts.mapIndexed { i, word ->
            if (i == parts.lastIndex) at += gapBeforeLast
            OcrWord(word, corners(at, at + word.length * 10)).also { at += (word.length + 1) * 10 }
        }
        return OcrLine(text, corners(x.toDouble(), at - 10), words)
    }

    private fun texts(pieces: List<Piece>) = pieces.map { it.text }

    @Test
    fun aMenuStaysLineByLineAndKeepsItsPricesInThePhoto() {
        val pieces = Layout.pieces(
            listOf(
                listOf(
                    line("Paella valenciana 14,50 €", 10, 0),
                    line("Gazpacho andaluz ...... 6,50€", 10, 30),
                    line("Tortilla de patatas 8 €", 10, 60),
                    line("Vino de la casa 2,50 / 12,00", 10, 90),
                ),
            ),
        )
        assertEquals(listOf("Paella valenciana", "Gazpacho andaluz", "Tortilla de patatas", "Vino de la casa"), texts(pieces))
        assertEquals(listOf("14,50 €", "6,50€", "8 €", "2,50 / 12,00"), pieces.map { it.price })
        assertTrue(pieces.all { it.kind == "line" })
        // The box ends where the name ends.
        assertEquals(listOf(10, 0, 170, 20), pieces[0].let { listOf(it.x, it.y, it.width, it.height) })
        assertEquals(160, pieces[1].width)
    }

    @Test
    fun aNumberAloneIsOnlyAPriceWhenSetApart() {
        val plain = Layout.pieces(listOf(listOf(line("Menü Nummer 2", 10, 0)))).single()
        assertEquals("Menü Nummer 2", plain.text)
        assertEquals("", plain.price)
        val dots = Layout.pieces(listOf(listOf(line("Margherita ..... 9", 10, 0)))).single()
        assertEquals("Margherita" to "9", dots.text to dots.price)
        val column = Layout.pieces(listOf(listOf(line("Margherita 9", 10, 0, gapBeforeLast = 100)))).single()
        assertEquals("Margherita" to "9", column.text to column.price)
    }

    @Test
    fun datesAndTimesAreNotPrices() {
        for (text in listOf("Abgabe bis 14.05", "Treffen um 10:30", "Am 12.05.2027", "Raum 101", "Seit 1.000 Jahren", "Offen 8.00-12.30", "Wir treffen uns dann am Freitag um 17.30")) {
            assertEquals(text, Layout.pieces(listOf(listOf(line(text, 0, 0)))).single().text)
        }
        assertEquals("12,-", Layout.pieces(listOf(listOf(line("Pizza Funghi 12,-", 0, 0)))).single().price)
        assertEquals("CHF 18.50", Layout.pieces(listOf(listOf(line("Rösti CHF 18.50", 0, 0)))).single().price)
    }

    @Test
    fun linesOfOnlyNumbersAreLeftAloneAndAPriceColumnFindsItsDish() {
        val pieces = Layout.pieces(
            listOf(
                listOf(line("Croquetas caseras", 10, 0), line("Calamares fritos", 10, 30)),
                listOf(line("7,50 €", 400, 1), line("9,00 €", 400, 31)),
                listOf(line("3", 200, 200), line("12.05.2027", 10, 240)),
            ),
        )
        assertEquals(listOf("Croquetas caseras", "Calamares fritos"), texts(pieces))
        assertEquals(listOf("7,50 €", "9,00 €"), pieces.map { it.price })
    }

    @Test
    fun theLinesOfAParagraphBelongTogether() {
        val pieces = Layout.pieces(
            listOf(
                listOf(
                    line("Sehr geehrte Frau Weber,", 10, 0),
                    line("hiermit laden wir Sie herzlich zu unserem Eltern-", 10, 60),
                    line("abend ein. Bitte bringen Sie den Betrag von 45,00 €", 10, 85),
                    line("in bar mit und geben Sie ihn bei uns ab.", 10, 110),
                ),
            ),
        )
        assertEquals(
            listOf(
                "Sehr geehrte Frau Weber,",
                "hiermit laden wir Sie herzlich zu unserem Elternabend ein. Bitte bringen Sie den Betrag von 45,00 € " +
                    "in bar mit und geben Sie ihn bei uns ab.",
            ),
            texts(pieces),
        )
        assertEquals(listOf("line", "block"), pieces.map { it.kind })
        assertEquals(listOf(10, 60, 510, 70), pieces[1].let { listOf(it.x, it.y, it.width, it.height) })
    }

    @Test
    fun shortLinesAndListsStayApart() {
        val pieces = Layout.pieces(
            listOf(
                listOf(line("Ensaladas", 10, 0), line("Sopas", 10, 25), line("Carnes", 10, 50)),
                listOf(line("- ein Stift und ein Heft mit Linien für Deutsch", 10, 200), line("- eine Schere und Kleber für den Kunstunterricht", 10, 225)),
            ),
        )
        assertEquals(5, pieces.size)
    }

    @Test
    fun aSlantedPhotoKeepsItsAngleAndAnUprightBox() {
        val piece = Layout.pieces(listOf(listOf(line("Sopa del día 5,00 €", 100, 100, degrees = 10.0)))).single()
        assertEquals("Sopa del día", piece.text)
        assertEquals(10.0, piece.angle, 0.05)
        assertEquals(120, piece.width)
        assertEquals(20, piece.height)
        // Its middle is the middle of the name, turned.
        val a = Math.toRadians(10.0)
        assertEquals(160 * cos(a) - 110 * sin(a), piece.x + piece.width / 2.0, 1.0)
        assertEquals(160 * sin(a) + 110 * cos(a), piece.y + piece.height / 2.0, 1.0)
    }

    @Test
    fun nothingFoundIsNothing() {
        assertTrue(Layout.pieces(emptyList()).isEmpty())
        assertTrue(Layout.pieces(listOf(listOf(OcrLine("ohne Ecken", emptyList())))).isEmpty())
    }
}
