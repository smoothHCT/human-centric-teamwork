"""Welche Abschnitte passen zur Frage? (BM25 über Wortanfänge.)"""

import math
import re

WORD = re.compile(r"\w{2,}", re.UNICODE)
STOP = set("der die das und oder ist sind war ein eine einen einem mit von zu im in am auf für was wie wer wo wann "
           "the a an and or is are of to in on for what how who".split())


def tokens(text):
    # Die ersten sieben Buchstaben reichen, um Vulkan und Vulkane zu treffen.
    return [w[:7] for w in WORD.findall(text.lower()) if w not in STOP]


def passages(text, size=600):
    out, current = [], ""
    for sentence in re.split(r"(?<=[.!?])\s+|\n+", text):
        sentence = sentence.strip()
        if not sentence:
            continue
        if current and len(current) + len(sentence) > size:
            out.append(current)
            current = ""
        current = f"{current} {sentence}".strip()[: size * 2]
    if current:
        out.append(current)
    return out


def scores(query, docs):
    bags = [tokens(d) for d in docs]
    average = sum(map(len, bags)) / len(bags) if bags else 1
    asked = set(tokens(query))
    weight = {t: math.log(1 + (len(bags) - n + 0.5) / (n + 0.5))
              for t in asked for n in [sum(t in bag for bag in bags)]}
    result = []
    for bag in bags:
        score = 0.0
        for t in asked:
            n = bag.count(t)
            if n:
                score += weight[t] * n * 2.2 / (n + 1.2 * (0.25 + 0.75 * len(bag) / (average or 1)))
        result.append(score)
    return result


def best(query, text, count=3):
    """→ (die passendsten Abschnitte in ihrer Reihenfolge, Güte 0 bis 1)."""
    parts = passages(text)
    if not parts:
        return [], 0.0
    ranked = sorted(zip(scores(query, parts), range(len(parts))), key=lambda p: (-p[0], p[1]))[:count]
    top = ranked[0][0]
    return [parts[i] for _, i in sorted(ranked, key=lambda p: p[1])], round(top / (top + 3), 3)
