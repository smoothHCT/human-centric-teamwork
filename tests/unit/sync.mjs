// The merge of the phone's logbook and the PC's: both real sides (the phone's
// store, the PC's book) talking to each other without a network.
const store = await import(new URL('../../chatbot/logbook/store.js', import.meta.url));
const sync = await import(new URL('../../chatbot/logbook/sync.js', import.meta.url));
const pc = await import(new URL('../../pc/src/book.js', import.meta.url));

let failed = 0;
const same = (name, got, expected) => {
  if (JSON.stringify(got) !== JSON.stringify(expected)) { failed++; console.log('FAIL', name, '→', JSON.stringify(got), '≠', JSON.stringify(expected)); }
};
const ok = (name, value, detail = '') => { if (!value) { failed++; console.log('FAIL', name, detail); } };

const wire = (value) => JSON.parse(JSON.stringify(value));
const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
};

let now = new Date(2026, 11, 30, 10, 0).getTime();
const tick = () => (now += 60_000);

function pair() {
  const storage = memory();
  const phone = store.createStore(storage, tick);
  const side = { storage, phone, book: pc.emptyBook() };
  side.reload = () => (side.phone = store.createStore(storage, tick));
  // The PC saves its book after every change, and notes what changed.
  side.pc = (change) => { change(side.book); pc.stamp(side.book, tick()); side.book = pc.cleanBook(wire(side.book)); };
  side.shot = (room, commands, date = tick()) => side.pc((book) => pc.file(book, { found: { room: '', text: commands.join('\n'), commands: commands.map((name) => ({ name })) }, hash: `${date}`, name: 'b.png', date: (book.room = room, date) }));
  side.note = (room, text) => side.pc((book) => pc.setNote(book, pc.dayOf(now), room, text));
  return side;
}

// One exchange. `lose`: the PC takes it in, the answer never arrives.
function exchange(side, { lose = false, meanwhile = null } = {}) {
  const sent = side.phone.outgoing();
  if (pc.sameAs(side.book, sent.sum, tick())) return side.phone.same(sent.records);
  const answer = pc.syncWith(side.book, wire(sent.records), tick());
  side.book = pc.cleanBook(wire(side.book));
  meanwhile?.();
  if (lose) return { ok: false };
  return side.phone.receive(wire(answer.records), sent.records);
}

const phoneView = (side) => side.phone.entries().map((e) => [e.room, e.learned.map((p) => p.text), e.commands.map((c) => c.name).sort()]).sort();
const pcView = (side) => pc.entries(side.book).map((e) => [e.room, e.learned.map((p) => p.text), e.commands.map((c) => c.name).sort()]).sort();
const agreed = (name, side) => {
  same(`${name}: both sides show the same`, phoneView(side), pcView(side));
  same(`${name}: same cards`, side.phone.cards().map((c) => [c.title, c.text]).sort(), side.book.cards.filter((c) => c.title || c.text).map((c) => [c.title, c.text]).sort());
  ok(`${name}: nothing left to do`, pc.sameAs(side.book, side.phone.outgoing().sum, tick()));
};

const point = (text, ai = false) => ({ text, ai });
const command = (name, flags = []) => ({ name, flags });
const entry = (room, learned = [], commands = []) => ({ room, learned: learned.map((t) => point(t)), commands: commands.map((c) => command(c)), concepts: [], raw: '' });
const byRoom = (side, room) => side.phone.entries().find((e) => sync.roomKey(e.room) === sync.roomKey(room));

// ------------------------------------------------- the phone renames a PC room
{
  const side = pair();
  side.shot('uebungsraum', ['ls', 'sudo']);
  ok('rename: first sync works', exchange(side).ok);
  const mine = byRoom(side, 'uebungsraum');
  side.phone.update(mine.id, { ...mine, room: 'Linux Grundlagen' });
  ok('rename: sync works', exchange(side).ok);
  agreed('renamed on the phone', side);
  const there = pc.entries(side.book);
  same('the screenshot moves with the room', there.map((e) => [e.room, e.shots.length]), [['Linux Grundlagen', 1]]);
  ok('and with it what it said', Boolean(there[0].of) && pc.seenText(there[0].shots).includes('sudo'));
}

// ------------------------------------------------------------- both directions
{
  const side = pair();
  side.phone.add({ room: 'Nmap Basics', learned: [point('nmap findet Ports'), point('Von der KI', true)], commands: [command('nmap', ['-sV']), { name: 'rustscan', flags: ['-a'], ai: 'Sucht Ports.', aiFlags: { '-a': 'Ziel' } }], concepts: [{ title: 'Port', text: 'Eine Tür.', ai: true }], raw: 'nmap -sV 10.0.0.1' });
  side.shot('Linux', ['ls', 'sudo']);
  side.note('Linux', 'ls zeigt Dateien.\n\n- cd wechselt den Ordner.');
  side.pc((book) => book.cards.push({ id: 'k1', title: 'SSH', text: 'Fernzugriff.', time: now }));
  ok('first sync works', exchange(side).ok);
  agreed('first', side);
  same('phone has the PC note as points', byRoom(side, 'Linux').learned.map((p) => p.text), ['ls zeigt Dateien.', 'cd wechselt den Ordner.']);
  same('PC has the phone commands', pc.entries(side.book).find((e) => e.room === 'Nmap Basics').commands.map((c) => c.name), ['nmap', 'rustscan']);
  const nmap = pc.entries(side.book).find((e) => e.room === 'Nmap Basics');
  same('the AI mark travels', nmap.learned.map((p) => p.ai), [false, true]);
  same('the AI words on an unknown command too', nmap.commands.find((c) => c.name === 'rustscan').ai, 'Sucht Ports.');
  same('raw and concepts are on the PC', [nmap.raw, nmap.concepts[0].title], ['nmap -sV 10.0.0.1', 'Port']);
  same('the PC note keeps its own formatting', side.book.notes[`${pc.dayOf(now)}|${sync.roomKey('Linux')}`].text, 'ls zeigt Dateien.\n\n- cd wechselt den Ordner.');
  const before = [side.storage.getItem('logbook'), JSON.stringify(side.book)];
  ok('a second sync changes nothing', exchange(side).ok);
  same('not a byte', [side.storage.getItem('logbook'), JSON.stringify(side.book)], before);
  side.reload();
  agreed('after a restart of the app', side);
  ok('commands are still explained from the dictionary', /Netzwerk|Ports|Rechner/i.test(store.commandsOf(side.phone.entries()).find((c) => c.name === 'nmap').what));

  // one side changes: that side wins, whole (also what was taken out)
  const id = byRoom(side, 'Linux').id;
  side.phone.update(id, { ...side.phone.get(id), learned: [point('cd wechselt den Ordner!')], commands: [command('ls')] });
  exchange(side);
  agreed('edited on the phone', side);
  same('replaced, not doubled', byRoom(side, 'Linux').learned.map((p) => p.text), ['cd wechselt den Ordner!']);
  same('the removed command is gone on the PC', pc.entries(side.book).find((e) => e.room === 'Linux').commands.map((c) => c.name), ['ls']);
  side.note('Linux', 'Nur noch das.');
  exchange(side);
  agreed('edited on the PC', side);
  same('PC wins', byRoom(side, 'Linux').learned.map((p) => p.text), ['Nur noch das.']);

  // both change: both texts stay
  side.note('Linux', 'Nur noch das.\nVom PC.');
  const linux = byRoom(side, 'Linux');
  side.phone.update(linux.id, { ...linux, learned: [...linux.learned, point('Vom Handy.')], raw: 'getippt' });
  exchange(side);
  agreed('both edited', side);
  same('both lines', byRoom(side, 'Linux').learned.map((p) => p.text).sort(), ['Nur noch das.', 'Vom Handy.', 'Vom PC.']);
  exchange(side);
  agreed('stays so', side);

  // cards: both directions, both texts
  side.phone.updateCard('k1', { title: 'SSH', text: 'Fernzugriff, Port 22.' });
  side.pc((book) => { book.cards[0].text = 'Fernzugriff, verschlüsselt.'; });
  exchange(side);
  agreed('card conflict', side);
  ok('both card texts', /Port 22/.test(side.book.cards[0].text) && /verschlüsselt/.test(side.book.cards[0].text), side.book.cards[0].text);
  side.phone.removeCard('k1');
  exchange(side);
  same('a deleted card is deleted', [side.book.cards.length, side.phone.cards().length], [0, 0]);
}

// ------------------------------------------------------------------- deletions
{
  const side = pair();
  side.phone.add(entry('A', ['a'], ['ls']));
  side.phone.add(entry('B', ['b'], ['cat']));
  side.shot('C', ['find']);
  exchange(side);
  agreed('three rooms', side);
  side.phone.remove(byRoom(side, 'A').id);
  side.pc((book) => pc.removeEntry(book, pc.dayOf(now), 'B'));
  exchange(side);
  exchange(side);
  agreed('deleted on each side', side);
  same('only C', pcView(side).map((e) => e[0]), ['C']);

  // deleted here, changed there: the change stays
  side.phone.add(entry('D', ['d'], ['ls']));
  exchange(side);
  side.phone.remove(byRoom(side, 'D').id);
  side.note('D', 'd\ndoch noch wichtig');
  exchange(side);
  agreed('PC edit beats phone deletion', side);
  ok('D is back with the new line', byRoom(side, 'D')?.learned.some((p) => p.text === 'doch noch wichtig'));
  side.pc((book) => pc.removeEntry(book, pc.dayOf(now), 'D'));
  const d = byRoom(side, 'D');
  side.phone.update(d.id, { ...d, learned: [...d.learned, point('am Handy ergänzt')] });
  exchange(side);
  agreed('phone edit beats PC deletion', side);
  ok('D stays', byRoom(side, 'D')?.learned.some((p) => p.text === 'am Handy ergänzt'));

  // taking a screenshot or a command off on the PC reaches the phone
  side.shot('E', ['nmap', 'ls']);
  exchange(side);
  side.pc((book) => pc.removeCommand(book, 'nmap'));
  exchange(side);
  same('the command is gone on the phone', byRoom(side, 'E').commands.map((c) => c.name), ['ls']);
  side.pc((book) => pc.removeShot(book, book.shots.at(-1).id));
  exchange(side);
  agreed('screenshot removed', side);
  ok('E is gone everywhere', !byRoom(side, 'E'));

  // a new name on the PC
  side.shot('nmap01', ['nmap']);
  side.note('nmap01', 'Ports');
  exchange(side);
  side.pc((book) => pc.rename(book, pc.dayOf(now), 'nmap01', 'Nmap Raum'));
  exchange(side);
  agreed('renamed', side);
  ok('one room under the new name', byRoom(side, 'Nmap Raum') && !byRoom(side, 'nmap01'));
  side.phone.update(byRoom(side, 'Nmap Raum').id, { ...byRoom(side, 'Nmap Raum'), room: 'NMAP-Raum' });
  exchange(side);
  agreed('only the spelling', side);
  ok('new spelling on the PC', pc.entries(side.book).some((e) => e.room === 'NMAP-Raum'));

  // everything deleted
  side.phone.removeAll();
  exchange(side);
  exchange(side);
  agreed('all deleted on the phone', side);
  same('nothing left', [pcView(side), phoneView(side)], [[], []]);
  side.phone.add(entry('F', ['f']));
  side.shot('G', ['ls']);
  exchange(side);
  side.pc((book) => { side.book = Object.assign(book, pc.emptyBook(), { sync: book.sync }); });
  exchange(side);
  agreed('all deleted on the PC', side);
  same('nothing left either', phoneView(side), []);
  side.phone.add(entry('F', ['f']));
  exchange(side);
  agreed('the same room can be made again', side);
  same('once', phoneView(side).length, 1);
}

// --------------------------------------------------------- lost and late answers
{
  const side = pair();
  side.phone.add(entry('A', ['alt']));
  exchange(side);
  side.note('A', 'neu vom PC');
  side.phone.add(entry('B', ['b']));
  exchange(side, { lose: true }); // the PC has B now, the phone not the new note
  exchange(side);
  agreed('a lost answer', side);
  same('the PC change is not undone', byRoom(side, 'A').learned.map((p) => p.text), ['neu vom PC']);

  side.phone.remove(byRoom(side, 'B').id);
  exchange(side, { lose: true });
  exchange(side);
  agreed('a lost answer about a deletion', side);
  ok('B stays dead', !byRoom(side, 'B'));

  side.phone.add(entry('C', ['c']));
  exchange(side, { lose: true });
  side.pc((book) => pc.removeEntry(book, pc.dayOf(now), 'C'));
  exchange(side);
  agreed('added, answer lost, deleted on the PC', side);
  ok('C stays dead', !byRoom(side, 'C'));

  // the phone changes while the answer is under way
  side.note('A', 'PC zwei');
  side.phone.add(entry('D', ['d']));
  exchange(side, { meanwhile: () => { const a = byRoom(side, 'A'); side.phone.update(a.id, { ...a, learned: [...a.learned, point('gerade getippt')] }); side.phone.remove(byRoom(side, 'D').id); } });
  ok('what was typed meanwhile is kept', byRoom(side, 'A').learned.some((p) => p.text === 'gerade getippt'));
  ok('and the PC change too', byRoom(side, 'A').learned.some((p) => p.text === 'PC zwei'));
  ok('what was deleted meanwhile stays deleted', !byRoom(side, 'D'));
  exchange(side);
  agreed('then both', side);
  ok('D gone on the PC', !pc.entries(side.book).some((e) => e.room === 'D'));

  // paired anew: nothing is lost, nothing comes back
  side.phone.add(entry('E', ['e']));
  side.shot('F', ['ls']);
  exchange(side);
  side.pc((book) => pc.removeEntry(book, pc.dayOf(now), 'F'));
  exchange(side);
  side.phone.unpair();
  side.book = pc.emptyBook(); // another PC
  side.note('G', 'nur hier');
  exchange(side);
  agreed('a new PC', side);
  same('everything from both', phoneView(side).map((e) => e[0]), ['A', 'E', 'G']);
}

// -------------------------------------------------------------------- long, full
{
  const side = pair();
  const paragraph = 'Ein langer Absatz. '.repeat(60).trim();
  side.note('Lang', `${paragraph}\nzweite Zeile`);
  exchange(side);
  same('a whole paragraph reaches the phone', byRoom(side, 'Lang').learned[0].text, paragraph);
  const e = byRoom(side, 'Lang');
  side.phone.update(e.id, { ...e, learned: [...e.learned, point('dritte')] });
  exchange(side);
  ok('and is not cut on the way back', side.book.notes[Object.keys(side.book.notes)[0]].text.includes(paragraph));

  // more than the phone can hold: all of it or none
  for (let i = 0; i < 45; i += 1) side.book.cards.push({ id: `big${i}`, title: `T${i}`, text: 'x'.repeat(19_000), time: now });
  const before = side.storage.getItem('logbook');
  const result = exchange(side);
  same('refused in words', [result.ok, result.error], [false, store.FULL]);
  same('nothing half taken in', side.storage.getItem('logbook'), before);
  ok('and the PC lost nothing', side.book.cards.length === 45);
}

// --------------------------------------------------------------- hostile input
{
  const side = pair();
  side.phone.add(entry('A', ['a']));
  const nonsense = [
    null, 1, 'x', [], {}, { k: '__proto__', v: {} }, { k: 'constructor', d: true },
    { k: 'c|__proto__', t: 1, v: { title: 'p', text: 'q' } },
    { k: 'e|2026-12-30|falsch', v: { room: 'anders', day: '2026-12-30' } },
    { k: sync.entryKey('2026-12-30', 'X'), t: 'jetzt', v: { room: 'X', day: '2026-12-30', commands: 'rm', learned: { length: 5 }, raw: 12, extra: '<script>' } },
    { k: `e|${'x'.repeat(500)}`, d: true },
  ];
  const theirs = sync.readRecords(nonsense);
  same('only what is a record remains', [...theirs.keys()], ['c|__proto__', sync.entryKey('2026-12-30', 'X')]);
  same('cleaned', Object.keys(theirs.get(sync.entryKey('2026-12-30', 'X')).v), ['room', 'day', 'learned', 'commands', 'concepts', 'raw']);
  ok('the store takes it without harm', side.phone.receive(nonsense, []).ok);
  ok('nothing polluted', ({}).title === undefined && Object.prototype.d === undefined);
  same('the entry is still there', phoneView(side).some((e) => e[0] === 'A'), true);
  ok('no list, a reason', !side.phone.receive({ records: 1 }, []).ok);
  let thrown = false;
  try { pc.syncWith(side.book, 'x'); } catch { thrown = true; }
  ok('the PC refuses it too', thrown && side.book.shots.length === 0);
  const answer = pc.syncWith(side.book, wire(nonsense), tick());
  ok('the PC takes what is sound', answer.records.length >= 2 && ({}).title === undefined);
}

// -------------------------------------------------------- anything, in any order
{
  let seed = 1;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const rooms = ['A', 'B', 'C'];
  const words = ['eins', 'zwei', 'drei', 'vier', 'fünf'];
  const names = ['ls', 'cat', 'nmap', 'find'];
  for (let run = 0; run < 150; run += 1) {
    seed = run * 977 + 13;
    const side = pair();
    const trail = [];
    for (let step = 0; step < 30; step += 1) {
      const room = rooms[random(3)];
      const mine = byRoom(side, room);
      const theirs = pc.entries(side.book).find((e) => e.room === room);
      const action = random(10);
      trail.push([action, room]);
      if (action === 0) side.phone.add(entry(room, [words[random(5)]], [names[random(4)]]));
      else if (action === 1 && mine) side.phone.remove(mine.id);
      else if (action === 2 && mine) side.phone.update(mine.id, { ...mine, learned: [point(words[random(5)])] });
      else if (action === 3) side.shot(room, [names[random(4)]]);
      else if (action === 4 && theirs) side.pc((book) => pc.removeEntry(book, theirs.day, room));
      else if (action === 5) side.note(room, words[random(5)]);
      else if (action === 6) side.pc((book) => pc.removeCommand(book, names[random(4)]));
      else if (action === 7) exchange(side, { lose: true });
      else if (action === 8) exchange(side, { meanwhile: () => side.phone.add(entry(rooms[random(3)], [words[random(5)]])) });
      else exchange(side);
    }
    exchange(side);
    exchange(side);
    const a = phoneView(side);
    const b = pcView(side);
    const sorted = (view) => JSON.stringify(view.map(([r, learned, commands]) => [r, [...learned].sort(), commands]));
    if (sorted(a) !== sorted(b) || side.phone.outgoing().sum !== pc.sumOf(side.book, tick())) {
      same(`run ${run} converges (${JSON.stringify(trail)})`, a, b);
      break;
    }
    const before = [sorted(a), sorted(b)];
    exchange(side);
    same(`run ${run} stays`, [sorted(phoneView(side)), sorted(pcView(side))], before);
  }
}

// ---------------------------------------------------------- Path and Module
// (Where rooms stand travels as records of its own.)
const thm = await import(new URL('../../chatbot/logbook/thm.js', import.meta.url));
const where = (room) => `TryHackMe | ${room}\nCyber Security 101 > Linux Fundamentals > ${room}\nRoom progress: 0%`;
const visit = (side, room, name = room.toLowerCase().replaceAll(' ', '')) => side.pc((book) => pc.file(book, { found: { room: name, text: where(room), commands: [{ name: 'ls' }], thm: thm.readThm(where(room)) }, hash: `${tick()}`, name: 'b.png', date: now }));
const placesOf = (places) => Object.values(places).map((each) => [each.room, each.path, each.module, each.no]).sort();
{
  const side = pair();
  visit(side, 'Linux Shells');
  ok('paths: sync works', exchange(side).ok);
  same('paths: the phone knows where the room stands', placesOf(side.phone.places()), [['Linux Shells', 'Cyber Security 101', 'Linux Fundamentals', 0]]);
  agreed('a room with a path', side);
  side.phone.learn({ overview: { path: 'Cyber Security 101', modules: [{ no: 2, name: 'Linux Fundamentals', rooms: ['Linux Shells', 'Linux Basics'] }] } });
  ok('paths: the phone’s overview goes over', exchange(side).ok);
  same('paths: both know the same', placesOf(side.book.places), placesOf(side.phone.places()));
  same('paths: with the number of the module', thm.moduleNo(side.book.places, 'Cyber Security 101', 'Linux Fundamentals'), 2);
  side.reload();
  same('paths: kept over a restart', placesOf(side.phone.places()), placesOf(side.book.places));
  agreed('after the overview', side);
  const before = JSON.stringify([side.book.places, side.phone.places(), side.book.shots]);
  exchange(side);
  same('paths: nothing changes without reason', JSON.stringify([side.book.places, side.phone.places(), side.book.shots]), before);
  side.book = { ...pc.emptyBook(), sync: side.book.sync };
  ok('paths: sync works after deleting all', exchange(side).ok);
  same('paths: deleted stays deleted', [side.phone.entries().length, Object.keys(side.phone.places()), Object.keys(side.book.places)], [0, [], []]);
}

// ------------------------------------------- the version before (26.0) as it was
{
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath, pathToFileURL } = await import('node:url');
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'logbuch-260-'));
  let old = null;
  try {
    // (The last commit before there were paths.)
    execFileSync('sh', ['-c', `git -C "$1" archive ba9660b chatbot pc/src | tar -x -C "$2"`, 'sh', repo, dir], { stdio: 'pipe' });
    const load = (path) => import(pathToFileURL(join(dir, path)));
    old = { store: await load('chatbot/logbook/store.js'), pc: await load('pc/src/book.js') };
  } catch (error) {
    console.log('skip: the old version is not in this checkout', error.message);
  }
  if (old) {
    // An old phone, the new PC.
    const side = pair();
    side.phone = old.store.createStore(side.storage, tick);
    visit(side, 'Linux Shells');
    side.phone.add({ room: 'Eigener Raum', learned: [point('vom alten Handy')], commands: [command('pwd')], concepts: [], raw: '' });
    ok('old phone: sync works', exchange(side).ok);
    agreed('old phone', side);
    const places = placesOf(side.book.places);
    same('old phone: the PC keeps its paths', places, [['Linux Shells', 'Cyber Security 101', 'Linux Fundamentals', 0]]);
    ok('old phone: then one word is enough', pc.sameAs(side.book, side.phone.outgoing().sum, tick()));
    const mine = side.phone.entries().find((e) => e.room === 'Eigener Raum');
    side.phone.update(mine.id, { ...mine, learned: [...mine.learned, point('noch etwas')] });
    exchange(side);
    exchange(side);
    agreed('old phone, after a change', side);
    same('old phone: a change there takes nothing away', placesOf(side.book.places), places);
    same('old phone: nothing twice', [side.phone.entries().length, pc.entries(side.book).length], [2, 2]);
    // The phone's app is updated: the paths arrive, nothing comes twice.
    side.reload();
    ok('updated phone: sync works', exchange(side).ok);
    same('updated phone: it gets the paths', placesOf(side.phone.places()), places);
    agreed('updated phone', side);
    same('updated phone: nothing twice', [side.phone.entries().length, pc.entries(side.book).length], [2, 2]);

    // The new phone, an old PC: it keeps what it knows.
    const storage = memory();
    const phone = store.createStore(storage, tick);
    phone.add({ room: 'Linux Shells', learned: [point('vom neuen Handy')], commands: [command('ls')], concepts: [], raw: where('Linux Shells') });
    phone.learn(thm.readThm(where('Linux Shells')), 'Linux Shells');
    let book = old.pc.emptyBook();
    for (let i = 0; i < 2; i += 1) {
      const sent = phone.outgoing();
      const answer = old.pc.syncWith(book, wire(sent.records), tick());
      book = old.pc.cleanBook(wire(book));
      ok('old PC: sync works', phone.receive(wire(answer.records), sent.records).ok);
    }
    same('old PC: the phone keeps its paths', Object.keys(phone.places()).length, 1);
    same('old PC: one entry on both', [phone.entries().length, old.pc.entries(book).length], [1, 1]);
  }
  rmSync(dir, { recursive: true, force: true });
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exitCode = failed ? 1 : 0;
