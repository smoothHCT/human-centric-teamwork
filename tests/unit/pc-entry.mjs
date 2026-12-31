// „Neuer Eintrag“ on the PC, and Path → Module → Room read from what is on the
// screen: the filing and the parser, without pictures.
const pc = await import(new URL('../../pc/src/book.js', import.meta.url));
const thm = await import(new URL('../../chatbot/logbook/thm.js', import.meta.url));
const { read } = await import(new URL('../../pc/src/read.js', import.meta.url));

let failed = 0;
const same = (name, got, expected) => {
  if (JSON.stringify(got) !== JSON.stringify(expected)) { failed++; console.log('FAIL', name, '→', JSON.stringify(got), '≠', JSON.stringify(expected)); }
};
const ok = (name, value, detail = '') => { if (!value) { failed++; console.log('FAIL', name, detail); } };

const start = new Date(2026, 11, 30, 10, 0).getTime();
const minute = 60_000;
let n = 0;
// A picture taken `at` minutes after ten, with this text on it.
const shoot = (book, at, text = 'Nur ein Text ohne etwas.', more = {}) => pc.file(book, { found: read(text), hash: `h${n += 1}`, name: `${n}.png`, date: start + at * minute, ...more });

const room = (title, path = 'Cyber Security 101', module = 'Start Your Cyber Security Journey') => `TryHackMe | ${title}\ntryhackme.com/room/${title.toLowerCase().replaceAll(' ', '')}\n${path} > ${module} > ${title}\n${title}\nRoom progress: 33%\nTask 1 Introduction`;

// ------------------------------------------------------------ every picture
{
  const book = pc.emptyBook();
  pc.startEntry(book, '', start);
  const first = shoot(book, 1);
  same('a picture with nothing on it goes in', [first.shot.status, first.shot.room, first.entry.ids.length], ['filed', pc.NO_ROOM, 1]);
  shoot(book, 2, 'Task 1: Was ist das?', { heading: 'Offensive Security Intro' });
  same('a large heading names it, and the pictures before follow', pc.shotsIn(book, book.sessions[0]).map((each) => each.room), ['Offensive Security Intro', 'Offensive Security Intro']);
  shoot(book, 3, room('Search Skills'));
  same('what the screen says surely takes the place of a heading', [book.sessions[0].room, pc.shotsIn(book, book.sessions[0]).length, pc.rooms(book)], ['searchskills', 3, ['searchskills']]);
  shoot(book, 4, 'whoami');
  same('a picture without a hint stays with the room before', book.shots.at(-1).room, 'searchskills');
  shoot(book, 5, room('Linux Shells', 'Cyber Security 101', 'Linux Fundamentals'));
  same('on to the next room: the earlier ones stay', book.shots.map((each) => each.room), ['searchskills', 'searchskills', 'searchskills', 'searchskills', 'linuxshells']);
  same('the entry is in the new one', [book.sessions[0].room, book.room], ['linuxshells', 'linuxshells']);
  const places = book.places[thm.placeKey('searchskills')];
  same('where it stands is noted, with the official name', [places.room, places.path, places.module], ['Search Skills', 'Cyber Security 101', 'Start Your Cyber Security Journey']);
  same('the list shows that name', pc.entries(book).map((each) => each.room).sort().length, 2);
}

// ------------------------------------------------------------- a typed name
{
  const book = pc.emptyBook();
  pc.startEntry(book, 'Mein Abend', start, true);
  shoot(book, 1, room('Search Skills'));
  same('a name typed stays, whatever the picture shows', [book.shots[0].room, book.sessions[0].room], ['Mein Abend', 'Mein Abend']);
  same('and it is shown as typed', thm.treeOf([{ stored: 'Mein Abend', name: 'Mein Abend' }], book.places).paths[0]?.path, 'Cyber Security 101');
  same('not under the other name', book.places[thm.placeKey('Mein Abend')].room, 'Mein Abend');
}

// ------------------------------------------------------- which pictures are in
{
  const book = pc.emptyBook();
  pc.startEntry(book, 'Nmap', start);
  same('taken before it was opened: not in it', shoot(book, -5).shot.status, 'nothing');
  same('taken in the same second: in it', shoot(book, -1 / 120).shot.room, 'Nmap');
  shoot(book, 10);
  same('just under three hours later: in it', shoot(book, 189).shot.room, 'Nmap');
  same('three hours after the last one: over', shoot(book, 370).shot.status, 'nothing');
  same('and not open any more', pc.openEntry(book, start + 370 * minute), null);
  same('but open an hour after the last one', Boolean(pc.openEntry(book, start + 249 * minute)), true);
  pc.startEntry(book, 'Spät', new Date(2026, 11, 30, 23, 50).getTime());
  same('after midnight it is over', pc.file(book, { found: read('x'), hash: 'mitternacht', name: 'm.png', date: new Date(2026, 11, 31, 0, 5).getTime() }).shot.status, 'nothing');
  same('the next day it is not open', pc.openEntry(book, new Date(2026, 11, 31, 0, 5).getTime()), null);
}
{
  const book = pc.emptyBook();
  pc.startEntry(book, 'Nmap', start);
  pc.endEntry(book, start + 20 * minute);
  same('made before „Fertig“, read after: still in', shoot(book, 10).shot.room, 'Nmap');
  same('made after „Fertig“: as ever', shoot(book, 30).shot.status, 'nothing');
  same('the state is kept', pc.cleanBook(JSON.parse(JSON.stringify(book))).sessions[0].until, start + 20 * minute);
}

// ------------------------------------------------------ without an open entry
{
  const book = pc.emptyBook();
  same('nothing usable stays out', shoot(book, 1).shot.status, 'nothing');
  same('a room on the screen is taken', shoot(book, 2, room('Search Skills')).shot.room, 'searchskills');
  same('and chosen from then on', book.room, 'searchskills');
}

// ---------------------------------------------------------------- the reading
same('the address', thm.findAddress('v tryhackme.com/room/searchskills *'), 'searchskills');
{
  const seen = thm.readThm('TryHackMe | Search Skills\nCyber Security 101 > Start Your Cyber Security Journey >\nSearch Skills\nRoom progress: 33%');
  same('the pale last crumb is read from the title below', seen.crumbs, [{ path: 'Cyber Security 101', module: 'Start Your Cyber Security Journey', room: 'Search Skills' }]);
}
same('a prompt is no line of crumbs', thm.readThm('Task 2\nPS C:\\Users > dir > out.txt\n> > >').crumbs, []);
same('nor is anything on a page of something else', thm.readThm('Start > Einstellungen > System').crumbs, []);

// The overview of a path, as the recognition gives it: lines with their places.
const line = (text, x0, y0, height = 30, width = text.length * height * 0.55) => ({ text, x0, x1: x0 + width, y0, y1: y0 + height });
const map = [
  line('Cyber Security 101', 1100, 380, 48),
  line('Complete the path for a certificate of completion', 1000, 500),
  line('Module 1', 1716, 680, 25),
  line('Start Your Cyber Security Journey', 1714, 717, 36),
  line('Offensive Security', 2598, 1020),
  line('Intro', 2598, 1058),
  { ...line('Defensive Security', 0, 1175), x0: 1790, x1: 2071 },
  { ...line('Intro', 0, 1214), x0: 1990, x1: 2071 },
  line('Search Skills', 2598, 1312),
  line('33%', 2438, 1420),
  line('Mystery Chest', 1800, 1500),
  line('Module 2', 2289, 1821, 25),
  line('Linux Fundamentals', 2163, 1864, 36),
  line('Cyber Security 101', 1017, 1994), line('Module 1/14', 1463, 1994),
  line('Linux Fundamentals Part', 2598, 2100),
  line('Linux Shells', 2598, 2300),
];
{
  const seen = thm.readThm(map.map((each) => each.text).join('\n'), map);
  same('the overview', seen.overview, {
    path: 'Cyber Security 101',
    modules: [
      { no: 1, name: 'Start Your Cyber Security Journey', rooms: ['Offensive Security Intro', 'Defensive Security Intro', 'Search Skills'] },
      { no: 2, name: 'Linux Fundamentals', rooms: ['Linux Shells'] },
    ],
  });
  const book = pc.emptyBook();
  pc.startEntry(book, '', start);
  const filed = pc.file(book, { found: read(map.map((each) => each.text).join('\n'), map), hash: 'map', name: 'map.png', date: start + minute });
  same('it is learned from and is no room’s picture', [filed.shot.status, filed.shot.room, filed.entry.ids, pc.rooms(book)], ['map', '', [], []]);
  shoot(book, 2, 'tryhackme.com/room/searchskills\nTask 1');
  shoot(book, 3, 'tryhackme.com/room/linuxshells\nTask 1');
  shoot(book, 4, 'tryhackme.com/room/offensivesecurityintro\nTask 1');
  shoot(book, 5, 'tryhackme.com/room/anderswo\nTask 1');
  const tree = thm.treeOf(pc.rooms(book).map((stored) => ({ stored, name: stored })), book.places);
  same('Path → Module → Room, in the order of the map', tree.paths.map((path) => [path.path, path.modules.map((each) => [each.no, each.module, each.rooms.map((r) => r.stored)])]),
    [['Cyber Security 101', [[1, 'Start Your Cyber Security Journey', ['offensivesecurityintro', 'searchskills']], [2, 'Linux Fundamentals', ['linuxshells']]]]]);
  same('what is not known stands apart', tree.other.map((each) => each.stored), ['anderswo']);
  shoot(book, 6, room('Search Skills', 'Cyber Securlty 101', 'Start Your Cyber Security Joumey'));
  same('a letter read wrongly makes no second path', thm.treeOf([{ stored: 'searchskills', name: 'x' }], book.places).paths.map((each) => [each.path, each.modules.map((m) => m.module)]), [['Cyber Security 101', ['Start Your Cyber Security Journey']]]);
}

// --------------------------------------------- what was there before is learned
{
  const old = pc.emptyBook();
  delete old.places;
  delete old.thm;
  old.shots.push({ id: 'a', hash: 'a', file: 'a.png', date: start, status: 'filed', room: 'searchskills', text: room('Search Skills'), commands: [] });
  const book = pc.cleanBook(JSON.parse(JSON.stringify(old)));
  same('rooms already there get their Path and Module', book.places[thm.placeKey('searchskills')]?.module, 'Start Your Cyber Security Journey');
  same('nothing else changes', [book.shots.length, book.shots[0].room], [1, 'searchskills']);
}

// --------------------------------------------------------------- Umbenennen
{
  const book = pc.emptyBook();
  shoot(book, 1, room('Search Skills'));
  pc.rename(book, pc.dayOf(start + minute), 'searchskills', 'Suchen lernen');
  same('a renamed room stays where it stood', book.places[thm.placeKey('Suchen lernen')], { room: 'Suchen lernen', path: 'Cyber Security 101', module: 'Start Your Cyber Security Journey', no: 0, at: 0 });
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
