// Idle life, nodding and tiredness on a controlled clock, and the reply parser.
const root = '../../chatbot';
import assert from 'node:assert/strict';
const { createLife, drowsiness, greeting } = await import(`${root}/life.js`);
const { readReply, newFacts } = await import(`${root}/reply.js`);
const { createMemory } = await import(`${root}/memory.js`);

const log = [];
const avatar = new Proxy({}, { get: (_, name) => (...args) => log.push([name, ...args]) });
let now = 0, resting = true, hour = 14;
const life = createLife(avatar, { resting: () => resting, clock: () => now, hour: () => hour });
const run = (seconds) => { const done = []; for (let i = 0; i < seconds; i++) { now += 1000; const act = life.tick(); if (act) done.push([now / 1000, act]); } return done; };

assert.equal(run(11).length, 0, 'nothing in the first moments');
const day = run(600);
assert.ok(day.length >= 15 && day.length <= 50, `now and then: ${day.length} in ten minutes`);
assert.ok(day.every(([, a], i) => !i || a !== day[i - 1][1]), 'never the same twice in a row');
assert.ok(day.every(([t], i) => !i || t - day[i - 1][0] >= 14), 'with pauses');
assert.ok(!day.some(([, a]) => a === 'yawn'), 'no yawning in the afternoon');
resting = false; assert.equal(run(120).length, 0, 'not while busy'); resting = true;
hour = 23; const night = run(900).map(([, a]) => a);
assert.ok(night.includes('yawn') && !night.includes('stretch'), 'yawns at night');
assert.ok(log.some(([n, v]) => n === 'setDrowsy' && v === 1));
assert.deepEqual([21, 22, 23, 2, 5, 12].map(drowsiness), [0, 0.6, 1, 1, 0, 0]);
assert.deepEqual([7, 13, 19, 23].map(greeting), ['Guten Morgen! ☀️', 'Hallo! 👋', 'Guten Abend! 👋', 'Noch wach? 🌙']);

const nods = () => log.filter(([n]) => n === 'nod').length;
log.length = 0; now += 10000; life.typed('Das ist gut.'); life.typed('Das ist gut. Und.'); assert.equal(nods(), 1, 'one nod, not two at once');
now += 4000; life.typed('Ich erzähle dir mal etwas'); await new Promise((r) => setTimeout(r, 1100)); assert.equal(nods(), 2, 'nods when typing pauses');
now += 100; life.sent(); assert.equal(nods(), 3, 'nods when sent');
assert.ok(log.some(([n]) => n === 'stopIdle'), 'typing ends what she was doing');

// ---- replies
let r = readReply('[happy] [winken] Hallo, Karla! [geste: daumen] Toll. [merke: Heißt Karla]');
assert.deepEqual([r.text, r.mood, r.facts, r.marks], ['Hallo, Karla! Toll.', 'happy', ['Heißt Karla'], [{ at: 0, name: 'wave' }, { at: 14, name: 'thumbs' }]]);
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
console.log('life, replies, memory ok');
