// Gap texts made from sentences of the sources, by code alone: no model, so the
// solution is always what the source says. No points are counted.

// Words that are written large but ask nothing when they are missing.
const EMPTY = new Set(('der die das den dem des ein eine einen einem einer eines kein keine er sie es wir ihr ihre ihren ihrem sein seine '
  + 'seinen seinem man ich du dies diese dieser dieses diesen diesem jede jeder jedes jeden alle viele manche einige andere wer was wie wo wann warum '
  + 'wenn weil dann dort da hier so als am im in bei mit von zu zum zur auf aus für nach vor über unter durch ohne um bis seit aber und oder auch doch '
  + 'nur noch schon sehr nicht nun damals heute daher deshalb darum dadurch dafür dabei damit danach davon dazu trotzdem außerdem zuerst zuletzt '
  + 'später früher jetzt oft meist manchmal immer nie erst besonders sogar etwa fast rund').split(' '));
const WORD = /\p{N}+(?:[.,]\p{N}+)*|\p{L}+(?:-\p{L}+)*/gu;

/** The words of a sentence worth asking for: [{ word, at, score }], best first. */
export function terms(sentence) {
  const found = [];
  let first = true;
  for (const match of String(sentence).matchAll(WORD)) {
    const [word] = match;
    const at = match.index;
    const start = first;
    first = false;
    let score = 0;
    if (/^\p{N}/u.test(word)) score = word.length > 1 ? 100 + word.length : 0;
    else if (EMPTY.has(word.toLowerCase())) score = 0;
    else if (/^\p{Lu}/u.test(word) && word.length >= 3) score = (start ? 4 : 20) + Math.min(word.length, 14);
    else if (word.length >= 9) score = 2;
    if (score) found.push({ word, at, score });
  }
  // Of two equally good ones the later: there stands what the sentence is about.
  return found.sort((a, b) => b.score - a.score || b.at - a.at);
}

export const kindOf = (word) => (/^\p{N}/u.test(word) ? 'number' : /^\p{Lu}/u.test(word) ? 'noun' : 'word');

/** The sentence with one word left out (turn: the next best one), or null. */
export function cloze(sentence, turn = 0) {
  const found = terms(sentence);
  if (!found.length || sentence.split(/\s+/).length < 4) return null;
  const { word, at } = found[turn % found.length];
  return { sentence, answer: word, before: sentence.slice(0, at), after: sentence.slice(at + word.length) };
}

const same = (text) => String(text).toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^\p{L}\p{N}]+/gu, '');

// At most one slip of the finger: a letter wrong, missing, extra or swapped.
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x, y) => a.slice(i + x) === b.slice(i + y);
  return rest(1, 1) || rest(0, 1) || rest(1, 0) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2));
}

/** Is what was typed or chosen the missing word? Numbers must be exact. */
export function check(given, answer) {
  if (/^\p{N}/u.test(answer)) return String(given).trim().replace(/\.$/, '') === answer;
  const a = same(given);
  const b = same(answer);
  return a === b || (b.length >= 6 && oneOff(a, b));
}

/** Three words to choose from, or null if the sources give no two others. */
export function choices(gap, pool, random = Math.random) {
  const kind = kindOf(gap.answer);
  const inSentence = same(gap.sentence);
  const others = [...new Map(pool.filter((word) => kindOf(word) === kind && !inSentence.includes(same(word)))
    .map((word) => [same(word), word])).values()];
  if (others.length < 2) return null;
  const mixed = (values) => values.map((value) => [random(), value]).sort((a, b) => a[0] - b[0]).map(([, value]) => value);
  return mixed([gap.answer, ...mixed(others).slice(0, 2)]);
}

/** Every word of the sentences that could stand in a gap. */
export const pool = (texts) => texts.flatMap((text) => terms(text).map((term) => term.word));
