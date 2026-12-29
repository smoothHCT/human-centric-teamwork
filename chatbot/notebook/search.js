// Which pieces of the sources go to the model, found on the phone without any
// service: keywords (BM25) over word stems and pieces of words, which also
// catches German compounds and endings.
import { sentences } from './text.js';

export const BUDGET = 3000; // characters of source text in one question
export const CHUNK = 700; // a longer paragraph is cut into pieces of whole sentences

const STOP = 'der die das den dem des ein eine einen einem einer und oder ist sind war waren wird werden wurde wurden hat haben hatte mit von vom zu zum zur im in an am auf aus bei für über unter nach vor es er sie man was wer wie wo wann warum welche welcher welches gibt nicht auch als so dass nur noch dann dort da sich ich du mein dein nenne viele viel lange';

const plain = (text) => text.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
const stop = new Set(plain(STOP).split(' '));
const words = (text) => plain(text).match(/[\p{L}\p{N}]+/gu)?.filter((word) => !stop.has(word)) ?? [];

function tokens(text) {
  const out = [];
  for (const word of words(text)) {
    out.push(word.length > 6 ? word.slice(0, 6) : word.replace(/(en|er|es|e|n|s)$/, '') || word);
    const padded = `_${word}_`;
    if (padded.length <= 5) out.push(padded);
    else for (let i = 0; i + 5 <= padded.length; i++) out.push(padded.slice(i, i + 5));
  }
  return out;
}

// A sentence longer than a whole piece (a list without full stops) is cut
// between words.
function cut(sentence) {
  const out = [];
  let rest = sentence;
  while (rest.length > CHUNK) {
    const space = rest.lastIndexOf(' ', CHUNK);
    const at = space > CHUNK / 2 ? space : CHUNK;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Each source as paragraphs; every piece is an exact part of its source's text. */
export function passages(sources) {
  const out = [];
  for (const source of sources) {
    const add = (text) => out.push({ source: source.id, title: source.title, text, ...(source.kind === 'web' && { web: true }) });
    for (const paragraph of source.text.split(/\n+/)) {
      const whole = paragraph.trim();
      if (!whole) continue;
      if (whole.length <= CHUNK) { add(whole); continue; }
      let from = 0; // where the piece being gathered begins
      let to = 0; // and ends
      let next = 0;
      for (const sentence of sentences(whole)) {
        const at = whole.indexOf(sentence, next);
        next = at + sentence.length;
        if (next - from > CHUNK && to > from) {
          add(whole.slice(from, to).trim());
          from = at;
        }
        if (sentence.length > CHUNK) {
          cut(sentence).forEach(add);
          from = next;
        }
        to = next;
      }
      if (to > from) add(whole.slice(from, to).trim());
    }
  }
  return out;
}

/** The pieces ranked against the question, best first: [{ passage, score }]. */
export function rank(question, pieces) {
  const docs = pieces.map((piece) => {
    const all = tokens(`${piece.title}. ${piece.text}`);
    const times = new Map();
    for (const token of all) times.set(token, (times.get(token) ?? 0) + 1);
    return { times, length: all.length };
  });
  const average = docs.reduce((sum, doc) => sum + doc.length, 0) / (docs.length || 1);
  const asked = [...new Set(tokens(question))];
  const weight = new Map(asked.map((token) => {
    const found = docs.filter((doc) => doc.times.has(token)).length;
    return [token, Math.log(1 + (docs.length - found + 0.5) / (found + 0.5))];
  }));
  return docs.map((doc, i) => {
    let score = 0;
    for (const token of asked) {
      const times = doc.times.get(token);
      if (times) score += weight.get(token) * times * 2.2 / (times + 1.2 * (0.25 + 0.75 * doc.length / average));
    }
    return { passage: pieces[i], score, i };
  }).sort((a, b) => b.score - a.score || a.i - b.i);
}

/**
 * Everything if it is short, else the pieces that fit the question best. The
 * question before counts half as much: "Und warum?" alone says nothing.
 */
export function pick(question, sources, { budget = BUDGET, before = '' } = {}) {
  const pieces = passages(sources);
  if (pieces.reduce((sum, piece) => sum + piece.text.length, 0) <= budget) return pieces;
  const earlier = new Map(before ? rank(before, pieces).map((each) => [each.i, each.score]) : []);
  const ranked = rank(question, pieces)
    .map((each) => ({ ...each, score: each.score + (earlier.get(each.i) ?? 0) / 2 }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const chosen = [];
  let left = budget;
  for (const { passage } of ranked) {
    if (passage.text.length > left) continue;
    chosen.push(passage);
    left -= passage.text.length;
  }
  return chosen;
}
