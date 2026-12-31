// The logbook on the PC. What is kept: the screenshots read (with the room and
// the commands found on each), what the user wrote per room and day, their own
// cards, and what came from the phone and is on no screenshot (`extra`). Days
// and rooms are put together from that, so that taking one screenshot out again
// takes out exactly what it brought.

import { MAX, cleanEntry, markdown, merge } from '../../chatbot/logbook/store.js';
import { LIMITS, cardKey, cleanLedger, cleanRoom, cleanValue, dateOn, dayOf, digest, entryKey, fingerprint, observe, readRecords, reconcile, recordsOf, roomKey, roomRecordKey } from '../../chatbot/logbook/sync.js';
import { materialOf, sameRoom, stale } from '../../chatbot/logbook/summary.js';
import { roomId, roomsOf } from '../../chatbot/logbook/rooms.js';

export { dayOf };

export const NO_ROOM = 'Ohne Raum';
const TEXT = 8000; // characters kept of what a screenshot said
const NOTE = 40_000;
const UNUSED = 100; // screenshots without a find that stay listed
const SEEN = 200_000; // characters of one room's screenshot text of a day that go to the phone

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const line = (value, max) => text(value, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const time = (value) => (Number.isFinite(value) && value > 0 ? value : Date.now());

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const emptyBook = () => ({ v: 1, room: '', shots: [], notes: {}, cards: [], aliases: {}, extra: {}, rooms: {}, sync: {} });

const commandsOf = (value) => cleanEntry({ room: 'x', commands: value })?.commands ?? [];

export function cleanShot(value) {
  if (!value || typeof value !== 'object') return null;
  const status = ['filed', 'nothing', 'unread'].includes(value.status) ? value.status : 'nothing';
  return {
    id: line(value.id, 60) || newId(),
    hash: line(value.hash, 80),
    file: line(value.file, 200) || 'Bild',
    date: time(value.date),
    status,
    room: line(value.room, MAX.room) || (status === 'filed' ? NO_ROOM : ''),
    text: text(value.text, TEXT),
    commands: commandsOf(value.commands),
  };
}

const noteKey = (day, room) => `${day}|${roomKey(room)}`;

// What the phone brought for one room and day.
function cleanExtra(value) {
  const day = line(value?.day, 10);
  const entry = /^\d{4}-\d\d-\d\d$/.test(day) && cleanEntry({ ...value, learned: [], of: value.auto?.of, id: 'x' });
  if (!entry) return null;
  return {
    day,
    room: entry.room,
    date: dateOn(day, value.date),
    commands: entry.commands,
    concepts: entry.concepts,
    raw: entry.raw,
    ...(entry.auto ? { auto: entry.auto } : {}), // the phone's summary of the screenshots
    ai: list(value.ai).map((each) => line(each, MAX.lineLength)).filter(Boolean).slice(0, MAX.lines), // lines the model wrote
  };
}

/** Whatever was stored or loaded → a book that can be worked with. */
export function cleanBook(value) {
  const book = emptyBook();
  if (!value || typeof value !== 'object') return book;
  book.room = line(value.room, MAX.room);
  book.shots = list(value.shots).map(cleanShot).filter(Boolean);
  for (const note of Object.values(value.notes && typeof value.notes === 'object' ? value.notes : {})) {
    const day = line(note?.day, 10);
    const room = line(note?.room, MAX.room);
    if (/^\d{4}-\d\d-\d\d$/.test(day) && room && text(note.text, NOTE).trim()) {
      book.notes[noteKey(day, room)] = { day, room, text: text(note.text, NOTE), time: time(note.time) };
    }
  }
  book.cards = list(value.cards).map((card) => ({ id: line(card?.id, 60) || newId(), title: line(card?.title, LIMITS.title), text: text(card?.text, LIMITS.card), time: time(card?.time) }))
    .filter((card) => card.title || card.text);
  for (const extra of Object.values(value.extra && typeof value.extra === 'object' ? value.extra : {}).map(cleanExtra).filter(Boolean)) {
    book.extra[noteKey(extra.day, extra.room)] = extra;
  }
  for (const room of Object.values(value.rooms && typeof value.rooms === 'object' ? value.rooms : {}).map(cleanRoom).filter(Boolean)) {
    book.rooms[roomRecordKey(room.room)] = room;
  }
  book.sync = cleanLedger(value.sync);
  for (const [from, to] of Object.entries(value.aliases && typeof value.aliases === 'object' ? value.aliases : {})) {
    if (from !== '__proto__' && line(to, MAX.room)) book.aliases[from] = line(to, MAX.room);
  }
  return book;
}

/** Every room there is, as it was first spelled. */
export function rooms(book) {
  const out = new Map();
  for (const shot of book.shots) if (shot.status === 'filed') out.set(roomKey(shot.room), shot.room);
  for (const note of Object.values(book.notes)) out.set(roomKey(note.room), note.room);
  for (const extra of Object.values(book.extra)) out.set(roomKey(extra.room), extra.room);
  return [...out.values()].filter((room) => room !== NO_ROOM).sort((a, b) => a.localeCompare(b, 'de'));
}

/** The name a room goes by: renamed once, or already known, or as it came. */
export function roomName(book, name) {
  const key = roomKey(name);
  if (Object.hasOwn(book.aliases, key)) return book.aliases[key];
  if (book.room && roomKey(book.room) === key) return book.room;
  return rooms(book).find((each) => roomKey(each) === key) ?? name;
}

// A TryHackMe task read without a command and with the address out of sight is
// the room's content all the same: its summary is written from it. One sure
// phrase, or two weaker signs, so that other windows stay out.
const TASK_SURE = /answer the questions? below|no answer needed/i;
const TASK_SIGNS = [/\btask ?\d{1,2}\b/i, /room progress/i, /try ?hack ?me/i, /correct answer/i];
export const isTaskPage = (words) => TASK_SURE.test(words) || TASK_SIGNS.filter((sign) => sign.test(words)).length >= 2;

/**
 * Files one screenshot. `found` is what read() made of it. → {shot, moved}:
 * `moved` is the room chosen before, if this one changed it.
 */
export function file(book, { found, hash, name, date }) {
  const address = found.room ? roomName(book, found.room) : '';
  const usable = Boolean(address) || found.commands.length > 0 || isTaskPage(found.text);
  const shot = cleanShot({
    hash,
    file: name,
    date,
    status: usable ? 'filed' : 'nothing',
    room: usable ? address || book.room || NO_ROOM : '',
    text: found.text,
    commands: found.commands,
  });
  // An address on the screen says where the user is now.
  let moved = null;
  if (address && roomKey(address) !== roomKey(book.room)) {
    moved = book.room;
    book.room = address;
  }
  book.shots.push(shot);
  const unused = book.shots.filter((each) => each.status !== 'filed');
  if (unused.length > UNUSED) book.shots.splice(book.shots.indexOf(unused[0]), 1);
  return { shot, moved };
}

/** A screenshot the search found nothing on, filed by hand all the same. */
export function fileAnyway(book, id) {
  const shot = book.shots.find((each) => each.id === id);
  if (shot) Object.assign(shot, { status: 'filed', room: book.room || NO_ROOM });
}

export function removeShot(book, id) {
  const gone = book.shots.find((each) => each.id === id);
  book.shots = book.shots.filter((each) => each.id !== id);
  if (!gone || gone.status !== 'filed') return;
  // With the last picture goes what was written from the pictures.
  const day = dayOf(gone.date);
  const extra = book.extra[noteKey(day, gone.room)];
  if (extra && !shotsOf(book, day, gone.room).length) {
    delete extra.auto;
    if (!extra.commands.length && !extra.concepts.length && !extra.raw && !extra.ai.length) delete book.extra[noteKey(day, gone.room)];
  }
  dropRoom(book, gone.room);
}

// The room's summary goes when nothing of the room is left.
function dropRoom(book, name) {
  if (!entries(book).some((entry) => sameRoom(entry.room, name))) delete book.rooms[roomRecordKey(name)];
}

export function setNote(book, day, room, value) {
  const key = noteKey(day, room);
  if (value.trim()) book.notes[key] = { day, room, text: value.slice(0, NOTE), time: book.notes[key]?.time ?? Date.now() };
  else delete book.notes[key];
}

/** Takes a command off every screenshot: it was read wrongly, or is not wanted. */
export function removeCommand(book, name) {
  for (const shot of book.shots) shot.commands = shot.commands.filter((each) => each.name !== name);
  for (const extra of Object.values(book.extra)) extra.commands = extra.commands.filter((each) => each.name !== name);
}

const shotsOf = (book, day, room) => book.shots.filter((shot) => shot.status === 'filed' && roomKey(shot.room) === roomKey(room) && dayOf(shot.date) === day);

/** One room of one day goes, with everything in it. */
export function removeEntry(book, day, room) {
  const gone = new Set(shotsOf(book, day, room));
  book.shots = book.shots.filter((shot) => !gone.has(shot));
  delete book.notes[noteKey(day, room)];
  delete book.extra[noteKey(day, room)];
  dropRoom(book, room);
}

/** One room of one day gets another name; later screenshots of it follow. */
export function rename(book, day, from, to) {
  const name = line(to, MAX.room);
  if (!name || name === from) return;
  const key = roomKey(from);
  for (const shot of book.shots) {
    if (shot.status === 'filed' && roomKey(shot.room) === key && dayOf(shot.date) === day) shot.room = name;
  }
  const old = book.notes[noteKey(day, from)];
  if (old) {
    delete book.notes[noteKey(day, from)];
    const there = book.notes[noteKey(day, name)];
    setNote(book, day, name, [there?.text, old.text].filter(Boolean).join('\n'));
  }
  const extra = book.extra[noteKey(day, from)];
  if (extra) {
    delete book.extra[noteKey(day, from)];
    const there = book.extra[noteKey(day, name)];
    const sum = there ? merge({ ...there, learned: [] }, { ...extra, learned: [] }) : extra;
    book.extra[noteKey(day, name)] = cleanExtra({ ...extra, ...sum, day, room: name, ai: [...(there?.ai ?? []), ...extra.ai] });
  }
  const done = book.rooms[roomRecordKey(from)];
  if (done && !sameRoom(from, name) && !entries(book).some((entry) => sameRoom(entry.room, from))) {
    delete book.rooms[roomRecordKey(from)];
    book.rooms[roomRecordKey(name)] ??= { ...done, room: name };
  }
  if (from !== NO_ROOM) book.aliases[key] = name;
  delete book.aliases[roomKey(name)];
  if (roomKey(book.room) === key) book.room = name;
}

// The lines of a note, as points.
const points = (note) => note.split('\n').map((each) => each.replace(/^\s*[-*•]\s+/, '').trim()).filter(Boolean);

// What the screenshots of one room and day said, each line once.
export function seenText(shots, max = SEEN) {
  const lines = new Set([...shots].sort((a, b) => a.date - b.date).flatMap((shot) => shot.text.split('\n').map((each) => each.trim())));
  lines.delete('');
  return [...lines].join('\n').slice(max === Infinity ? 0 : -max);
}

// ------------------------------------------------------------ finished rooms

export const roomState = (book, name) => book.rooms[roomRecordKey(name)] ?? null;

/** „Raum abgeschlossen“, and back: closing it again asks for a new summary. */
export function finishRoom(book, name, over = true, now = Date.now()) {
  const old = roomState(book, name);
  const room = cleanRoom({ sum: null, asked: 0, ...old, room: old?.room ?? name, done: over, mark: now, ...(over ? { asked: now } : {}) });
  if (room) book.rooms[roomRecordKey(name)] = room;
}

/** Whether the phone still has to write the room's summary. */
export function summaryDue(book, name) {
  const values = [...current(book)].filter(([key, { v }]) => key.startsWith('e|') && sameRoom(v.room, name)).map(([, { v }]) => v);
  return stale(roomState(book, name), materialOf(values));
}

/** Rooms by day, newest first, in the shape the phone's logbook uses. */
export function entries(book) {
  const all = new Map();
  const at = (day, room, date) => {
    const key = noteKey(day, room);
    if (!all.has(key)) all.set(key, { id: key, day, room, date, note: '', ai: [], shots: [], commands: [], learned: [], concepts: [], raw: '' });
    const entry = all.get(key);
    entry.date = Math.max(entry.date, date);
    return entry;
  };
  const add = (entry, commands) => {
    entry.commands = merge({ ...entry, learned: [], concepts: [], raw: '' }, { learned: [], commands, concepts: [], raw: '' }).commands;
  };
  for (const shot of book.shots) {
    if (shot.status !== 'filed') continue;
    const entry = at(dayOf(shot.date), shot.room, shot.date);
    entry.shots.push(shot);
    add(entry, shot.commands);
  }
  for (const note of Object.values(book.notes)) {
    const [year, month, date] = note.day.split('-').map(Number);
    at(note.day, note.room, new Date(year, month - 1, date).getTime()).note = note.text;
  }
  for (const extra of Object.values(book.extra)) {
    const entry = at(extra.day, extra.room, extra.date);
    add(entry, extra.commands);
    Object.assign(entry, { concepts: extra.concepts, raw: extra.raw, ai: extra.ai, auto: extra.auto });
  }
  for (const entry of all.values()) {
    const seen = seenText(entry.shots, Infinity);
    if (seen) entry.of = fingerprint(seen);
    else delete entry.auto;
  }
  for (const entry of all.values()) entry.learned = points(entry.note).map((each) => ({ text: each, ai: entry.ai.includes(each) }));
  return [...all.values()].sort((a, b) => (a.day === b.day ? b.date - a.date : b.day.localeCompare(a.day)));
}

// ------------------------------------------------------------------ the phone

/** The book as records for the sync: Map key → {v, date}. */
export function current(book) {
  const out = new Map();
  for (const entry of entries(book)) {
    const key = entryKey(entry.day, entry.room);
    const value = cleanValue(key, entry);
    if (value) out.set(key, { v: value, date: entry.date });
  }
  for (const card of book.cards) {
    const value = cleanValue(cardKey(card.id), card);
    if (value) out.set(cardKey(card.id), { v: value, date: card.time });
  }
  for (const [key, room] of Object.entries(book.rooms)) {
    const value = cleanValue(key, room);
    if (value) out.set(key, { v: value, date: value.mark });
  }
  return out;
}

/** Notes when what changed, and what was deleted. Before every save. */
export function stamp(book, now = Date.now()) {
  observe(book.sync, current(book), now);
}

// One change from the phone, made to the book.
function takeIn(book, change) {
  if (change.k.startsWith('r|')) {
    if (change.d) delete book.rooms[change.k];
    else book.rooms[change.k] = change.v;
    return;
  }
  if (change.k.startsWith('c|')) {
    const id = change.k.slice(2);
    const at = book.cards.findIndex((each) => each.id === id);
    if (change.d) book.cards = book.cards.filter((each) => each.id !== id);
    else if (at < 0) book.cards.push({ id, ...change.v, time: change.t });
    else Object.assign(book.cards[at], change.v, { time: change.t });
    return;
  }
  const mine = entries(book).find((entry) => entryKey(entry.day, entry.room) === change.k);
  if (change.d) {
    if (mine) removeEntry(book, mine.day, mine.room);
    return;
  }
  const value = change.v;
  const { day, room } = value;
  const shots = shotsOf(book, day, room);
  for (const shot of shots) {
    shot.room = room;
    // What the phone no longer has of a screenshot goes.
    shot.commands = shot.commands.flatMap((command) => {
      const there = value.commands.find((each) => each.name === command.name);
      if (!there) return [];
      return [{ ...command, flags: command.flags.filter((flag) => there.flags.includes(flag)), examples: command.examples.filter((example) => there.examples.includes(example)) }];
    });
  }
  const key = noteKey(day, room);
  const written = value.learned.map((each) => each.text);
  const note = book.notes[key];
  if (points(note?.text ?? '').join('\n') !== written.join('\n')) {
    delete book.notes[key];
    setNote(book, day, room, written.join('\n'));
    if (book.notes[key]) book.notes[key].time = change.t;
  } else if (note) note.room = room;
  // Kept beside the screenshots: only what they do not say themselves.
  const seen = shots.reduce((sum, shot) => merge(sum, { learned: [], commands: shot.commands, concepts: [], raw: '' }),
    { room, learned: [], commands: [], concepts: [], raw: '' }).commands;
  const more = value.commands.filter((command) => {
    const known = seen.find((each) => each.name === command.name);
    return !known || command.ai !== known.ai || Object.keys(command.aiFlags).length > 0
      || command.flags.some((flag) => !known.flags.includes(flag)) || command.examples.some((example) => !known.examples.includes(example));
  });
  const extra = cleanExtra({ day, room, date: change.date, commands: more, concepts: value.concepts, raw: value.raw, auto: value.auto, ai: value.learned.filter((each) => each.ai).map((each) => each.text) });
  const needed = extra.commands.length || extra.concepts.length || extra.raw || extra.ai.length || extra.auto || (!shots.length && !book.notes[key]);
  if (needed) book.extra[key] = extra;
  else delete book.extra[key];
}

// A room renamed on the phone arrives as one entry gone and another one new,
// with the same screenshot text. The screenshots move along; otherwise the old
// entry's deletion would take them out of the book.
function followRenames(book, changes) {
  const added = changes.filter((change) => change.k.startsWith('e|') && !change.d && change.v.of);
  for (const gone of changes.filter((change) => change.k.startsWith('e|') && change.d)) {
    const mine = entries(book).find((entry) => entryKey(entry.day, entry.room) === gone.k);
    if (!mine?.of) continue;
    const moved = added.find((change) => change.v.day === mine.day && change.v.of === mine.of);
    if (moved) rename(book, mine.day, mine.room, moved.v.room);
  }
}

/**
 * The phone's records, merged into the book. → the book's records afterwards,
 * which the phone takes over. Throws, with the book unchanged, on nonsense.
 * `want`: keys of entries whose screenshot text the phone asks for, to
 * summarise it; only the text goes, never a picture.
 */
export function syncWith(book, list, now = Date.now(), want = []) {
  const theirs = readRecords(list);
  stamp(book, now);
  const changes = reconcile(recordsOf(book.sync, current(book)), theirs, (key, record) => record.b);
  followRenames(book, changes);
  for (const change of changes) takeIn(book, change);
  if (changes.length) stamp(book, now);
  for (const change of changes) if (book.sync[change.k]) book.sync[change.k].t = change.t;
  const records = [...recordsOf(book.sync, current(book)).values()];
  const wanted = new Set(Array.isArray(want) ? want.slice(0, 200) : []);
  if (wanted.size) {
    const all = entries(book);
    for (const record of records) {
      if (record.d || !wanted.has(record.k)) continue;
      const entry = all.find((each) => entryKey(each.day, each.room) === record.k);
      const whole = entry && seenText(entry.shots, Infinity);
      if (!whole) continue;
      record.text = whole.slice(-SEEN);
      if (whole.length > SEEN) record.cut = whole.length - SEEN;
    }
  }
  return { records, changed: changes.length > 0 };
}

/** One word for all that is in the book, to compare with the phone's. */
export function sumOf(book, now = Date.now()) {
  stamp(book, now);
  return digest(recordsOf(book.sync, current(book)));
}

export function toMarkdown(book) {
  // The rooms by the names they are shown with.
  const all = entries(book);
  const names = new Map(roomsOf(all, { finished: Object.values(book.rooms) }).map((room) => [room.key, room.name]));
  const named = (each) => ({ ...each, room: names.get(roomId(each.room)) ?? each.room });
  let out = markdown(all.map(named), { notes: false, rooms: Object.values(book.rooms).map(named) });
  if (book.cards.length) {
    out += `\n## Wissen\n\n${book.cards.map((card) => `### ${card.title || 'Ohne Titel'}\n\n${card.text.trim()}`).join('\n\n')}\n`;
  }
  return out;
}

/** A backup is added to what there is; nothing is overwritten. → how much came. */
export function addBackup(book, value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.shots)) throw new Error('Das ist keine Sicherung vom Logbuch.');
  const other = cleanBook(value);
  let added = 0;
  const ids = new Set(book.shots.map((shot) => shot.id));
  const hashes = new Set(book.shots.map((shot) => shot.hash).filter(Boolean));
  for (const shot of other.shots) {
    if (ids.has(shot.id) || hashes.has(shot.hash)) continue;
    book.shots.push(shot);
    added += 1;
  }
  for (const [key, note] of Object.entries(other.notes)) {
    const mine = book.notes[key];
    if (mine && mine.text.includes(note.text)) continue;
    book.notes[key] = mine ? { ...mine, text: `${mine.text}\n${note.text}`.slice(0, NOTE) } : note;
    added += 1;
  }
  for (const card of other.cards) {
    if (book.cards.some((each) => each.id === card.id || (each.title === card.title && each.text === card.text))) continue;
    book.cards.push(card);
    added += 1;
  }
  for (const [key, extra] of Object.entries(other.extra)) {
    if (book.extra[key]) continue;
    book.extra[key] = extra;
    added += 1;
  }
  for (const [key, room] of Object.entries(other.rooms)) {
    if (book.rooms[key]?.sum || (book.rooms[key] && !room.sum)) continue;
    book.rooms[key] = room;
    added += 1;
  }
  book.aliases = { ...other.aliases, ...book.aliases };
  book.room ||= other.room;
  return added;
}
