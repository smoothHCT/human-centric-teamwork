// /Übersetzen without a phone: the figure check, the dates, the word lists and
// the history of conversations.
import assert from 'node:assert/strict';
import { numbers, dates } from '../../chatbot/translate/checks.js';
import { PACKS, createWords } from '../../chatbot/translate/words.js';
import { createHistory } from '../../chatbot/translate/history.js';

const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};

// ------------------------------------------------------------------- numbers
const same = [
  ['Mein Termin ist am 14. Mai um 10:30 Uhr.', 'Mi cita es el 14 de mayo a las 10:30.'],
  ['10:30 Uhr', '10.30'], ['10.30 Uhr', '10:30'], ['um 10:30', 'at 10.30 am'], ['10:30 Uhr', 'a las 10h30'],
  ['Um 14 Uhr', 'At 2 p.m.'], ['Um 14 Uhr', 'At 2pm'], ['Um 14 Uhr', 'A las 14:00'], ['Um 14 Uhr', 'A las 2 de la tarde'],
  ['Um 14:30 Uhr', 'At 2:30 PM'], ['At 2:00 pm', 'Um 14 Uhr'],
  ['Von 8 bis 14 Uhr', 'From 8 a.m. to 2 p.m.'], ['Von 8 bis 14 Uhr', 'De 8 a 14 h'], ['um 8 am Montag', 'at 8 on Monday'],
  ['Das kostet 1.000,50 Euro.', 'That costs €1,000.50.'], ['1.000 Euro', '1,000 euros'], ['1.000 Euro', '1000 euros'],
  ['10 000 Schritte', '10,000 steps'], ["1'000 Franken", '1,000 francs'], ['6,50 €', '€6.50'], ['12,00 Euro', '12 euros'], ['12,- Euro', '12 euros'],
  ['0,125 Liter', '0.125 litres'], ['3 Millionen Euro', '3 millones de euros'], ['1.500.000 Euro', '1,5 millones de euros'],
  ['1,5 Millionen', '1.5 million'], ['2 Tausend', '2,000'], ['50 %', '50%'],
  ['45 Euro', '٤٥ يورو'], ['45 Euro', '۴۵ یورو'], ['45 Euro', '४५ यूरो'], ['45 Euro', '৪৫ ইউরো'], ['45 Euro', '４５ユーロ'],
  ['1.234,5', '١٬٢٣٤٫٥'],
  ['14.05.2027', '14/05/2027'], ['14.05.2027', 'May 14, 2027'], ['14.05.2027', '5/14/2027'], ['14.05.27', '14 de mayo de 2027'],
  ['am 14. Mai 2027', 'on 2027-05-14'], ['14.05.', '14 May'], ['am 14. Mai', '5月14日'], ['am 14. Mai', 'el 14 de mayo'],
  ['am 3. März', 'on March 3rd'], ['am 14. Mai', '14 мая'], ['am 14. Mai', '14 maja'], ['am 1. Mai', 'el primero de mayo, el 1 de mayo'],
  ['Ich warte 5 Tage.', 'Espero cinco días.'], ['Ich warte fünf Tage.', 'I wait 5 days.'], ['21 Tage', 'twenty-one days'], ['31 Tage', 'treinta y un 31 días'],
  ['einundzwanzig Euro', '21 euros'], ['3 Tage', '三天'], ['1 Stunde', 'an hour'], ['2 Monatsmieten', 'two months of rent'],
  ['um drei Uhr', 'at 3:00'], ['um halb drei', 'at 2:30'], ['Viertel nach acht', '8:15'], ['um 12 Uhr', 'at noon'],
  ['Die Wohnung hat 80 m².', 'The flat has 80 m2.'], ['Raum 3, 2. Stock', 'Room 3, 2nd floor'],
  ['Hallo, wie geht es?', 'Hola, ¿qué tal?'], ['', ''],
  ['Ruf 030 1234567 an.', 'Call 030 1234567.'],
];
for (const [a, b] of same) {
  const result = numbers(a, b);
  assert.ok(result.ok, `false alarm: „${a}“ → „${b}“ ${JSON.stringify(result)}`);
}

const differs = [
  ['Son 45 euros, por favor.', 'Das macht 54 Euro, bitte.', ['45'], ['54']],
  ['10:30 Uhr', '10:13', ['10:30'], ['10:13']],
  ['10:30 Uhr', 'a las diez', ['10:30'], []],
  ['Um 14 Uhr', 'At 2 a.m.'],
  ['1.000 Euro', '1 euro'],
  ['1,5 Liter', '15 litres'],
  ['3 Millionen', '3 mil', ['3'], ['3']],
  ['14. Mai', '15 de mayo', ['14. Mai'].length && ['14. Mai']],
  ['14. Mai', '14 de junio'],
  ['14.05.2027', '14.05.2028'],
  ['14.05.', '14.06.'],
  ['Die Miete ist 650 Euro.', 'El alquiler es alto.', ['650'], []],
  ['Komm morgen.', 'Ven mañana a las 8.', [], ['8']],
  ['2 Tage', 'ein Tag'],
  ['٤٥', '54'],
];
for (const [a, b, missing, extra] of differs) {
  const result = numbers(a, b);
  assert.ok(!result.ok && result.has, `missed: „${a}“ → „${b}“ ${JSON.stringify(result)}`);
  if (missing && extra) assert.deepEqual([result.missing, result.extra], [missing, extra], `${a} → ${b}`);
}
assert.equal(numbers('Guten Tag', 'Buenos días').has, false);
assert.equal(numbers('um 3', 'a las 3').has, true);

// --------------------------------------------------------------------- dates
const now = new Date(2026, 11, 28, 12, 0); // 28. Dezember 2026
const found = (text, at = now) => dates(text, at).map((d) => `${d.iso}${d.time ? ` ${d.time}` : ''}`);
const cases = [
  ['Bitte bis zum 14. Mai abgeben.', ['2027-05-14']],
  ['Mein Termin ist am 14. Mai um 10:30 Uhr.', ['2027-05-14 10:30']],
  ['Am 14.05. um 10.30 Uhr.', ['2027-05-14 10:30']],
  ['am 14.5.2027', ['2027-05-14']], ['am 14. 5. um 9 Uhr', ['2027-05-14 09:00']], ['14.05.27', ['2027-05-14']],
  ['Frist: 2027-03-01', ['2027-03-01']],
  ['Um 9 Uhr am 3. Juni', ['2027-06-03 09:00']],
  ['Am 3. Juni. Um 9 Uhr ist Frühstück.', ['2027-06-03']],
  ['Montag, 3. Mai, von 8 bis 14 Uhr', ['2027-05-03 08:00']],
  ['am 3. Mai um 14 Uhr 30', ['2027-05-03 14:30']],
  ['vom 1. bis 5. Juni', ['2027-06-01', '2027-06-05']],
  ['am vierzehnten Mai', ['2027-05-14']],
  ['am 2. Jänner', ['2027-01-02']],
  ['am 30. Dez.', ['2026-12-30']], ['heute, 28. Dezember', ['2026-12-28']], ['am 27. Dezember', ['2027-12-27']],
  ['am 29. Februar', ['2028-02-29']],
  ['am 31. Februar', []], ['am 30.02.', []], ['am 31.04.2027', []], ['am 45. Mai', []], ['am 14.13.2027', []],
  ['Ihr Schreiben vom 3. März 2024', []],
  ['Das kostet 14,05 Euro.', []], ['Siehe § 3.1. und Punkt 2.4. der Ordnung.', []], ['Version 1.2.3', []],
  ['Um 14.05 Uhr geht es los.', []], ['Im Mai 2027', []], ['Du hast 3 Mal angerufen.', []], ['', []],
];
for (const [text, expected] of cases) assert.deepEqual(found(text), expected, text);
assert.equal(dates('bis 14. Mai', now)[0].label, '14. Mai');
assert.equal(dates('bis 3. März 2028', now)[0].label, '3. März 2028');
assert.deepEqual(found('am 14. Mai', new Date(2027, 4, 14, 23, 0)), ['2027-05-14']);
assert.deepEqual(found('am 14. Mai', new Date(2027, 4, 15)), ['2028-05-14']);

// --------------------------------------------------------------------- words
assert.deepEqual(PACKS.map((p) => p.id), ['amt', 'arzt', 'schule', 'buero']);
for (const pack of PACKS) {
  assert.ok(pack.words.length >= 38, `${pack.id}: ${pack.words.length}`);
  for (const word of pack.words) assert.ok(word.de && word.en && word.es, JSON.stringify(word));
}
// Within a language no term stands for two things.
for (const lang of ['de', 'en', 'es']) {
  const all = PACKS.flatMap((p) => p.words.map((w) => w[lang].toLowerCase()));
  assert.deepEqual(all.filter((t, i) => all.indexOf(t) !== i), [], `twice in ${lang}`);
}

// A stand-in for Google: fixed answers, and it keeps stand-ins unless told not to.
function google(table) {
  const calls = [];
  const translate = async (texts, from, to) => {
    calls.push({ texts, from, to });
    return { from: from || 'de', texts: texts.map((t) => { assert.ok(t in table, `no answer for „${t}“`); return table[t]; }) };
  };
  return { calls, translate };
}
const one = async (words, table, text, from = 'de', to = 'es') => {
  const g = google(table);
  const result = await words.translate([text], from, to, g.translate);
  return { text: result.texts[0], used: result.used[0], calls: g.calls.length, from: result.from };
};

const store = memory();
const words = createWords(store);
assert.equal(words.activeCount(), 4);
assert.equal(words.packs()[0].count, PACKS[0].words.length);

// Google already has the word: one call, nothing changed.
let r = await one(words, { 'Der Vermieter kommt.': 'El arrendador viene.' }, 'Der Vermieter kommt.');
assert.deepEqual([r.text, r.calls, r.used], ['El arrendador viene.', 1, [{ term: 'Vermieter', target: 'arrendador', kept: true }]]);
// Google chose another one: held by a stand-in.
r = await one(words, { 'Der Hausmeister kommt.': 'El cuidador viene.', 'Der XQA kommt.': 'El XQA viene.' }, 'Der Hausmeister kommt.');
assert.deepEqual([r.text, r.calls, r.used[0].kept], ['El conserje viene.', 2, true]);
// The stand-in got lost or was doubled: the plain sentence stays, and it says so.
for (const broken of ['El viene.', 'El XQA XQA viene.', 'El xqaviene.']) {
  r = await one(words, { 'Der Hausmeister kommt.': 'El cuidador viene.', 'Der XQA kommt.': broken }, 'Der Hausmeister kommt.');
  assert.deepEqual([r.text, r.used[0].kept], ['El cuidador viene.', false], broken);
}
// A second try that changes a figure, the "not" or the question is thrown away.
for (const [text, plain, held, second] of [
  ['Der Hausmeister kommt um 10 Uhr.', 'El cuidador viene a las 10.', 'Der XQA kommt um 10 Uhr.', 'El XQA viene a las 11.'],
  ['Der Hausmeister kommt nicht.', 'El cuidador no viene.', 'Der XQA kommt nicht.', 'El XQA viene.'],
  ['Kommt der Hausmeister?', '¿Viene el cuidador?', 'Kommt der XQA?', 'Viene el XQA.'],
  ['Der Hausmeister kommt heute am Nachmittag.', 'El cuidador viene hoy por la tarde.', 'Der XQA kommt heute am Nachmittag.', 'El XQA.'],
]) {
  r = await one(words, { [text]: plain, [held]: second }, text);
  assert.deepEqual([r.text, r.used[0].kept], [plain, false], second);
}
// Whole words only, and nothing for a language the packs do not have.
r = await one(words, { 'Die Hausmeisterwohnung.': 'La portería.' }, 'Die Hausmeisterwohnung.');
assert.deepEqual([r.calls, r.used], [1, []]);
r = await one(words, { 'Der Hausmeister kommt.': 'Kapıcı geliyor.' }, 'Der Hausmeister kommt.', 'de', 'tr');
assert.equal(r.calls, 1);
// Recognised language: from '' in, the packs follow what the phone found.
r = await one(words, { 'Mein Mietvertrag.': 'Mi alquiler.', 'Mein XQA.': 'Mi XQA.' }, 'Mein Mietvertrag.', '', 'es');
assert.deepEqual([r.from, r.text], ['de', 'Mi contrato de alquiler.']);
// At the start of a sentence the word gets its capital.
r = await one(words, { 'Hausmeister gesucht.': 'Se busca cuidador.', 'XQA gesucht.': 'XQA buscado.' }, 'Hausmeister gesucht.');
assert.equal(r.text, 'Conserje buscado.');
// Switched off.
words.setPack('buero', false);
assert.equal(words.activeCount(), 3);
r = await one(words, { 'Der Hausmeister kommt.': 'El cuidador viene.' }, 'Der Hausmeister kommt.');
assert.deepEqual([r.calls, r.used], [1, []]);
words.setPack('buero', true);

// Own words go first, in both directions, but only between their two languages.
assert.equal(words.add('  ', 'x'), false);
words.add('Hausmeister', 'portero');
words.add('Dr. Weber', '');
assert.deepEqual(words.own().map((w) => [w.word, w.translation]), [['Hausmeister', 'portero'], ['Dr. Weber', 'Dr. Weber']]);
r = await one(words, { 'Der Hausmeister kommt.': 'El conserje viene.', 'Der XQA kommt.': 'El XQA viene.' }, 'Der Hausmeister kommt.');
assert.equal(r.text, 'El portero viene.');
r = await one(words, { 'El portero viene.': 'Der Pförtner kommt.', 'El XQA viene.': 'Der XQA kommt.' }, 'El portero viene.', 'es', 'de');
assert.equal(r.text, 'Der Hausmeister kommt.');
r = await one(words, { 'Der Hausmeister kommt.': 'Kapıcı geliyor.' }, 'Der Hausmeister kommt.', 'de', 'tr');
assert.equal(r.calls, 1, 'a Spanish word never goes into Turkish');
r = await one(words, { 'Dr. Weber kommt.': 'Dr. Tejedor geliyor.', 'XQA kommt.': 'XQA geliyor.' }, 'Dr. Weber kommt.', 'de', 'tr');
assert.equal(r.text, 'Dr. Weber geliyor.', 'a name holds in every language');
// Several texts: only those that need it are sent again.
const g = google({ 'Hallo.': 'Hola.', 'Der Aufzug ist kaputt.': 'El elevador está roto.', 'Der XQA ist kaputt.': 'El XQA está roto.' });
const many = await words.translate(['Hallo.', 'Der Aufzug ist kaputt.'], 'de', 'es', g.translate);
assert.deepEqual(many.texts, ['Hola.', 'El ascensor está roto.']);
assert.deepEqual(g.calls[1].texts, ['Der XQA ist kaputt.']);
assert.deepEqual(many.used[0], []);
words.remove(0);
assert.equal(createWords(store).own().length, 1, 'kept in storage');

// ------------------------------------------------------------------- history
const box = memory();
const history = createHistory(box);
const talk = history.start({ me: 'de', other: 'es' });
assert.deepEqual(history.list(), [], 'not kept before the first sentence');
assert.equal(history.add(talk.id, { who: 'other', from: 'es', to: 'de', source: 'Son 45 euros.', target: 'Das macht 54 Euro.', at: 1000 }), true);
assert.equal(history.list()[0].title, 'Das macht 54 Euro');
assert.equal(history.list()[0].count, 1);
history.setSummary(talk.id, 'Es ging um 45 Euro.');
history.rename(talk.id, 'Kasse <b>');
const page = history.html(talk.id);
assert.ok(page.includes('Kasse &lt;b&gt;') && !page.includes('<b>'), 'escaped');
assert.ok(page.includes('Zahl weicht ab: 45 / 54') && page.includes('Google Translate'));
assert.ok(history.text(talk.id).includes('→ Deutsch: Das macht 54 Euro.'));
assert.equal(createHistory(box).get(talk.id).summary, 'Es ging um 45 Euro.');
const second = history.start({ me: 'de', other: 'en' });
history.add(second.id, { who: 'me', from: 'de', to: 'en', source: 'Guten Tag, ich habe eine Frage zu meiner Anmeldung hier.', target: 'Hello.', at: 2000 });
assert.deepEqual(history.list().map((c) => c.id), [second.id, talk.id], 'newest first');
assert.equal(history.list()[0].title, 'Guten Tag, ich habe eine Frage zu …');
// A thrown away conversation stays away.
history.remove(second.id);
assert.equal(history.add(second.id, { who: 'me', from: 'de', to: 'en', source: 'Noch da?', target: 'Still there?' }), false);
assert.deepEqual(history.list().map((c) => c.id), [talk.id]);
const third = history.start({ me: 'de', other: 'en' });
history.remove(third.id);
history.add(third.id, { who: 'me', from: 'de', to: 'en', source: 'a', target: 'b' });
assert.equal(history.list().length, 1);
history.clear();
assert.equal(history.add(talk.id, { who: 'me', from: 'de', to: 'es', source: 'a', target: 'b' }), false);
assert.deepEqual(createHistory(box).list(), []);
assert.equal(history.html('nichts'), '');

console.log('translate: all passed');
