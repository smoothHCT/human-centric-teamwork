// The reply parser and what is remembered.
const root = '../../chatbot';
import assert from 'node:assert/strict';
const { readReply, newFacts } = await import(`${root}/reply.js`);
const { createMemory } = await import(`${root}/memory.js`);

// ---- replies
// (Older chats still hold tags for movements: they never show.)
let r = readReply('[happy] [winken] Hallo, Karla! [geste: daumen] Toll. [merke: Heißt Karla]');
assert.deepEqual([r.text, r.mood, r.facts], ['Hallo, Karla! Toll.', 'happy', ['Heißt Karla']]);
// However the reply is cut while streaming, no tag ever shows.
const full = '[sad] [herz] Das tut mir leid. [merke: Trauert um Hund] [erklären] Magst du erzählen?';
for (let i = 1; i <= full.length; i++) assert.ok(!/\[|merke|herz|erkl/.test(readReply(full.slice(0, i)).text), `cut at ${i}: ${readReply(full.slice(0, i)).text}`);
assert.equal(readReply('Die Liste [1, 2] bleibt.').text, 'Die Liste [1, 2] bleibt.');
assert.equal(readReply('[neutral] [suche] Wetter Berlin').query, 'Wetter Berlin');

assert.deepEqual(newFacts('Ich heiße karla.'), ['Heißt Karla']);
assert.deepEqual(newFacts('Ich heiße Karla.', ['Heißt Karla']), ['Heißt Karla']);
assert.deepEqual(newFacts('Ich bin allergisch gegen Nüsse.'), ['Allergisch gegen Nüsse']);
assert.deepEqual(newFacts('Ich wohne in Hamburg, und du?'), []);
assert.deepEqual(newFacts('Mein Hund heißt Bello. Magst du Hunde?', ['Hund heißt Bello']), ['Hund heißt Bello']);
for (const text of ['Hallo!', 'Was ist 17 mal 23?', 'Ich bin heute traurig.', 'Erzähl mir einen Witz.', 'Wie heiße ich?']) assert.deepEqual(newFacts(text, ['Unsinn']), [], text);
assert.deepEqual(newFacts('Ich mag Tee.', ['Keine Angaben']), []);

// ---- memory
const store = new Map(); let limit = Infinity;
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { if (v.length > limit) throw new Error('full'); store.set(k, v); } };
let memory = createMemory(storage);
assert.equal(memory.learn('Mag Tee'), 'Mag Tee'); assert.equal(memory.learn('mag tee.'), null); assert.equal(memory.learn('  '), null);
const chat = (t) => [{ role: 'user', content: t, text: t }, { role: 'assistant', content: 'ok' }];
for (let i = 0; i < 70; i++) { memory.startNew(); memory.keep(chat(`Chat ${i} ${'x'.repeat(50)}`), i); }
assert.equal(memory.chats().length, 60, 'old chats are dropped');
limit = 3000; memory.keep(chat('neu'), 100);
assert.ok(memory.chats().length > 1 && memory.chats().length < 60 && memory.messages()[0].text === 'neu', 'a full storage drops the oldest');
assert.deepEqual(createMemory(storage).facts(), ['Mag Tee'], 'kept after a restart');
store.set('memory', '{broken'); console.error = () => {}; assert.deepEqual(createMemory(storage).chats(), []);
assert.doesNotThrow(() => createMemory(null).keep(chat('ohne Speicher')));
console.log('replies, memory ok');
