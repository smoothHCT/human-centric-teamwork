// The five characters (tones of voice, without any picture), what becomes of
// stored choices, the evening message, and what counts as one's own English.
import assert from 'node:assert/strict';
import { COMMON, PRESETS, SERIOUS, findPersona } from '../../chatbot/personas.js';
import { createMemory } from '../../chatbot/memory.js';
import { SCENES, englishReplies, summary } from '../../chatbot/learn.js';
import { nextCheckIn } from '../../chatbot/friend.js';
import { mark, station } from '../../chatbot/course.js';

// Five characters, under the ids that are stored on people's devices.
assert.deepEqual(PRESETS.map(({ id }) => id), ['warm', 'cheerful', 'calm', 'witty', 'brave']);
assert.deepEqual(PRESETS.map(({ name }) => name), ['Warmherzig', 'Fröhlich', 'Hört zu', 'Frech', 'Macht Mut']);
for (const { id, about, prompt } of PRESETS) {
  assert.ok(about && prompt.startsWith('Du '), prompt); // a given name can go before it
  assert.ok(!/Computerfigur|Figur|Glimm|Pling|Moos|Pfiff|Hopp|Geste/.test(prompt), id);
}
assert.ok(/ersetzt keine Freunde/.test(COMMON) && /vermisst und erwartest niemanden/.test(COMMON));
assert.ok(/Computerprogramm/.test(COMMON) && /Computerprogramm/.test(SERIOUS) && /Keine Witze, keine Rolle/.test(SERIOUS));

// Own characters are kept; the old coach became „Macht Mut“.
assert.equal(findPersona('own-1', [{ id: 'own-1', name: 'Köchin', prompt: 'x' }]).name, 'Köchin');
assert.equal(findPersona('brave', []).id, 'brave');
assert.equal(findPersona('gone', []).id, 'warm');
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

console.log('personas ok');
