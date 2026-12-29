// The logic of the knowledge net: terms, lines, state, places and names.
import { read, tidy, view, near, arrange, placeNames, pairKey, withLine, withoutLine, withRemoved, withPinned, withName, LIMIT } from '../../chatbot/notebook/graph.js';

let failed = 0;
const check = (name, ok, extra) => { if (!ok) { failed++; console.log('FAIL', name, JSON.stringify(extra ?? '')); } };
const same = (name, got, expected) => check(name, JSON.stringify(got) === JSON.stringify(expected), got);
const terms = (text) => [...read([{ id: 'a', text }]).terms.keys()].sort((a, b) => a.localeCompare(b, 'de'));

// Which words become terms.
same('nouns, not the start of a sentence', terms('Trifft Licht auf das Lot, ändert sich die Richtung.'), ['Licht', 'Lot']);
same('no filler words', terms('Zum Beispiel sind die Menschen in diesem Jahr anders. Außerdem zählt der Teil am Ende.'), []);
same('singular and plural are one', terms('Die Linse und zwei Linsen. Ein Baum, viele Bäume, in den Wäldern der Wald.'), ['Baum', 'Linse', 'Wald']);
same('plural first in a sentence', terms('Pflanzen brauchen Licht. Jede Pflanze wächst.'), ['Licht', 'Pflanze']);
same('cautious: different words stay apart', terms('Ein Arbeiter liebt seine Arbeit, ein Bauer den Bau, die Reise führt zum Reis.'), ['Arbeit', 'Arbeiter', 'Bau', 'Bauer', 'Reis', 'Reise']);
same('the genitive of a word', terms('Er kennt die Macht des Königs und des Terrors.'), ['König', 'Macht', 'Terror']);
same('an adjective that belongs to the name', terms('Dann kam die Französische Revolution. Ziele der Französischen Revolution waren neu.').filter((each) => each.includes(' ')), ['Französische Revolution']);
same('a list number is not the start of the word', terms('1. Die Linse bündelt Licht.\n- Chloroplasten sind grün.'), ['Chloroplasten', 'Licht', 'Linse']);
same('a verb that starts a sentence is left out', terms('Steht alles bereit? Wer geht, sieht nichts.'), []);
same('empty and odd input', [terms(''), terms('123 456 !!'), [...read([{ id: 'a' }]).terms.keys()]], [[], [], []]);

// Lines: two terms in one sentence, each with that sentence exactly as written.
const sources = [
  { id: 'eins', text: 'Die Linse bündelt Licht. Das Licht trifft die Netzhaut.' },
  { id: 'zwei', text: 'Im Auge liegt die Netzhaut hinter der Linse.\nDie Linse ist klar.' },
];
const model = read(sources);
const link = model.links.get(pairKey('Licht', 'Linse'));
same('one line per pair', link.evidence, [{ source: 'eins', sentence: 'Die Linse bündelt Licht.' }]);
check('every proof is a piece of its source', [...model.links.values()].every((each) => each.evidence.every((e) => sources.find((s) => s.id === e.source).text.includes(e.sentence))));
same('a term knows its sources', [...model.terms.get('Linse').sources], ['eins', 'zwei']);
same('and its sentences', model.terms.get('Linse').mentions.length, 3);

// The stored state.
const empty = tidy(undefined, model.formOf);
same('an empty state', empty, { lines: [], removed: [], names: {}, pinned: [] });
const stored = tidy({ lines: [{ a: 'Linsen', b: 'Licht', label: 'bricht' }, { a: 'x', b: 'x', label: 'y' }], removed: [], pinned: [], extra: 1 }, read([{ id: 'a', text: 'Die Linse, zwei Linsen, das Licht.' }]).formOf);
same('stored forms are read as the term of today', [stored.lines.length, stored.lines[0].a, stored.lines[0].source, stored.lines[0].sentence, stored.extra], [1, 'Linse', null, '', 1]);
let state = withLine(empty, { a: 'Linse', b: 'Licht', label: 'bündelt', source: 'eins', sentence: 'Die Linse bündelt Licht.' });
state = withLine(state, { a: 'Licht', b: 'Linse', label: 'geht durch', source: null, sentence: '' });
same('one own line per pair, the newest', state.lines.map((l) => l.label), ['geht durch']);
same('deleted', withoutLine(state, 'Linse', 'Licht').lines, []);
same('taken out and back', [withRemoved(state, 'Auge', true).removed, withRemoved(withRemoved(state, 'Auge', true), 'Auge', false).removed], [['Auge'], []]);
same('pinned once', withPinned(withPinned(state, 'Auge', true), 'Auge', true).pinned, ['Auge']);
same('renamed, trimmed, and back', [withName(state, 'Auge', '  Das  Auge ').names, withName(withName(state, 'Auge', 'x'), 'Auge', '').names], [{ Auge: 'Das Auge' }, {}]);
same('the old state is left alone', empty.lines.length, 0);

// What is shown.
const all = view(model, state);
check('all terms and lines', all.shown.length === 4 && all.edges.some((e) => e.own) && all.edges.some((e) => !e.own), all.shown);
same('only my lines', view(model, state, { onlyMine: true }).shown.sort(), ['Licht', 'Linse']);
same('a source switched off', view(model, empty, { off: new Set(['eins']) }).shown.sort(), ['Auge', 'Linse', 'Netzhaut']);
check('its sentences are no proof then', view(model, empty, { off: new Set(['eins']) }).edges.every((e) => e.evidence.every((each) => each.source === 'zwei')));
check('a removed term takes its lines along', view(model, withRemoved(state, 'Linse', true)).edges.every((e) => e.a !== 'Linse' && e.b !== 'Linse'));
check('a drawn line outlives its source', view(read([]), state).shown.length === 2);
const many = read([{ id: 'a', text: Array.from({ length: 60 }, (_, i) => `Hier liegt die Zahl${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}ung beim Kern.`).join(' ') }]);
const capped = view(many, tidy({ pinned: ['Zahlzbung'] }, many.formOf));
check('at most 35 at once, the important ones first', capped.shown.length === LIMIT && capped.all.length > LIMIT && capped.shown.includes('Kern'), capped.shown.length);

same('neighbours by steps', [...near([{ a: 'a', b: 'b' }, { a: 'c', b: 'b' }, { a: 'c', b: 'd' }], 'a', 2)], [['a', 0], ['b', 1], ['c', 2]]);

// Places and names.
const area = { left: 0, right: 390, top: 60, bottom: 760 };
const nodes = Array.from({ length: 35 }, (_, i) => ({ r: 6, w: 60 + (i % 5) * 10 }));
const edges = Array.from({ length: 70 }, (_, i) => [i % 35, (i * 7 + 3) % 35, false]).filter(([a, b]) => a !== b);
const one = arrange(nodes, edges, area);
same('the same input, the same picture', arrange(nodes, edges, area).places, one.places);
check('all inside', one.places.every(([x, y]) => x >= 0 && x <= 390 && y >= 60 && y <= 760));
const covered = one.places.filter(([x, y], i) => one.places.some(([u, v], j) => j !== i && Math.hypot(x - u, y - v) < 12));
check('no point on another', !covered.length, covered.length);
const spread = Math.max(...one.places.map((p) => p[0])) - Math.min(...one.places.map((p) => p[0]));
check('uses the width', spread > 220, spread);
const fixed = arrange([{ r: 6, w: 40, x: 100, y: 200, fixed: true }, { r: 6, w: 40 }], [[0, 1]], area);
same('a pinned point stays', fixed.places[0], [100, 200]);

const items = Array.from({ length: 30 }, (_, i) => ({ x: 40 + (i % 6) * 45, y: 100 + Math.floor(i / 6) * 22, r: 5, w: 70 }));
const spots = placeNames(items, { left: 0, right: 390, top: 0, bottom: 800 });
const boxes = spots.map((s) => s && [s.anchor === 'middle' ? s.x - 35 : s.anchor === 'start' ? s.x : s.x - 70, s.y - 10, 70, 13]).filter(Boolean);
check('names never cover each other', boxes.every((a, i) => boxes.every((b, j) => i === j || a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1])));
check('the first ones get theirs, others are left out', spots[0] && spots.some((s) => !s), spots.filter(Boolean).length);

// Long sources stay quick.
const words = ['Licht', 'Glas', 'Zelle', 'Kraft', 'Baum', 'Stadt', 'Wasser', 'Feld', 'Winkel', 'Strom'];
const long = [1, 2, 3].map((n) => ({ id: `${n}`, text: Array.from({ length: 200 }, (_, i) => `Die ${words[i % 10]} liegt neben dem ${words[(i * n + 3) % 10]}.`).join(' ').slice(0, 8000) }));
const from = performance.now();
const big = read(long);
view(big, tidy({}, big.formOf));
check('3 × 8000 characters in under half a second', performance.now() - from < 500, performance.now() - from);

console.log(failed ? `${failed} FAILED` : 'all passed');
