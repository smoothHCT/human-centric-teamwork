// The knowledge net without any screen: which terms the sources talk about,
// which of them stand in the same sentence, what the learner has drawn, where
// the points and their names go. All by code, no model (see graph-ui.js).
import { sentences } from './text.js';

export const LIMIT = 35; // points on the screen at once

// Words that are written with a capital but say nothing on their own.
const set = (words) => new Set(words.trim().split(/\s+/));
const STOP = set(`
  Der Die Das Den Dem Des Ein Eine Einen Einem Einer Eines Kein Keine Keinen Keinem Keiner
  Er Sie Es Wir Ihr Ich Du Man Ihn Ihm Ihnen Ihre Ihren Ihrem Ihrer Sein Seine Seinen Seinem Seiner
  Dies Diese Dieser Diesem Diesen Dieses Jede Jeder Jedem Jeden Jedes Alle Allen Aller Alles
  Manche Mancher Manchen Viele Vielen Vieler Wenige Einige Einigen Mehrere Andere Anderen Beide Beiden
  Welche Welcher Welchen Welches Solche Solchen Was Wer Wen Wem Wessen Wie Wo Woher Wohin Warum Weshalb Wozu Wann
  Und Oder Aber Denn Doch Sondern Weil Da Dass Damit Wenn Falls Obwohl Während Bevor Nachdem Sobald Solange Indem Ob Als
  Auch Nur Noch Schon Sehr So Dann Danach Davor Dabei Daher Darum Deshalb Deswegen Dadurch Dafür Dagegen Daraus
  Darauf Darin Darunter Darüber Dazu Davon Daran Hier Dort Jetzt Nun Heute Gestern Morgen Damals Früher Später
  Zuerst Zunächst Schließlich Endlich Außerdem Trotzdem Jedoch Allerdings Also Somit Folglich Zudem Ebenso Genauso
  Immer Nie Oft Meist Meistens Manchmal Selten Bald Sofort Plötzlich Zusammen Insgesamt Besonders Vor Nach Bei Beim
  Mit Ohne Von Vom Für Gegen Um Durch Über Unter Auf Aus An Am In Im Ins Zu Zum Zur Bis Seit Zwischen Neben Hinter
  Trotz Wegen Statt Innerhalb Außerhalb Nicht Nichts Niemand Jemand Etwas Selbst Einmal Zweimal Erstens Zweitens
  Ja Nein Bitte Danke Hallo Achtung Wichtig Richtig Falsch Gut Schlecht Neu Alt Klar Typisch Bekannt Möglich
  Sicher Fest Groß Klein Anders Gleich Ähnlich Toll Schön Ganz Halb Voll Leer Erst Zweite Zweiten Erste Ersten
  Beispiel Mensch Menschen Leute Person Jahr Zeit Zeitpunkt Teil Art Weise Fall Ding Sache Stück Mal Beginn Anfang Ende
  Seite Stelle Grund Möglichkeit Anzahl Menge Rolle Begriff Thema Aufgabe Frage Antwort Merke Merksatz Text Kapitel
  Abschnitt Abbildung Überschrift Lage Hilfe Ziel Name Wort Satz Punkt Unterschied Vergleich Zusammenhang Ergebnis
  Folge Ursache Bedeutung Eigenschaft Mitte Rand Richtung Unterseite Oberseite Seiten Zeichen Nacht Forderung Vorgang Versuch Tag Woche Monat Stunde Minute Sekunde Uhr Meter Zentimeter
  Kilometer Millimeter Gramm Kilogramm Tonne Liter Grad Prozent Euro Cent Hälfte Drittel Viertel Million Millionen
  Milliarde Milliarden Hundert Tausend Januar Februar März April Mai Juni Juli August September Oktober November
  Dezember Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag Herr Frau
`);
// After one of these a word at the start of a sentence is taken for a noun.
const AFTER = /^\s+(ist|sind|wird|werden|war|waren|hat|haben|besteht|bestehen|heißt|heißen)\b/;
const NOUNISH = /^.{3,}(ung|heit|keit|schaft|tion|tät|nis|ismus|chlorid)(en|e|se|n|s)?$/;
const ADJECTIVE_END = /(ig|lich|isch|sam|bar|los|end|haft)$/;
// „Französische Revolution“ is one term: such an adjective and the noun after it.
const PHRASE_ADJECTIVE = /^(\p{Lu}[\p{Ll}]{2,}(?:isch|lich|jährig)|Erst|Zweit|Dritt|Viert)(e|en|er|es|em)$/u;
// Words that look like forms of each other and are not.
const APART = set('Reise Rate Butter Mutter Messer Wasser Leiter Ruder Steuer Laster Muster Feder Ader Mauer Bauer Feier Rahmen');
const ER_PLURAL = /(kind|feld|bild|ei|glied|kleid|lied|geist|nest|brett|rind|licht)$/i;
const UMLAUT = { ä: 'a', ö: 'o', ü: 'u', Ä: 'A', Ö: 'O', Ü: 'U' };

// „Bäume“ → „Baum“: the last umlaut goes back.
function plain(word) {
  const at = Math.max(...['ä', 'ö', 'ü', 'Ä', 'Ö', 'Ü'].map((each) => word.lastIndexOf(each)));
  if (at < 0) return word;
  return word.slice(0, at) + UMLAUT[word[at]] + word.slice(at + (word[at] === 'ä' && word[at + 1] === 'u' ? 1 : 1));
}

// The forms a word could be an inflection of, the most likely first. Cautious:
// each one only counts if it occurs in the sources (or on the stop list).
function bases(word) {
  const out = [];
  const cut = (end, add = '') => (word.endsWith(end) && word.length - end.length >= 3 ? word.slice(0, -end.length) + add : '');
  const push = (form) => { if (form && form !== word) out.push(form); };
  push(cut('s'));
  push(cut('es'));
  if (/(nis|as|us)se[ns]?$/.test(word)) { push(cut('ses')); push(cut('se')); push(cut('sen')); }
  if (!APART.has(word)) push(cut('n'));
  if (/innen$/.test(word)) push(cut('nen'));
  push(cut('en'));
  if (!APART.has(word)) {
    push(cut('e'));
    for (const end of ['e', 'en', 'er', 'ern']) {
      const stem = cut(end);
      if (stem && plain(stem) !== stem) push(plain(stem));
    }
    for (const end of ['er', 'ern']) {
      const stem = cut(end);
      if (stem && ER_PLURAL.test(stem)) push(stem);
    }
  }
  push(cut('en', 'um'));
  push(cut('en', 'a'));
  push(cut('en', 'us'));
  return out;
}

// (Remembered: the same words come again and again.)
const known = new Map();
function stopped(word) {
  let is = known.get(word);
  if (is === undefined) {
    if (known.size > 20000) known.clear();
    known.set(word, is = STOP.has(word) || bases(word).some((each) => STOP.has(each) && !(word.endsWith('er') && each === word.slice(0, -2))));
  }
  return is;
}

const WORD = /[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu;

// The capitalised words of one sentence, with where they stand.
function words(sentence) {
  const out = [];
  const lead = /^(?:[\s•·*–—\-„"“»«(\[]|\d{1,2}[.)]\s|[a-z]\)\s)*/u.exec(sentence)[0].length;
  for (const match of sentence.matchAll(WORD)) {
    const word = match[0];
    const at = match.index;
    if (!/^\p{Lu}/u.test(word) || sentence[at + word.length] === '-') continue;
    if (word.length < 3 && !/^(Ei|\p{Lu}{2})$/u.test(word)) continue;
    if (/^[IVXL]+$/.test(word)) continue; // Ludwig XVI
    // (Only the last few characters are looked at, not the whole sentence.)
    const initial = at <= lead || /[:.!?]\s*[„"“»(]?\s*$/u.test(sentence.slice(Math.max(0, at - 24), at));
    // „des Königs“, „des Terrors“: this s is the genitive's.
    const genitive = /[bdfgklmnprt]s$/.test(word) && /\b[Dd]es\s+(\p{Ll}+en\s+)?$/u.test(sentence.slice(Math.max(0, at - 80), at));
    out.push({ word: genitive ? word.slice(0, -1) : word, read: word, at, initial, after: sentence.slice(at + word.length) });
  }
  return out;
}

// Text that says where a source comes from, not what it is about: web
// addresses (their „B%C3%B6lker“ would read as „B6lker“) and the fixed head and
// article list of a research report.
const about = (text) => text
  .replace(/^Diesen Bericht hat eine KI[^\n]*/u, '')
  .replace(/\n\nArtikel dazu \(Wikipedia[\s\S]*$/u, '')
  .replace(/\b(?:https?:\/\/|www\.)\S+/gu, ' ');

// Which terms the sources talk about.
//   terms   Map key → { key, forms, sources, mentions: [{ source, sentence }], score }
//   links   Map pair → { a, b, evidence: [{ source, sentence }] }
//   formOf  Map: every form seen → key (also used to read the stored state)
export function read(sources) {
  const all = []; // [{ source, sentence, found: [form] }]
  const seen = new Map(); // word → { middle, initial, told }
  const phrases = new Map(); // „Französisch Revolution“ → Set of the forms read
  for (const source of sources) {
    for (const sentence of sentences(about(source.text ?? ''))) {
      const list = words(sentence);
      const found = [];
      for (let i = 0; i < list.length; i++) {
        const { word, read: asRead, at, initial, after } = list[i];
        const adjective = PHRASE_ADJECTIVE.exec(word);
        const next = list[i + 1];
        if (adjective && next && next.at === at + asRead.length + 1 && !stopped(next.word)) {
          found.push({ phrase: adjective[1], noun: next.word, text: `${word} ${next.read}` });
          i++;
          continue;
        }
        if (stopped(word)) continue;
        const entry = seen.get(word) ?? { middle: 0, initial: 0, told: 0 };
        seen.set(word, entry);
        if (initial) {
          entry.initial++;
          if (AFTER.test(after) && !ADJECTIVE_END.test(word)) entry.told++;
        } else entry.middle++;
        found.push(asRead === word ? word : { word, text: asRead });
      }
      all.push({ source: source.id, sentence, found });
    }
  }

  // Which form each word belongs to.
  const parent = new Map();
  for (const word of seen.keys()) {
    const base = bases(word).find((each) => seen.has(each));
    if (base) parent.set(word, base);
  }
  const root = (word) => {
    const walked = new Set();
    while (parent.has(word) && !walked.has(word)) { walked.add(word); word = parent.get(word); }
    return word;
  };
  const groups = new Map();
  for (const word of seen.keys()) {
    const key = root(word);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(word);
  }
  const formOf = new Map();
  for (const [key, forms] of groups) {
    // A word only ever seen at the start of a sentence may be a verb.
    const noun = forms.some((each) => seen.get(each).middle || seen.get(each).told || NOUNISH.test(each));
    if (noun) for (const form of forms) formOf.set(form, key);
  }
  // Phrases: one key per adjective and noun, shown as the shortest form read.
  const nouns = new Set(all.flatMap(({ found }) => found.filter((hit) => hit.phrase).map((hit) => hit.noun)));
  const nounKey = (noun) => formOf.get(noun) ?? formOf.get(bases(noun).find((each) => formOf.has(each) || nouns.has(each))) ?? bases(noun).find((each) => nouns.has(each)) ?? noun;
  const phraseKey = (hit) => `${hit.phrase} ${nounKey(hit.noun)}`;
  for (const { found } of all) {
    for (const hit of found) {
      if (!hit.phrase) continue;
      const id = phraseKey(hit);
      if (!phrases.has(id)) phrases.set(id, new Set());
      phrases.get(id).add(hit.text);
    }
  }
  for (const forms of phrases.values()) {
    const key = [...forms].sort((a, b) => a.length - b.length || a.localeCompare(b, 'de'))[0];
    for (const form of forms) formOf.set(form, key);
  }

  const terms = new Map();
  const links = new Map();
  let order = 0;
  // The same sentence of the same source counts once: one object stands for it.
  const places = new Map(); // source and sentence → { source, sentence }
  const has = new Map(); // term or link → Set of those
  const add = (owner, list, place) => {
    let set = has.get(owner);
    if (!set) has.set(owner, set = new Set());
    if (set.has(place)) return;
    set.add(place);
    list.push({ source: place.source, sentence: place.sentence });
  };
  for (const { source, sentence, found } of all) {
    const at = `${source}\u0000${sentence}`;
    let place = places.get(at);
    if (!place) places.set(at, place = { source, sentence });
    const here = new Map();
    for (const hit of found) {
      const form = typeof hit === 'string' ? hit : hit.text;
      const key = formOf.get(typeof hit === 'string' || hit.phrase ? form : hit.word);
      if (!key) continue;
      if (!here.has(key)) here.set(key, new Set());
      here.get(key).add(form);
    }
    for (const [key, forms] of here) {
      let term = terms.get(key);
      if (!term) terms.set(key, term = { key, forms: new Set(), sources: new Set(), mentions: [], order: order++ });
      for (const form of forms) term.forms.add(form);
      term.sources.add(source);
      add(term, term.mentions, place);
    }
    const keys = [...here.keys()];
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) {
        const id = pairKey(keys[i], keys[j]);
        let link = links.get(id);
        if (!link) links.set(id, link = { a: keys[i], b: keys[j], evidence: [] });
        add(link, link.evidence, place);
      }
    }
  }
  for (const term of terms.values()) term.score = term.mentions.length + 1.5 * (term.sources.size - 1);
  return { terms, links, formOf };
}

export const pairKey = (a, b) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);

// The stored state, with every term under the key it has in these sources.
export function tidy(state, formOf = new Map()) {
  const key = (term) => formOf.get(term) ?? term;
  const lines = new Map();
  for (const line of state?.lines ?? []) {
    const a = key(line.a);
    const b = key(line.b);
    if (a && b && a !== b) lines.set(pairKey(a, b), { a, b, label: line.label ?? '', source: line.source ?? null, sentence: line.sentence ?? '' });
  }
  return {
    ...state,
    lines: [...lines.values()],
    removed: [...new Set((state?.removed ?? []).map(key))],
    names: Object.fromEntries(Object.entries(state?.names ?? {}).map(([term, name]) => [key(term), name])),
    pinned: [...new Set((state?.pinned ?? []).map(key))],
  };
}

// Changes to the state: each gives a new state and leaves the old one alone.
export const withLine = (state, line) => ({ ...state, lines: [...state.lines.filter((each) => pairKey(each.a, each.b) !== pairKey(line.a, line.b)), line] });
export const withoutLine = (state, a, b) => ({ ...state, lines: state.lines.filter((each) => pairKey(each.a, each.b) !== pairKey(a, b)) });
export const withRemoved = (state, term, gone) => ({ ...state, removed: gone ? [...new Set([...state.removed, term])] : state.removed.filter((each) => each !== term) });
export const withPinned = (state, term, pinned) => ({ ...state, pinned: pinned ? [...new Set([...state.pinned, term])] : state.pinned.filter((each) => each !== term) });
export function withName(state, term, name) {
  const names = { ...state.names };
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (clean && clean !== term) names[term] = clean;
  else delete names[term];
  return { ...state, names };
}

// What the net shows under a filter. off = Set of switched-off source ids.
//   all    every term that passes the filter, the most important first
//   shown  at most `limit` of them: pinned and drawn-on ones always come first
//   edges  [{ a, b, evidence, own }] between the shown terms
export function view(model, state, { off = new Set(), onlyMine = false, limit = LIMIT } = {}) {
  const gone = new Set(state.removed);
  const lines = state.lines.filter((line) => !gone.has(line.a) && !gone.has(line.b));
  const drawn = new Set(lines.flatMap((line) => [line.a, line.b]));
  const pinned = new Set(state.pinned);
  const list = [...model.terms.values()];
  // A line stays even if its source text no longer has the word.
  for (const key of drawn) if (!model.terms.has(key)) list.push({ key, forms: new Set([key]), sources: new Set(), mentions: [], order: 1e9, score: 0 });
  const passes = (term) => !gone.has(term.key)
    && (!term.sources.size || [...term.sources].some((id) => !off.has(id)))
    && (!onlyMine || drawn.has(term.key));
  const degree = new Map();
  for (const link of model.links.values()) for (const key of [link.a, link.b]) degree.set(key, (degree.get(key) ?? 0) + 1);
  const first = (term) => (pinned.has(term.key) ? 2 : drawn.has(term.key) ? 1 : 0);
  const all = list.filter(passes).sort((a, b) => first(b) - first(a) || b.score - a.score
    || (degree.get(b.key) ?? 0) - (degree.get(a.key) ?? 0) || a.order - b.order);
  const shown = all.slice(0, Math.max(limit, all.filter((term) => first(term)).length)).map((term) => term.key);
  return { all, shown, edges: edgesAmong(model, state, new Set(shown), { off, onlyMine }) };
}

// The lines between a set of terms: from the sentences, and the learner's own.
export function edgesAmong(model, state, keys, { off = new Set(), onlyMine = false } = {}) {
  const edges = new Map();
  if (!onlyMine) {
    for (const [id, link] of model.links) {
      if (!keys.has(link.a) || !keys.has(link.b)) continue;
      const evidence = off.size ? link.evidence.filter((each) => !off.has(each.source)) : link.evidence;
      if (evidence.length) edges.set(id, { a: link.a, b: link.b, evidence, own: null });
    }
  }
  for (const line of state.lines) {
    if (!keys.has(line.a) || !keys.has(line.b)) continue;
    const id = pairKey(line.a, line.b);
    edges.set(id, { a: line.a, b: line.b, evidence: edges.get(id)?.evidence ?? [], own: line });
  }
  return [...edges.values()];
}

// Who hangs on whom: Map term → [{ other, edge }].
export function adjacency(edges) {
  const next = new Map();
  for (const edge of edges) {
    const { a, b } = edge;
    if (!next.has(a)) next.set(a, []);
    if (!next.has(b)) next.set(b, []);
    next.get(a).push({ other: b, edge });
    next.get(b).push({ other: a, edge });
  }
  return next;
}

// Who is at most `depth` steps from a term: Map key → steps (the term: 0).
// Takes the edges, or their adjacency() if that is made already.
export function near(edges, start, depth = 1) {
  const next = edges instanceof Map ? edges : adjacency(edges);
  const steps = new Map([[start, 0]]);
  let front = [start];
  for (let step = 1; step <= depth; step++) {
    const found = [];
    for (const key of front) {
      for (const { other } of next.get(key) ?? []) {
        if (!steps.has(other)) { steps.set(other, step); found.push(other); }
      }
    }
    front = found;
  }
  return steps;
}

export const radius = (degree) => Math.min(15, 4 + 1.9 * Math.sqrt(degree));

// The forces. Runs to rest once; nothing keeps calculating afterwards.
//   nodes [{ r, w (of the name), x?, y?, fixed? }], edges [[i, j, own]],
//   area { left, right, top, bottom }
// Returns the resting places and a few pictures of the way there.
export function arrange(nodes, edges, area, { seed = 7, steps = 360, pictures = 36 } = {}) {
  let random = seed;
  const next = () => (random = (random * 16807) % 2147483647) / 2147483647;
  const width = Math.max(120, area.right - area.left);
  const height = Math.max(120, area.bottom - area.top);
  const cx = area.left + width / 2;
  const cy = area.top + height / 2;
  const ideal = Math.sqrt((width * height) / Math.max(4, nodes.length)) * 0.82;
  // Pull to the middle that just balances the points pushing each other off:
  // together they fill the area as an oval and do not crowd its edges.
  const pull = (half) => (Math.max(4, nodes.length) * ideal * ideal) / (half * half);
  const gx = pull(width * 0.66);
  const gy = pull(height * 0.5);
  const known = nodes.filter((node) => node.x !== undefined).length;
  // Flat arrays, made once: this runs thousands of times over every pair.
  const n = nodes.length;
  const X = new Float64Array(n), Y = new Float64Array(n), PX = new Float64Array(n), PY = new Float64Array(n);
  nodes.forEach((node, i) => {
    X[i] = node.x !== undefined ? node.x : cx + (next() - 0.5) * width * 0.5;
    Y[i] = node.x !== undefined ? node.y : cy + (next() - 0.5) * height * 0.5;
  });
  const fixed = nodes.map((node) => Boolean(node.fixed));
  const degree = nodes.map(() => 0);
  for (const [i, j] of edges) { degree[i]++; degree[j]++; }
  const springs = edges.map(([i, j, own]) => [i, j, (own ? 5 : 2.6) / Math.sqrt(Math.max(1, Math.min(degree[i], degree[j])))]);
  const low = nodes.map((node) => area.left + Math.max(node.r, node.w / 2));
  const high = nodes.map((node) => area.right - Math.max(node.r, node.w / 2));
  const over = nodes.map((node) => area.top + node.r + 2);
  const under = nodes.map((node) => area.bottom - node.r - 17);
  const inside = (i) => {
    X[i] = Math.min(high[i], Math.max(low[i], X[i]));
    Y[i] = Math.min(under[i], Math.max(over[i], Y[i]));
  };
  const picture = () => Array.from({ length: n }, (_, i) => [X[i], Y[i]]);
  const trail = [picture()];
  // A picture that is mostly there already only settles a little.
  const calm = known > n * 0.6 ? 0.25 : 1;
  const square = ideal * ideal;
  for (let step = 0; step < steps; step++) {
    const heat = Math.max(0.6, ideal * 0.35 * calm * (1 - step / (steps * 0.85)));
    PX.fill(0);
    PY.fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = X[j] - X[i] || next() - 0.5;
        const dy = Y[j] - Y[i] || next() - 0.5;
        const d = dx * dx + dy * dy;
        const f = square / (d > 120 ? d : 120);
        PX[i] -= dx * f; PY[i] -= dy * f; PX[j] += dx * f; PY[j] += dy * f;
      }
    }
    for (let e = 0; e < springs.length; e++) {
      const [i, j, strength] = springs[e];
      const dx = X[j] - X[i];
      const dy = Y[j] - Y[i];
      const f = (strength * ((Math.sqrt(dx * dx + dy * dy) || 1) / ideal)) * 0.5;
      PX[i] += dx * f; PY[i] += dy * f; PX[j] -= dx * f; PY[j] -= dy * f;
    }
    for (let i = 0; i < n; i++) {
      if (fixed[i]) continue;
      const x = PX[i] + (cx - X[i]) * gx;
      const y = PY[i] + (cy - Y[i]) * gy;
      const length = Math.sqrt(x * x + y * y) || 1;
      const go = Math.min(length * 0.12, heat) / length;
      X[i] += x * go;
      Y[i] += y * go;
      inside(i);
    }
    // In the second half every point and its name get a place of their own.
    if (step > steps * 0.4) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = nodes[i], b = nodes[j];
          if (fixed[i] && fixed[j]) continue;
          const dx = X[j] - X[i];
          const dy = Y[j] - Y[i];
          const ox = (a.w + b.w) / 2 + 4 - Math.abs(dx);
          if (ox <= 0) continue;
          const oy = a.r + b.r + 19 - Math.abs(dy);
          if (oy <= 0) continue;
          const axis = ox / 2.4 < oy ? X : Y;
          const by = ((axis === Y ? dy : dx) < 0 ? -1 : 1) * (axis === Y ? oy : ox) * 0.3;
          if (!fixed[i]) axis[i] -= by * (fixed[j] ? 2 : 1);
          if (!fixed[j]) axis[j] += by * (fixed[i] ? 2 : 1);
        }
      }
      for (let i = 0; i < n; i++) if (!fixed[i]) inside(i);
    }
    if (step % Math.ceil(steps / pictures) === 0) trail.push(picture());
  }
  trail.push(picture());
  return { places: picture(), trail };
}

// Where each name goes so that nothing covers anything; the rest are left out.
//   items [{ x, y, r, w, size?, bounds? }] most important first; returns for each
//   { x, y, anchor } or null. Circles of all items are kept free. An item may
//   bring bounds of its own.
export function placeNames(items, bounds) {
  const taken = items.map((item, i) => ({ x0: item.x - item.r, x1: item.x + item.r, y0: item.y - item.r, y1: item.y + item.r, i }));
  const free = (box, i) => taken.every((each) => each.i === i || box.x1 < each.x0 || box.x0 > each.x1 || box.y1 < each.y0 || box.y0 > each.y1);
  return items.map((item, i) => {
    if (item.w === 0) return null;
    const { x, y, r, w, size = 12 } = item;
    const room = item.bounds ?? bounds;
    const spots = [[x, y + r + size - 1, 'middle'], [x, y - r - 5, 'middle'], [x + r + 4, y + 4, 'start'], [x - r - 4, y + 4, 'end']];
    for (const [sx, sy, anchor] of spots) {
      const x0 = anchor === 'middle' ? sx - w / 2 : anchor === 'start' ? sx : sx - w;
      const box = { x0: x0 - 2, x1: x0 + w + 2, y0: sy - size + 2, y1: sy + 3, i: -1 };
      if (box.x0 < room.left || box.x1 > room.right || box.y0 < room.top || box.y1 > room.bottom || !free(box, i)) continue;
      taken.push(box);
      return { x: sx, y: sy, anchor };
    }
    return null;
  });
}
