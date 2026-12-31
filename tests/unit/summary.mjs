// The summaries the phone has a model write: of what the PC's screenshots
// showed, and of finished rooms. Real phone store, real PC book, the real job
// runner; only the model is a stand-in.
const store = await import(new URL('../../chatbot/logbook/store.js', import.meta.url));
const sync = await import(new URL('../../chatbot/logbook/sync.js', import.meta.url));
const summary = await import(new URL('../../chatbot/logbook/summary.js', import.meta.url));
const { createWriter, QUIET, WAIT } = await import(new URL('../../chatbot/logbook/writer.js', import.meta.url));
const pc = await import(new URL('../../pc/src/book.js', import.meta.url));

let failed = 0;
const same = (name, got, expected) => {
  if (JSON.stringify(got) !== JSON.stringify(expected)) { failed++; console.log('FAIL', name, '→', JSON.stringify(got), '≠', JSON.stringify(expected)); }
};
const ok = (name, value, detail = '') => { if (!value) { failed++; console.log('FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail)); } };
console.error = () => {}; // the writer reports failed requests

const wire = (value) => JSON.parse(JSON.stringify(value));
const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};

// ------------------------------------------------------------- the pieces

{
  const values = [
    { day: '2026-12-29', learned: [{ text: 'Mein Satz.', ai: false }, { text: 'Von der KI.', ai: true }], raw: 'nmap -sV 10.0.0.1', of: 'b' },
    { day: '2026-12-28', learned: [], raw: '', of: 'a' },
  ];
  const texts = new Map([['a', 'erste Zeile\n$ ls -la\n$ ls -la'], ['b', '$ ls -la\nzweiter Tag']]);
  const one = summary.pieces(values, texts, { chunk: 1000, chunks: 4 });
  same('oldest first, each line once, the model’s lines not fed back', one.read, ['erste Zeile\n$ ls -la\nMein Satz.\nnmap -sV 10.0.0.1\nzweiter Tag']);
  same('nothing left out', one.left, 0);
  const listing = ['$ cat access.log', ...Array.from({ length: 50 }, (_, i) => `10.0.0.${i} GET /index.html 200`), '$ grep secret access.log'].join('\n');
  const short = summary.pieces([{ day: 'x', raw: listing }], new Map(), { chunk: 4000, chunks: 2 }).read[0].split('\n');
  same('rows of output alike are cut short, what was typed stays', [short.length, short[4], short.at(-1)], [6, '(… weitere ähnliche Zeilen)', '$ grep secret access.log']);
  // (Each line a command, so that none counts as a row of output alike.)
  const long = Array.from({ length: 400 }, (_, i) => `$ cat Zeile ${i} ${'x'.repeat(33)}`).join('\n');
  const many = summary.pieces([{ day: '2026-12-29', of: 'l' }], new Map([['l', long]]), { chunk: 1000, chunks: 30 });
  ok('a long room is cut into pieces that fit', many.read.length > 15 && many.read.every((each) => each.length <= 1000) && many.read.join('\n') === long && many.left === 0, many.read.length);
  const cut = summary.pieces([{ day: '2026-12-29', of: 'l' }], new Map([['l', long]]), { chunk: 1000, chunks: 4 });
  ok('with too many, some are left out, and it says how much', cut.read.length === 4 && cut.read[0].startsWith('$ cat Zeile 0 ') && cut.read.at(-1).includes('Zeile 399 ') && cut.left > 60 && cut.left < 95, [cut.read.length, cut.left]);
  ok('a line longer than a piece is split', summary.pieces([{ day: 'x', raw: 'y'.repeat(2500) }], new Map(), { chunk: 1000, chunks: 9 }).read.length === 3);
  ok('the online model gets larger pieces', summary.pieces([{ day: '2026-12-29', of: 'l' }], new Map([['l', long]]), summary.SIZES.online).read.length === 1);

  same('the last answer is read', summary.parseWhole('[happy] **WORUM:** Es ging um Ports.\nUnd um nmap.\n\nGELERNT:\n- Eins\n* Zwei\n- keine'), { about: 'Es ging um Ports. Und um nmap.', learned: ['Eins', 'Zwei'] });
  same('without the form nothing is made up', summary.parseWhole('Klar! Hier ist deine Zusammenfassung.'), { about: '', learned: [] });
  same('a piece’s points', summary.parsePart('Hier:\n- a\n2) b\nNICHTS'), ['a', 'b']);
  same('nothing', summary.parsePart('NICHTS'), []);

  const material = 'root@box:~# nmap -sV 10.10.1.5\nPORT 22/tcp open ssh\ncat /etc/passwd';
  ok('what the material names may be said', summary.grounded('Mit nmap fand ich SSH auf Port 22 und las /etc/passwd.', material));
  ok('a tool that is not there may not', !summary.grounded('Mit hydra errät man Passwörter.', material));
  ok('nor a number, an address or an abbreviation', !summary.grounded('Auf Port 3389 läuft etwas.', material) && !summary.grounded('Der Server nutzt SMB.', material) && !summary.grounded('Ich las /etc/shadow.', material));
  ok('a slash between German words is no path', summary.grounded('Das Erstellen/Bearbeiten von Dateien und/oder Ordnern.', 'touch a'));
  ok('another name for the same thing is no invention', summary.grounded('Mit Netcat gelang eine RCE.', '$ nc -lvnp 4444\nRemote Code Execution'));
  ok('German words that are also commands are German', summary.grounded('Man kann mehr über den Host lernen, und das IT-Team hilft.', material));

  const commands = summary.importantCommands([{ commands: [{ name: 'cd', flags: [] }, { name: 'nmap', flags: ['-sV', '-zz'] }, { name: 'rustscan', flags: [] }] }, { commands: [{ name: 'nmap', flags: ['-sC'] }, { name: 'ssh', flags: [] }] }]);
  same('commands from what was recognised, everyday ones left out', commands.map((each) => each.name), ['nmap', 'rustscan', 'ssh']);
  ok('explained by the dictionary only', commands[0].what.includes('Scannt') && commands[1].what === '' && commands[0].flags.every((each) => each.meaning) && !commands[0].flags.some((each) => each.flag === '-zz'), commands);
}

// --------------------------------------------------- phone, PC and the model

let now = new Date(2026, 11, 30, 10, 0).getTime();
const tick = () => (now += 1000);

function world() {
  const storage = memory();
  const phone = store.createStore(storage, tick);
  const w = { storage, phone, book: pc.emptyBook(), asked: [], online: false, free: true, reachable: true, allowed: true, fails: 0, during: null, fetched: [] };
  w.pc = (change) => { change(w.book); pc.stamp(w.book, tick()); w.book = pc.cleanBook(wire(w.book)); };
  w.shot = (room, text, names = []) => w.pc((book) => { book.room = room; pc.file(book, { found: { room: '', text, commands: names.map((name) => ({ name })) }, hash: `${text.length}-${now}`, name: 'b.png', date: tick() }); });
  w.sync = (want) => {
    if (!w.reachable) return null;
    const sent = w.phone.outgoing();
    const answer = wire(pc.syncWith(w.book, wire(sent.records), tick(), want));
    w.book = pc.cleanBook(wire(w.book));
    const result = w.phone.receive(answer.records, sent.records);
    ok('the sync goes through', result.ok, result.error);
    return answer.records;
  };
  w.writer = createWriter({
    store: () => w.phone,
    free: () => w.free,
    online: () => w.online,
    allowed: () => w.allowed,
    clock: () => now,
    schedule: () => 0, // the test calls run() itself
    fetch: async (keys) => {
      w.fetched.push(keys);
      const records = w.sync(keys);
      return records && new Map(records.filter((each) => each.text).map((each) => [each.k, { of: each.v.of, text: each.text, cut: each.cut }]));
    },
    async *ask(system, text) {
      w.asked.push({ system, text });
      w.during?.();
      if (w.fails) { w.fails -= 1; throw new Error('offline'); }
      if (text.startsWith('TEIL ')) yield `- Teil über nmap und Ports.\n- Mit metasploit greift man an.`;
      else if (system.includes('WORUM:')) yield 'WORUM:\nEs ging um Ports.\nGELERNT:\n- nmap zeigt offene Ports.\n- Mit metasploit greift man an.';
      else yield 'GELERNT:\n- nmap zeigt offene Ports.\nWISSEN:\nPort: Eine Tür eines Rechners.\nERKLÄRT:\nrustscan = Sucht schnell nach Ports.';
    },
  });
  // Until nothing more happens.
  w.write = async () => {
    for (let i = 0; i < 20; i += 1) {
      const before = w.asked.length;
      await w.writer.run();
      if (w.asked.length === before) return;
    }
  };
  w.entry = (room) => w.phone.entries().find((each) => each.room === room);
  w.pcEntry = (room) => pc.entries(w.book).find((each) => each.room === room);
  return w;
}

// A PC entry gets the phone's points, cards and explanations.
{
  const w = world();
  w.shot('Nmap', 'root@box:~# nmap -sV 10.10.1.5\nroot@box:~# rustscan -a 10.10.1.5', ['nmap', 'rustscan']);
  w.pc((book) => pc.setNote(book, pc.dayOf(now), 'Nmap', 'Meine eigenen Worte.\n\n- und eine Liste'));
  const noteBefore = JSON.stringify(w.book.notes);
  w.sync();
  ok('the entry knows there is screenshot text, but does not carry it', w.entry('Nmap').of && !JSON.stringify(w.entry('Nmap')).includes('10.10.1.5 '), w.entry('Nmap'));
  await w.write();
  same('one request, with the phone entry’s prompt', [w.asked.length, w.asked[0].system.includes('NOTIZEN') || w.asked[0].system.includes('Logbuch'), w.asked[0].text.includes('ERKLÄRE: rustscan'), w.asked[0].text.includes('nmap -sV 10.10.1.5')], [1, true, true, true]);
  same('points, apart from the person’s', [w.entry('Nmap').auto.points, w.entry('Nmap').learned.map((each) => each.text)], [['nmap zeigt offene Ports.'], ['Meine eigenen Worte.', 'und eine Liste']]);
  same('a card', store.conceptsOf(w.phone.entries()).map((each) => [each.title, each.ai]), [['Port', true]]);
  same('the unknown command is explained', w.entry('Nmap').commands.find((each) => each.name === 'rustscan').ai, 'Sucht schnell nach Ports.');
  w.sync();
  same('it is on the PC', [w.pcEntry('Nmap').auto?.points, w.pcEntry('Nmap').commands.find((each) => each.name === 'rustscan').ai], [['nmap zeigt offene Ports.'], 'Sucht schnell nach Ports.']);
  same('the note is untouched', JSON.stringify(w.book.notes), noteBefore);
  same('the note is not the model’s', w.pcEntry('Nmap').learned.map((each) => each.ai), [false, false]);
  same('both agree', w.phone.outgoing().sum, pc.sumOf(w.book, tick()));
  same('who wrote it is kept', w.pcEntry('Nmap').auto.by, 'phone');

  await w.write();
  same('unchanged text is not done again', w.asked.length, 1);
  w.pc((book) => pc.setNote(book, pc.dayOf(now), 'Nmap', 'Neue eigene Worte.'));
  w.sync();
  await w.write();
  same('nor for new notes', w.asked.length, 1);

  w.shot('Nmap', 'root@box:~# nmap -p- 10.10.1.5', ['nmap']);
  w.sync();
  same('the old summary stays until the new one', w.pcEntry('Nmap').auto.points.length, 1);
  await w.write();
  same('another screenshot: wait until no more come', w.asked.length, 1);
  now += QUIET;
  w.online = true;
  await w.write();
  w.sync();
  same('then the AI part again', [w.asked.length, w.pcEntry('Nmap').auto.by, w.asked[1].text.includes('nmap -p-')], [2, 'online', true]);

  // The room's last picture goes: what was written from pictures goes too.
  w.pc((book) => { for (const shot of [...book.shots]) pc.removeShot(book, shot.id); });
  w.sync();
  same('no summary without pictures', [w.pcEntry('Nmap').auto, w.entry('Nmap').auto], [undefined, undefined]);
}

// Only when it may, one at a time, and never in a loop.
{
  const w = world();
  w.shot('A', '$ ls -la', ['ls']);
  w.shot('B', '$ id', ['id']);
  w.sync();
  w.allowed = false;
  await w.write();
  w.allowed = true;
  w.free = false;
  await w.write();
  same('not for a child, not while something else is generated', [w.asked.length, w.fetched.length], [0, 0]);
  w.free = true;
  await w.writer.run();
  same('one at a time', w.asked.length, 1);

  w.during = () => { w.free = false; w.during = null; };
  const other = async () => { await w.writer.run(); w.free = true; };
  await other();
  await w.write();
  ok('interrupted is not failed: it is done afterwards', w.entry('A').auto && w.entry('B').auto, w.phone.entries());

  w.shot('C', '$ pwd', ['pwd']);
  w.sync();
  w.fails = 99;
  const before = w.asked.length;
  await w.write();
  await w.write();
  same('a failed request is not repeated at once', w.asked.length - before, 1);
  now += WAIT[0];
  await w.write();
  now += WAIT[1];
  await w.write();
  now += WAIT[2];
  await w.write();
  now += 10 * WAIT[2];
  await w.write();
  same('but later, and only a few times', w.asked.length - before, 4);
  ok('nothing was recorded as written', !w.entry('C').auto);
}

// The PC is away.
{
  const w = world();
  w.shot('A', '$ ls', ['ls']);
  w.sync();
  w.reachable = false;
  await w.write();
  same('without the PC there is no text and no request', [w.asked.length, w.fetched.length > 0], [0, true]);
  w.reachable = true;
  await w.write();
  ok('later it works', w.entry('A').auto);
}

// A finished room, over days and both devices.
{
  const w = world();
  w.shot('Linux', 'root@box:~# nmap -sV 10.10.1.5\n22/tcp open ssh', ['nmap', 'ssh']);
  now += 26 * 3_600_000;
  w.phone.add({ room: 'Linux', learned: [{ text: 'Ich habe Ports gesucht.', ai: false }], commands: [{ name: 'ls', flags: ['-la'] }], concepts: [], raw: '$ ls -la\nnotiz vom handy' });
  w.sync();
  await w.write();
  w.asked.length = 0;
  w.pc((book) => pc.finishRoom(book, 'Linux', true, tick()));
  ok('the PC says it waits for the phone', pc.summaryDue(w.book, 'Linux'));
  w.sync();
  ok('the phone knows', w.phone.room('Linux')?.done);
  await w.write();
  w.sync();
  const room = pc.roomState(w.book, 'Linux');
  same('the summary is on the PC, without what the material does not carry', [room.sum.about, room.sum.learned], ['Es ging um Ports.', ['nmap zeigt offene Ports.']]);
  ok('the PC no longer waits', !pc.summaryDue(w.book, 'Linux'));
  ok('from the text of both days and both devices', ['10.10.1.5', 'notiz vom handy', 'Ich habe Ports gesucht.'].every((each) => w.asked.at(-1).text.includes(each)) && w.asked.length === 1, w.asked);
  ok('the room’s name is not told to the model', !w.asked.at(-1).text.includes('Linux') && !w.asked.at(-1).text.includes('RAUM'));
  const text = pc.toMarkdown(w.book);
  ok('the export has it, with the mark and the dictionary’s commands', text.includes('## Abgeschlossene Rooms') && text.includes('Es ging um Ports.') && text.includes('von der KI am Handy, bitte prüfen') && text.includes('`nmap` – Scannt'), text);
  ok('the phone’s export too', store.markdown(w.phone.entries(), { rooms: w.phone.rooms() }).includes('Das habe ich gelernt'));

  await w.write();
  same('not again without reason', w.asked.length, 1);
  w.pc((book) => pc.finishRoom(book, 'Linux', false, tick()));
  w.sync();
  same('reopened', w.phone.room('Linux').done, false);
  w.shot('Linux', 'root@box:~# hydra -l root', ['hydra']);
  w.sync();
  now += QUIET;
  await w.write();
  w.asked.length = 0;
  w.sync();
  same('an open room is not summarised', pc.roomState(w.book, 'Linux').sum.about, 'Es ging um Ports.');
  w.phone.finish('Linux');
  await w.write();
  w.sync();
  same('closed again: written anew, with the new text', [w.asked.length, w.asked[0].text.includes('hydra'), pc.roomState(w.book, 'Linux').done, pc.summaryDue(w.book, 'Linux')], [1, true, true, false]);
  w.shot('Linux', 'root@box:~# whoami', ['whoami']);
  w.sync();
  now += QUIET;
  await w.write();
  same('new text in a finished room: written anew', w.asked.filter((each) => each.system.includes('WORUM:')).length, 2);

  // All of the room is deleted: its summary goes with it.
  w.sync();
  w.pc((book) => { for (const entry of pc.entries(book)) pc.removeEntry(book, entry.day, entry.room); });
  w.sync();
  same('gone on both', [w.phone.entries().length, w.phone.rooms().length, Object.keys(w.book.rooms).length], [0, 0, 0]);
}

// A long room with the small model on the phone: in pieces, some left out, and it says so.
{
  const w = world();
  for (let part = 0; part < 20; part += 1) {
    w.shot('Lang', Array.from({ length: 70 }, (_, i) => `root@box:~# nmap -p ${part * 100 + i} 10.10.1.5 ${'.'.repeat(30)}`).join('\n'), ['nmap']);
  }
  w.sync();
  w.phone.finish('Lang');
  await w.writer.run();
  const parts = w.asked.filter((each) => each.text.startsWith('TEIL ')).length;
  same('pieces, then the whole', [parts, w.asked.length], [8, 9]);
  ok('each request fits the small model', w.asked.every((each) => each.system.length + each.text.length < 6000), w.asked.map((each) => each.text.length));
  const sum = w.phone.room('Lang').sum;
  ok('it says how much was left out', sum.left > 20 && sum.left < 99, sum.left);
  ok('the invented tool is nowhere', !JSON.stringify(sum).includes('metasploit') && !w.asked.at(-1).text.includes('metasploit'), sum);

  // The same room with the online model: one request.
  w.online = true;
  w.asked.length = 0;
  w.phone.finish('Lang');
  await w.writer.run();
  ok('online, a few large pieces', w.asked.length >= 1 && w.asked.length <= 4 && w.phone.room('Lang').sum.left === 0 && w.phone.room('Lang').sum.by === 'online', [w.asked.length, w.phone.room('Lang').sum]);

  // Interrupted half way: the pieces done are kept.
  w.online = false;
  w.asked.length = 0;
  w.phone.finish('Lang');
  w.during = () => { if (w.asked.length === 4) w.free = false; };
  await w.writer.run();
  w.during = null;
  w.free = true;
  await w.writer.run();
  same('goes on where it stood', w.asked.length, 9);
}

// What a model wrote brings nothing back and changes nothing of the person's.
{
  const w = world();
  w.shot('A', '$ nmap x\n$ rustscan', ['nmap', 'rustscan']);
  w.pc((book) => pc.setNote(book, pc.dayOf(now), 'A', 'Zeile eins\nZeile zwei'));
  w.sync();
  // The phone writes; meanwhile the PC takes a note line away.
  await w.write();
  w.pc((book) => pc.setNote(book, pc.dayOf(now), 'A', 'Zeile eins'));
  w.sync();
  same('a removed line stays removed', [w.entry('A').learned.map((each) => each.text), w.pcEntry('A').learned.map((each) => each.text)], [['Zeile eins'], ['Zeile eins']]);
  ok('and the summary is there', w.pcEntry('A').auto && w.entry('A').auto);
  // The phone writes; meanwhile the PC deletes the room.
  w.shot('B', '$ id', ['id']);
  w.sync();
  await w.write();
  w.pc((book) => pc.removeEntry(book, pc.dayOf(now), 'B'));
  w.sync();
  same('a deleted entry stays deleted', [w.entry('B'), w.pcEntry('B')], [undefined, undefined]);
}

// Quizzes are no facts.
{
  same('left out of a piece', summary.parsePart('- Port 22 ist SSH.\n- Angreifer verteidigen (Antwort: Falsch)'), ['Port 22 ist SSH.']);
  same('and of the summary', summary.parseWhole('WORUM:\nEs ging um Ports.\nGELERNT:\n- Port 22 ist SSH.\n- HTTP ist sicher. (Frage war falsch)').learned, ['Port 22 ist SSH.']);
}

// A room known by its address gets its name from the PC's text, with no model.
{
  const w = world();
  w.shot('defensivesecurityintro', 'TryHackMe\nDefensive Security Intro\nroot@box:~# nmap -sV 10.10.1.5', ['nmap']);
  w.sync();
  await w.write();
  same('found', Object.values(w.phone.names()).map((each) => each.name), ['Defensive Security Intro']);
  same('what is stored keeps its name', [w.entry('defensivesecurityintro')?.room, w.book.shots[0].room], ['defensivesecurityintro', 'defensivesecurityintro']);
  w.sync();
  same('both still agree', w.phone.outgoing().sum, pc.sumOf(w.book, tick()));
  const fetched = w.fetched.length;
  const asked = w.asked.length;
  await w.write();
  same('not looked for again', [w.fetched.length, w.asked.length], [fetched, asked]);
  same('one request, the entry’s summary: the name needs no model', asked, 1);
}

// Hostile input from the other side.
{
  const key = sync.roomRecordKey('R');
  const clean = sync.cleanValue(key, { room: 'R', done: 'yes', mark: -1, asked: 1e400, sum: { about: 'x'.repeat(5000), learned: Array(50).fill('y'.repeat(999)), of: 'z'.repeat(99), by: '<b>', left: 500 }, extra: 1 });
  ok('a room record is cut to size', clean.sum.about.length === 600 && clean.sum.learned.length === 8 && clean.sum.of.length === 40 && clean.sum.by === 'phone' && clean.sum.left === 99 && clean.asked === 0 && !('extra' in clean), clean);
  same('a room under a wrong key is none', sync.cleanValue('r|wrong', { room: 'R' }), null);
}

// Whoever waits for the PC's text is never left waiting.
{
  let hidden = false;
  const onVisibility = [];
  globalThis.document = { get visibilityState() { return hidden ? 'hidden' : 'visible'; }, addEventListener: (_, run) => onVisibility.push(run) };
  globalThis.localStorage = memory();
  const { createPcSync } = await import(new URL('../../chatbot/logbook/pc.js', import.meta.url));
  let listener;
  const posted = [];
  const logbook = { outgoing: () => ({ records: [], sum: 's' }), same: () => ({ ok: true }), receive: () => ({ ok: true }), unpair() {} };
  const link = createPcSync({ link: { listen: (run) => { listener = run; }, post: (message) => posted.push(message) }, store: () => logbook, allowed: () => true, onData() {}, onState() {} });
  const answer = (more) => listener({ type: 'pc.synced', id: posted.filter((each) => each.type === 'pc.exchange').at(-1).id, ...more });
  const settles = (wait) => Promise.race([wait.then(String), new Promise((done) => setTimeout(() => done('hangs'), 1000))]);
  listener({ type: 'pc.state', paired: true, name: 'PC' });
  const first = link.fetch(['e|a']);
  same('the text is asked for by name', posted.at(-1).want, ['e|a']);
  hidden = true;
  onVisibility.forEach((run) => run());
  same('the app goes away: no text, no waiting', await settles(first), 'null');
  hidden = false;
  answer({ ok: true, same: true });
  link.now();
  const queued = link.fetch(['e|b']);
  answer({ ok: false, code: 'unpaired', error: 'x' });
  same('the pairing goes meanwhile: the same', await settles(queued), 'null');
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
