package com.hctresearch.chatbot.translate

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

class Pt(val x: Double, val y: Double)

/** Corners clockwise from the top left one, as the text reads. */
class OcrWord(val text: String, val corners: List<Pt>)

class OcrLine(val text: String, val corners: List<Pt>, val words: List<OcrWord> = emptyList())

/**
 * A piece of text to translate and lay over the photo. The box is the upright
 * rectangle of the text; turned by `angle` degrees (clockwise) around its
 * middle it covers the text in the photo. The price is not part of it.
 */
data class Piece(
    val text: String,
    val price: String,
    val x: Int,
    val y: Int,
    val width: Int,
    val height: Int,
    val angle: Double,
    val kind: String, // "line" or "block"
)

/**
 * Makes pieces of the lines found in a photo: on a menu every line stays for
 * itself, the lines of a paragraph in a letter belong together. Prices at the
 * end of a line are split off and stay in the photo; lines of only numbers are
 * left alone.
 */
object Layout {
    private class Box(val left: Double, val top: Double, val right: Double, val bottom: Double) {
        val width get() = right - left
        val height get() = bottom - top
        val middleX get() = (left + right) / 2
        val middleY get() = (top + bottom) / 2
    }

    private class Item(
        var text: String,
        var price: String,
        var corners: List<Pt>, // of the text without the price
        val angle: Double,
        var box: Box, // of the whole line, seen straight
    )

    private const val CURRENCY = "(?:€|EUR|Euro|US\\$|\\$|£|CHF|Fr\\.|zł|Kč|Ft|lei|kr\\.?|TL|₺|USD|GBP)"
    private const val AMOUNT = "\\d{1,4}(?:[.'’]\\d{3}(?!\\d))*(?:[.,]\\d{1,2}(?!\\d)|[.,]\\s?[-–—]{1,2})?"
    private const val PRICE = "(?:$CURRENCY\\s?)?$AMOUNT(?:\\s?$CURRENCY(?![\\p{L}]))?"

    // One price or several ("2,50 / 4,00 €") at the end of a line.
    private val TAIL = Regex("(?<![\\p{L}\\d.,:/\\-–])$PRICE(?:(?:\\s*[/|]\\s*|\\s+)$PRICE)*\\s*$", RegexOption.IGNORE_CASE)
    private val ONLY_PRICE = Regex("^\\s*$PRICE(?:(?:\\s*[/|]\\s*|\\s+)$PRICE)*\\s*$", RegexOption.IGNORE_CASE)
    private val SURE = Regex("$CURRENCY|\\d[.,](?:\\d{1,2}(?!\\d)|\\s?[-–—])", RegexOption.IGNORE_CASE)
    private val DATE_LIKE = Regex("^(?:0?[1-9]|[12]\\d|3[01])\\.(?:0[1-9]|1[0-2])$")
    private val LEADER = Regex("(?:\\s*(?:\\.{2,}|…+|·{2,}|_{2,}|-{3,}|(?:\\.\\s){2,}\\.?))+\\s*$")
    private val LIST_MARK = Regex("^\\s*(?:[•·▪◦*+–—-]\\s|\\d{1,3}[.)]\\s)")

    fun pieces(blocks: List<List<OcrLine>>): List<Piece> {
        val usable = blocks.map { lines -> lines.filter { it.corners.size == 4 && it.text.isNotBlank() } }
        val angles = usable.flatten().map { angle(it.corners) }.sorted()
        if (angles.isEmpty()) return emptyList()
        val straight = angles[angles.size / 2] // how the sheet is held

        val prices = mutableListOf<Pair<String, Box>>() // price columns read on their own
        val items = usable.map { lines ->
            val sorted = lines.map { it to box(it.corners, straight) }.sortedBy { it.second.middleY }
            val priced = sorted.count { (line, _) -> !isNumbers(line.text) && tail(line.text) != null }
            sorted.indices.mapNotNull { i ->
                val (line, whole) = sorted[i]
                val text = line.text.trim()
                if (isNumbers(text)) {
                    if (ONLY_PRICE.matches(text)) prices += text to whole
                    return@mapNotNull null
                }
                val item = Item(text, "", line.corners, angle(line.corners), whole)
                split(item, line, inProse(sorted, i, priced))
                item
            }
        }

        // A price set apart belongs to the line left of it.
        for ((price, at) in prices) {
            val owner = items.flatten()
                .filter { abs(it.box.middleY - at.middleY) < 0.7 * max(it.box.height, at.height) && it.box.left < at.left }
                .maxByOrNull { it.box.right } ?: continue
            owner.price = if (owner.price.isEmpty()) price else "${owner.price} / $price"
        }

        return items.filter { it.isNotEmpty() }
            .sortedWith(compareBy({ it.first().box.top }, { it.first().box.left }))
            .flatMap { group(it) }
            .map { piece(it) }
    }

    // No words in it: an amount, a number, a single letter.
    private fun isNumbers(text: String) =
        text.replace(Regex("$CURRENCY(?![\\p{L}])", RegexOption.IGNORE_CASE), "").count(Char::isLetter) < 2

    // The price at the end of a line, or null. Without currency or cents a
    // number is only taken for a price if something sets it apart.
    private fun tail(text: String, setApart: Boolean = false): MatchResult? {
        val found = TAIL.find(text) ?: return null
        val value = found.value.trim()
        val before = text.substring(0, found.range.first)
        if (before.isBlank()) return null
        if (DATE_LIKE.matches(value)) return null
        return found.takeIf { setApart || SURE.containsMatchIn(value) || LEADER.containsMatchIn(before) }
    }

    // An amount in the middle of a paragraph is not a price list.
    private fun inProse(lines: List<Pair<OcrLine, Box>>, i: Int, priced: Int): Boolean {
        if (priced != 1) return false
        val (line, box) = lines[i]
        val before = lines.getOrNull(i - 1)
        val after = lines.getOrNull(i + 1)
        val neighbours = listOfNotNull(before, after).any { similar(box.height, it.second.height) }
        val continues = after != null && startsSmall(after.first.text)
        return neighbours && (line.text.length >= 40 && continues || startsSmall(line.text))
    }

    private fun split(item: Item, line: OcrLine, prose: Boolean) {
        val apart = gapBeforeLast(line, item.angle)
        val found = tail(item.text, apart)
        if (found == null || prose && !apart) return
        val before = item.text.substring(0, found.range.first)
        val name = before.replace(LEADER, "").trim()
        if (name.count(Char::isLetter) < 2) return
        // "Wir treffen uns am Freitag um 17.30": a time in a sentence, not a price.
        val sentence = name.split(Regex("\\s+")).size > 6 && !LEADER.containsMatchIn(before) &&
            !Regex(CURRENCY, RegexOption.IGNORE_CASE).containsMatchIn(found.value)
        if (sentence && !apart) return
        item.price = found.value.trim()
        item.corners = start(line, name, item.angle)
        item.text = name
    }

    // Is the last word far from the one before it, as in a price column?
    private fun gapBeforeLast(line: OcrLine, angle: Double): Boolean {
        val words = line.words.filter { it.corners.size == 4 }
        var last = words.size - 1
        while (last > 0 && words[last].text.none { it.isLetterOrDigit() }) last-- // a lone "€"
        if (last <= 0) return false
        val height = box(line.corners, angle).height
        return box(words[last].corners, angle).left - box(words[last - 1].corners, angle).right > 1.5 * height
    }

    // The part of the line's rectangle that holds `name`, its beginning.
    private fun start(line: OcrLine, name: String, angle: Double): List<Pt> {
        val whole = box(line.corners, angle)
        val wanted = name.count { !it.isWhitespace() }
        var seen = 0
        var right = Double.NaN
        for (word in line.words.filter { it.corners.size == 4 }) {
            val letters = word.text.count { !it.isWhitespace() }
            val at = box(word.corners, angle)
            if (seen + letters >= wanted) {
                // The word may carry dots or the price with it.
                right = at.left + at.width * (wanted - seen) / max(letters, 1)
                break
            }
            seen += letters
        }
        if (right.isNaN()) right = whole.left + whole.width * name.length / max(line.text.trim().length, 1)
        right = right.coerceIn(whole.left, whole.right)
        return listOf(
            Pt(whole.left, whole.top), Pt(right, whole.top), Pt(right, whole.bottom), Pt(whole.left, whole.bottom),
        ).map { turn(it, angle) }
    }

    private fun group(lines: List<Item>): List<List<Item>> {
        val width = lines.maxOf { it.box.width }
        val groups = mutableListOf<MutableList<Item>>()
        for (line in lines) {
            val open = groups.lastOrNull()
            if (open != null && continues(open.last(), line, width)) open += line else groups += mutableListOf(line)
        }
        return groups
    }

    // Do two lines, one under the other, make one sentence?
    private fun continues(first: Item, next: Item, width: Double): Boolean {
        if (first.price.isNotEmpty() || next.price.isNotEmpty()) return false
        val height = max(first.box.height, next.box.height)
        val under = next.box.middleY > first.box.middleY && next.box.top - first.box.bottom < 0.9 * height
        val aligned = abs(next.box.left - first.box.left) < 2 * height || abs(next.box.middleX - first.box.middleX) < height
        if (!under || !aligned || !similar(first.box.height, next.box.height)) return false
        if (abs(first.angle - next.angle) > 8 || LIST_MARK.containsMatchIn(next.text)) return false
        val text = first.text
        if (text.endsWith("-") && startsSmall(next.text)) return true
        if (text.endsWith(":") || text.split(' ').size < 3) return false
        return text.length >= 20 && (text.endsWith(",") || startsSmall(next.text)) ||
            text.length >= 40 && first.box.width >= 0.75 * width
    }

    private fun piece(lines: List<Item>): Piece {
        var text = lines.first().text
        for (line in lines.drop(1)) {
            text = if (text.endsWith("-") && startsSmall(line.text)) text.dropLast(1) + line.text else "$text ${line.text}"
        }
        val angle = lines.sumOf { it.angle } / lines.size
        val at = box(lines.flatMap { it.corners }, angle)
        val middle = turn(Pt(at.middleX, at.middleY), angle)
        return Piece(
            text = text,
            price = lines.first().price,
            x = (middle.x - at.width / 2).roundToInt(),
            y = (middle.y - at.height / 2).roundToInt(),
            width = at.width.roundToInt(),
            height = at.height.roundToInt(),
            angle = (angle * 10).roundToInt() / 10.0,
            kind = if (lines.size > 1) "block" else "line",
        )
    }

    private fun similar(a: Double, b: Double) = max(a, b) <= 1.35 * min(a, b)

    private fun startsSmall(text: String) = text.trimStart().firstOrNull()?.isLowerCase() == true

    private fun angle(corners: List<Pt>) =
        Math.toDegrees(atan2(corners[1].y - corners[0].y, corners[1].x - corners[0].x))

    private fun turn(point: Pt, degrees: Double): Pt {
        val a = Math.toRadians(degrees)
        return Pt(point.x * cos(a) - point.y * sin(a), point.x * sin(a) + point.y * cos(a))
    }

    // The rectangle around the points, seen with the text straight.
    private fun box(points: List<Pt>, degrees: Double): Box {
        val straight = points.map { turn(it, -degrees) }
        return Box(straight.minOf { it.x }, straight.minOf { it.y }, straight.maxOf { it.x }, straight.maxOf { it.y })
    }
}
