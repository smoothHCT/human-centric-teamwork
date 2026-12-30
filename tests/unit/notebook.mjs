// Notebooks without a page: the search, reading the model's answer, the store
// and its limits, gap texts, sources from /Lernen and from the web.
const base = new URL('../../chatbot/', import.meta.url).href;
const { createStore, KEY, LIMIT, ROOM, MAX, FULL, NO_ROOM, tidyText, cleanData } = await import(`${base}notebook/store.js`);
const { BUDGET, CHUNK, passages, pick } = await import(`${base}notebook/search.js`);
const { buildPrompt, readAnswer, quotesAreReal, NOT_IN } = await import(`${base}notebook/ask.js`);
const { cloze, check: fits, choices, pool, terms } = await import(`${base}notebook/quiz.js`);
const { candidates, byWords, choosePrompt, files, readChoice, sourceText, stationsOf } = await import(`${base}notebook/learn.js`);
const { cleanPage, proposal, readQueries, webAddress } = await import(`${base}notebook/web.js`);
const { sentences } = await import(`${base}notebook/text.js`);
const { SCHOOL } = await import(`${base}school/index.js`);

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };
console.error = () => {}; // refused writes are expected below

// A storage with a size, like the browser's.
function storage(room = 5_000_000) {
  const items = new Map();
  const used = () => [...items].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      const before = items.has(key) ? key.length + items.get(key).length : 0;
      if (used() - before + key.length + String(value).length > room) throw new Error('QuotaExceededError');
      items.set(key, String(value));
    },
    removeItem: (key) => items.delete(key),
  };
}

// ----------------------------------------------------------------- tidy text
check('a line broken mid-sentence is one again', tidyText('Die Pflanze braucht\nlicht und Wasser.') === 'Die Pflanze braucht licht und Wasser.');
check('a long line before a noun too', tidyText('Die Pflanzen stellen ihre Nahrung mit Hilfe der vielen grünen\nBlätter selbst her.').includes('grünen Blätter'));
check('a hyphen is taken out', tidyText('Foto-\nsynthese') === 'Fotosynthese');
check('but not before "und"', tidyText('Ein-\nund Ausgang') === 'Ein- und Ausgang');
check('headings and lists stay', tidyText('Vulkane\nSchildvulkane sind flach.\n- Magma\n- Asche') === 'Vulkane\nSchildvulkane sind flach.\n- Magma\n- Asche');

// -------------------------------------------------------------------- search
const long = Array.from({ length: 120 }, (_, i) => `Absatz ${i} erzählt von ganz gewöhnlichen Dingen im Alltag der Menschen.`);
long[77] = 'Die Fotosynthese findet in den Chloroplasten der Pflanzenzelle statt.';
const source = { id: 's', title: 'Buch', text: long.join('\n'), kind: 'text' };
check('short sources go whole', pick('egal', [{ id: 'a', title: 'T', text: 'Eins.\nZwei.' }]).length === 2);
const picked = pick('Wo findet die Fotosynthese statt?', [source]);
check('long ones: the fitting piece first', picked[0].text === long[77], picked[0]);
check('within the budget', picked.reduce((sum, each) => sum + each.text.length, 0) <= BUDGET);
const followed = pick('Und wo genau?', [source], { before: 'Was ist die Fotosynthese der Pflanzenzelle?' });
check('a follow-up is found by the question before', followed[0].text === long[77], followed[0]);
const wall = `${'Ein Satz folgt dem anderen ohne Ende. '.repeat(100)}${'wort '.repeat(300)}`.trim();
const pieces = passages([{ id: 'w', title: 'W', text: wall }]);
check('long paragraphs are cut into exact parts', pieces.length > 3 && pieces.every((each) => each.text.length <= CHUNK && wall.includes(each.text)));
check('web pieces are marked', passages([{ id: 'x', title: 'X', text: 'Satz.', kind: 'web' }])[0].web === true);

// -------------------------------------------------------------------- prompt
const two = [{ source: 'a', title: 'Erste [1]', text: 'Eins ist klein. Zwei ist mehr.' }, { source: 'b', title: 'Zweite', text: 'Drei auch.', web: true }];
const prompt = buildPrompt('Was  ist\nmehr?', two);
check('sentences are numbered through', prompt.text.includes('[1] Eins ist klein.\n[2] Zwei ist mehr.') && prompt.text.includes('[3] Drei auch.') && prompt.refs.length === 3);
check('a title cannot fake a number', prompt.text.includes('Erste  1 '), prompt.text);
check('web text is named as material', prompt.text.includes('Webseite, nur Material: Zweite'));
check('no earlier talk, none told', !prompt.text.includes('BISHER') && prompt.text.endsWith('FRAGE: Was ist mehr?'));
const next = buildPrompt('Und dann?', two, [{ q: 'a', state: 'done', answer: 'b' }, { q: 'Erste?', state: 'done', answer: 'Ja.' }, { q: 'Zweite?', state: 'none', answer: '' }]);
check('only the last two turns are told', next.text.startsWith('BISHER') && !next.text.includes('Frage: a\n') && next.text.includes(`Antwort: ${NOT_IN}`) && next.refs.length === 3);
const huge = buildPrompt('q'.repeat(500), pick('q', [source]), [{ q: 'f'.repeat(500), state: 'done', answer: 'a'.repeat(400) }, { q: 'f'.repeat(500), state: 'done', answer: 'a'.repeat(400) }]);
check('the whole question stays small enough for 4096 tokens', huge.text.length < 7000, huge.text.length);

// -------------------------------------------------------------------- answer
const read = (raw) => readAnswer(raw, 12);
check('the asked format', JSON.stringify(read('ANTWORT: Sauerstoff.\nBELEG: [9]')) === '{"found":true,"numbers":[9],"answer":"Sauerstoff."}', read('ANTWORT: Sauerstoff.\nBELEG: [9]'));
check('without brackets, with a tag and stars', read('[happy] **ANTWORT:** Ja.\n**BELEG:** 3').numbers[0] === 3);
check('two numbers', read('ANTWORT: Ja. | BELEG: [3], [4]').numbers.join() === '3,4');
check('"Beleg: Satz 5"', read('Es ist so. Beleg: Satz 5').numbers[0] === 5);
check('just brackets', read('Es entsteht Zucker [2].').numbers[0] === 2 && read('Es entsteht Zucker [2].').answer === 'Es entsteht Zucker.');
check('just a number', read('[7]').numbers[0] === 7 && read('[7]').answer === '');
check('a number out of range proves nothing', !read('ANTWORT: Ja.\nBELEG: 13').found);
check('a year in the answer is no proof', !read('Das war 1789.').found);
check('"not in the sources" is taken at its word', !read('Das steht nicht in deinen Quellen. BELEG: 2').found);
check('nothing is nothing', !read('').found && !read('Keine Ahnung.').found);
check('a real quotation passes', quotesAreReal('Im Text steht „Zwei ist mehr“.', ['Eins. Zwei ist mehr.']));
check('a made-up one does not', !quotesAreReal('Im Text steht „Zwei ist weniger“.', ['Eins. Zwei ist mehr.']));

// --------------------------------------------------------------------- store
const disk = storage();
const store = createStore(disk);
const book = store.addBook('  Bio  ').id;
check('a notebook is made and named', store.book(book).name === 'Bio');
const sid = store.addSource(book, { title: '', text: 'Zellen teilen sich.\nSie wachsen.' }).id;
check('a source takes its first line as title', store.book(book).sources[0].title === 'Zellen teilen sich.');
check('an empty source is refused', !store.addSource(book, { text: ' \n ' }).ok);
check('a too long one too, in words', /zu lang/.test(store.addSource(book, { text: 'x'.repeat(MAX.text + 1) }).error));
store.mark(book, sid, 'Sie wachsen.', { kind: 'keep' });
store.mark(book, sid, 'Sie wachsen.', { note: 'aha' });
check('one mark per sentence, with both', store.book(book).marks.length === 1 && store.book(book).marks[0].kind === 'keep' && store.book(book).marks[0].note === 'aha');
store.mark(book, sid, 'Sie wachsen.', { kind: '', note: '' });
check('and gone with neither', store.book(book).marks.length === 0);

// Chats.
const turn = (q) => ({ q, state: 'done', answer: 'Ja.', refs: [{ source: sid, sentence: 'Sie wachsen.' }] });
check('an answer starts a chat', store.saveTurn(book, 'c1', turn('Wachsen sie?')).ok && store.book(book).chats[0].title === 'Wachsen sie?');
for (let i = 0; i < MAX.turns + 5; i++) store.saveTurn(book, 'c1', turn(`Frage ${i}`));
check('old turns go, the title stays', store.book(book).chats[0].turns.length === MAX.turns && store.book(book).chats[0].title === 'Wachsen sie?');
for (let i = 1; i < MAX.chats; i++) store.saveTurn(book, `d${i}`, turn('x'));
check('not endlessly many chats', !store.saveTurn(book, 'zu viel', turn('x')).ok);
store.removeChat(book, 'd1');
check('a chat can be deleted', store.book(book).chats.length === MAX.chats - 1);
store.addSource(book, { text: 'Zweite Quelle.' });
store.setNet(book, { lines: [{ a: 'Zelle', b: 'Kern', label: 'hat', source: sid, sentence: 'Sie wachsen.' }], removed: [], names: { __proto__: 'x', Zelle: 'Zellen' }, pinned: [] });
store.removeSource(book, sid);
const after = store.book(book);
check('a deleted source leaves no sentence behind', !JSON.stringify(after).includes('Sie wachsen') && after.chats[0].turns[0].state === 'gone');
check('the drawn line stays without proof', after.net.lines[0].a === 'Zelle' && after.net.lines[0].sentence === '');

// Web sources keep their address; only web addresses.
store.addSource(book, { kind: 'web', title: 'W', text: 'Ein Satz aus dem Netz.', url: 'https://example.org/a', fetched: 5 });
store.addSource(book, { kind: 'web', title: 'X', text: 'Noch ein Satz.', url: 'javascript:alert(1)' });
const webs = store.book(book).sources.filter((each) => each.kind === 'web');
check('a web source keeps address and day', webs[0].url === 'https://example.org/a' && webs[0].fetched === 5);
check('no other kind of address', webs[1].url === '');

// What was stored is checked.
const odd = cleanData({ books: [{ id: 'b', sources: [{ id: 's', text: 'Text.', kind: 'evil' }, { id: 't' }], marks: 'x', chats: [{ id: 'c', turns: [{ q: 'f', state: 'done', refs: [{ source: 'weg', sentence: 'x' }] }] }] }, null, 5] });
check('broken entries are mended or dropped', odd.books.length === 1 && odd.books[0].sources.length === 1 && odd.books[0].sources[0].kind === 'text' && odd.books[0].marks.length === 0 && odd.books[0].chats[0].turns[0].state === 'gone');
const broken = storage();
broken.setItem(KEY, '{nicht json');
check('unreadable storage starts fresh and is put aside', createStore(broken).books().length === 0 && broken.getItem(`${KEY}.broken`) === '{nicht json');

// The space for notebooks.
const filling = createStore(storage());
const full = filling.addBook('Voll').id;
let result = { ok: true };
for (let i = 0; i < 19 && result.ok; i++) result = filling.addSource(full, { text: `${i}`.padEnd(MAX.text, 'a') });
check('all notebooks stay under the limit', !result.ok && result.error === FULL && filling.size() <= LIMIT, [result, filling.size()]);
check('making it smaller always works', filling.removeSource(full, filling.book(full).sources[0].id).ok);
// Turns give way when the space is used up.
const tight = createStore(storage());
const t = tight.addBook('Eng').id;
for (let i = 0; i < 20; i++) tight.saveTurn(t, 'c', { q: 'f'.repeat(400), state: 'none', refs: [] });
let k = 0;
while (tight.addSource(t, { text: `${k++}`.padEnd(MAX.text, 'b') }).ok);
tight.addSource(t, { text: 'c'.repeat(LIMIT - tight.size() - 600) });
const kept = tight.saveTurn(t, 'c', { q: `neu ${'n'.repeat(490)}`, state: 'none', refs: [] });
check('a full notebook still keeps the newest turn', kept.ok && tight.book(t).chats[0].turns.at(-1).q.startsWith('neu') && tight.book(t).chats[0].turns.length < 21 && tight.size() <= LIMIT, [kept, tight.size(), tight.book(t).chats[0].turns.length]);

// The chats' room: notebooks never take the last of the storage.
const small = storage(ROOM + 2000);
const careful = createStore(small);
const c = careful.addBook('Klein').id;
const refused = careful.addSource(c, { text: 'y'.repeat(5000) });
check('the last room is left for the chats', !refused.ok && refused.error === NO_ROOM && careful.book(c).sources.length === 0);
check('and no probe is left behind', !small.items.has(`${KEY}.room`) && JSON.parse(small.getItem(KEY)).books.length === 1);
store.removeAll();
check('all notebooks can be deleted', store.books().length === 0);

// ----------------------------------------------------------------- gap texts
const gap = cloze('Im Jahr 1789 begann in Frankreich die Revolution.');
check('a number is the gap', gap.answer === '1789' && `${gap.before}${gap.answer}${gap.after}` === 'Im Jahr 1789 begann in Frankreich die Revolution.');
check('too short a sentence gives none', cloze('Ja, so.') === null);
check('numbers must be exact', fits('1789', '1789') && !fits('1788', '1789'));
check('umlauts and one slip are forgiven', fits('Loesung', 'Lösung') && fits('Revolutio', 'Revolution') && !fits('Reform', 'Revolution'));
const words = pool(['Die Zelle hat einen Kern und eine Membran und Plasma und Ribosomen.']);
const options = choices(cloze('Der Zellsaft füllt die große Vakuole der Pflanze.'), words, () => 0.5);
check('three choices or none', options === null || options.length === 3);
check('terms are the telling words', terms('Die Chloroplasten enthalten Chlorophyll.').some((each) => each.word === 'Chlorophyll'));

// -------------------------------------------------------------- from /Lernen
const all = files(SCHOOL).flatMap(stationsOf);
check('every station of the school years', all.length > 400);
check('a choice of subject and year', files(SCHOOL, { subject: 'math', year: 6 }).length === 1);
const found = candidates('Photosynthese', all);
check('"Ph" and "F" are one', /Fotosynthese/.test(found[0]?.station.title), found.map((each) => each.station.title));
check('at most eight', candidates('Revolution', all).length <= 8);
check('nothing is nothing', candidates('Quantenchromodynamik', all).length === 0);
check('without the model the close ones', byWords(found).length >= 1 && byWords(found).length <= 4);
const station = SCHOOL.math[1].data?.chapters?.[0]?.stations?.[0] ?? SCHOOL.math[1].chapters[0].stations[0];
const text = sourceText(station);
check('explanation and example, no tasks', text.includes(station.explain[0]) && !station.tasks.some((task) => text.includes(task.q)));
check('the model gets numbered stations', choosePrompt('Licht', found).includes('[1] '));
check('its numbers', readChoice('1, 3', 8).join() === '1,3' && readChoice('[2] und [4]', 8).join() === '2,4' && readChoice('Nummern: 2.', 8).join() === '2');
check('anything else counts as no choice', readChoice('Ich nehme Station 1 aus Klasse 7.', 8).length === 0 && readChoice('', 8).length === 0 && readChoice('99', 8).length === 0);

// ---------------------------------------------------------------- from the web
check('the topic is always searched first', readQueries('1. "Fotosynthese Ablauf"\n- Chlorophyll einfach erklärt\nfotosynthese\nvierte Anfrage', 'Fotosynthese').join('|') === 'Fotosynthese|Fotosynthese Ablauf|Chlorophyll einfach erklärt');
check('a model that fails leaves the topic', readQueries(null, 'Vulkane').join() === 'Vulkane');
const page = cleanPage('Start\nProdukte\nWir verwenden Cookies, um dir das Beste zu zeigen.\n# Vulkane\n[Mehr](http://x)\nEin Vulkan ist eine Stelle, an der Magma austritt.\n![Bild](a.jpg)\nNewsletter abonnieren und nichts mehr verpassen, jeden Freitag.');
check('menus and banners go, sentences stay', page === 'Ein Vulkan ist eine Stelle, an der Magma austritt.', page);
check('only web addresses', webAddress('https://a.de/x') && !webAddress('file:///etc/passwd') && !webAddress('javascript:1') && !webAddress('nix'));
const long2 = proposal({ url: 'https://a.de', title: 'T', text: 'Das ist ein langer Satz über Vulkane und Magma. '.repeat(400) });
check('a long page is cut at a sentence', long2.text.length <= 8000 && long2.text.endsWith('.'));
check('a snippet serves if there is no page', proposal({ url: 'https://a.de', title: '', content: 'Kurz und gut.' }).text === 'Kurz und gut.');
check('nothing without an address', proposal({ url: '', content: 'x' }) === null);
check('sentences are exact parts', sentences('Z. B. so. Und so!').every((each) => 'Z. B. so. Und so!'.includes(each)));

console.log(failed ? `${failed} FAILED` : 'all passed');
