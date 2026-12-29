// Glimm and the Glimmis: who plays what, how they talk, and what counts as
// one's own English.
import assert from 'node:assert/strict';
import { FIGURES, FRIENDS, castOf, figureOf } from '../../chatbot/figures.js';
import { COMMON, PRESETS, findPersona } from '../../chatbot/personas.js';
import { createMemory } from '../../chatbot/memory.js';
import { SCENES, englishReplies, summary } from '../../chatbot/learn.js';
import { nextCheckIn } from '../../chatbot/friend.js';
import { mark, station } from '../../chatbot/course.js';

// Five friends, each with a character of the same id and name.
assert.deepEqual(FRIENDS, ['warm', 'cheerful', 'calm', 'witty', 'brave']);
assert.deepEqual(PRESETS.map(({ id }) => id), FRIENDS);
assert.deepEqual(PRESETS.map(({ name }) => name), ['Glimm', 'Pling', 'Moos', 'Pfiff', 'Hopp']);
for (const { id, name, prompt } of PRESETS) {
  assert.ok(prompt.startsWith(`Du bist ${name},`), prompt); // a given name can take its place
  assert.ok(prompt.includes('Computerfigur'), id);
  const { look, motion, greet, right, wrong, cheer } = FIGURES[id];
  assert.ok(look.form.length === 4 && look.tone.length === 4 && motion.lively > 0);
  // A wrong answer is never met with disappointment or mocking.
  const moves = wrong.map((step) => step[1]);
  assert.ok(wrong.every(([what]) => what !== 'wink') && !moves.some((move) => ['surprised', 'shrug', 'point'].includes(move)), id);
  assert.ok(greet.length && right.length && cheer.length);
}
assert.ok(/ersetzt keine Freunde/.test(COMMON) && /vermisst und erwartest niemanden/.test(COMMON));

// Every level meets each of them once.
for (const level of ['A1', 'A2', 'B1']) {
  assert.deepEqual(SCENES.filter((scene) => scene.level === level).map(({ id }) => castOf(id)).sort(), [...FRIENDS].sort(), level);
}

// Hopp has no gold at the edges: nowhere more red than blue.
const warmer = (hex) => parseInt(hex.slice(1, 3), 16) > parseInt(hex.slice(5, 7), 16);
assert.ok(!FIGURES.brave.look.rim.some(([, hex]) => warmer(hex)));
assert.ok(!FIGURES.brave.look.tone.some(warmer));

// Own characters look like Glimm; the old coach became Hopp.
assert.equal(figureOf(findPersona('own-1', [{ id: 'own-1', name: 'Köchin', prompt: 'x' }])), 'warm');
assert.equal(figureOf(findPersona('brave', [])), 'brave');
const kept = JSON.stringify({ persona: 'coach' });
assert.equal(createMemory({ getItem: () => kept, setItem() {} }).persona(), 'brave');

// The evening message comes from the app: no name, nobody speaking.
const evening = nextCheckIn([{ what: 'Test', day: '2026-12-01' }], new Date(2026, 11, 1, 9));
assert.ok(evening.text && !/(?<!\p{L})(ich|mir|mich|mein|erzähl|Glimm)(?!\p{L})|wie geht/iu.test(evening.text), evening.text);

// What counts as an English answer.
const cafe = SCENES.find(({ id }) => id === 'cafe');
assert.equal(englishReplies(['x', 'ja', 'Kaffee', 'asdf', 'Kuchen bitte', '123'], cafe), 0);
assert.equal(englishReplies(['yes', 'coffee', 'Cake, please!', 'I like it'], cafe), 3); // "yes" alone is only a nod
assert.equal(englishReplies(['yes', 'ok', 'No.', 'sure'], cafe), 0);
assert.ok(summary(cafe, ['x', 'ja']).good.includes('angesehen'));

// A sentence asked for with „Hilf mir“ is not one's own.
const [first] = cafe.phrases;
assert.ok(summary(cafe, [first.en], new Set([first.en])).good.includes('benutzt'));
assert.ok(summary(cafe, [first.en], new Set()).good.includes('mit Hilfe'));
const lessons = { stations: mark({}, 'cafe', { tried: true, aided: [first.en] }) };
assert.deepEqual(station(lessons, 'cafe').used, []);
assert.deepEqual(station(lessons, 'cafe').aided, [first.en]);

console.log('friends ok');
