// The logbook on the PC. What is kept: the screenshots read (with the room and
// the commands found on each), what the user wrote per room and day, their own
// cards, and what came from the phone and is on no screenshot (`extra`). Days
// and rooms are put together from that, so that taking one screenshot out again
// takes out exactly what it brought.
//
// „Neuer Eintrag“ is a span of time (`sessions`, kept on this PC only): every
// screenshot taken in it goes to the room it shows, else to the one before. It
// is not an entry of its own; to the phone it is the day's entry of that room
// like any other. Where a room stands (Path, Module) is in `places` (thm.js).

import { MAX, cleanEntry, markdown, merge } from '../../chatbot/logbook/store.js';
import { LIMITS, addPlaces, cardKey, cleanLedger, cleanPlaces, cleanRoom, cleanValue, dateOn, dayOf, digest, entryKey, fingerprint, observe, oldDigest, placeKey, readRecords, reconcile, recordsOf, roomKey, roomRecordKey } from '../../chatbot/logbook/sync.js';
import { learnFromTexts, learnOverview, learnRoom } from '../../chatbot/logbook/thm.js';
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

export const emptyBook = () => ({ v: 1, room: '', shots: [], notes: {}, cards: [], aliases: {}, extra: {}, rooms: {}, sessions: [], places: {}, thm: 1, sync: {} });

const commandsOf = (value) => cleanEntry({ room: 'x', commands: value })?.commands ?? [];

export function cleanShot(value) {
  if (!value || typeof value !== 'object') return null;
  // ('map': a path's overview, only learned from.)
  const status = ['filed', 'nothing', 'unread', 'map'].includes(value.status) ? value.status : 'nothing';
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

function cleanSession(value) {
  if (!value || !Number.isFinite(value.since) || value.since <= 0) return null;
  return {
    room: line(value.room, MAX.room), // '' = not named yet
    since: value.since,
    last: Number.isFinite(value.last) ? Math.max(value.last, value.since) : value.since, // the newest picture
    ...(Number.isFinite(value.until) ? { until: value.until } : {}), // ended by hand
    ...(value.typed ? { typed: true } : {}), // the name is the person's: it stays
    ...(value.guess ? { guess: true } : {}), // the name is from a large word only
    ids: list(value.ids).map((each) => line(each, 60)).filter(Boolean),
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
  book.sessions = list(value.sessions).map(cleanSession).filter(Boolean).slice(-SESSIONS);
  book.places = cleanPlaces(value.places);
  // Once, for what was read before there were paths.
  if (value.thm !== 1) learnFromShots(book, book.shots);
  book.sync = cleanLedger(value.sync);
  for (const [from, to] of Object.entries(value.aliases && typeof value.aliases === 'object' ? value.aliases : {})) {
    if (from !== '__proto__' && line(to, MAX.room)) book.aliases[from] = line(to, MAX.room);
  }
  return book;
}

const learnFromShots = (book, shots) => learnFromTexts(book.places, shots.map((shot) => ({ text: shot.text, room: shot.status === 'filed' ? shot.room : '' })));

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

// ------------------------------------------------------------ „Neuer Eintrag“

export const IDLE = 3 * 60 * 60 * 1000; // ms without a new picture, then it is over
const SESSIONS = 5; // kept, for pictures that are read only after it ended
const EARLY = 1000; // ms; file times are a little coarse

// Over by itself after IDLE, and at midnight at the latest.
const within = (session, when) => dayOf(when) === dayOf(session.since) && when - session.last <= IDLE;

/** The entry that is open now, or null. */
export function openEntry(book, now = Date.now()) {
  const session = book.sessions.at(-1);
  return session && !session.until && within(session, now) ? session : null;
}

/** The entry a picture taken at `date` belongs to, or null. */
export const entryFor = (book, date) => [...book.sessions].reverse()
  .find((each) => date >= each.since - EARLY && (!each.until || date <= each.until) && within(each, date)) ?? null;

export function endEntry(book, now = Date.now()) {
  const session = openEntry(book, now);
  if (session) session.until = now;
}

/** `room` may be empty: the name then comes with the pictures. `typed`: the person's word. */
export function startEntry(book, room = '', now = Date.now(), typed = false) {
  endEntry(book, now);
  const name = line(room, MAX.room);
  const session = { room: name ? roomName(book, name) : '', since: now, last: now, ids: [], ...(typed && name ? { typed: true } : {}) };
  book.sessions = [...book.sessions, session].slice(-SESSIONS);
  if (session.room) book.room = session.room;
  return session;
}

/** Its screenshots that are still there, oldest first. */
export function shotsIn(book, session) {
  const ids = new Set(session.ids);
  return book.shots.filter((shot) => ids.has(shot.id)).sort((a, b) => a.date - b.date);
}

/** Gives an open entry its name, or another one; its pictures move along. */
export function nameEntry(book, session, to) {
  const name = line(to, MAX.room);
  const from = session.room || NO_ROOM;
  if (!name || name === from || name === NO_ROOM) return;
  const day = dayOf(session.since);
  const mine = shotsIn(book, session);
  const ids = new Set(session.ids);
  // Nothing else is in that room: it is renamed, with all that was written.
  const alone = from !== NO_ROOM && !entries(book).some((entry) => sameRoom(entry.room, from) && (entry.day !== day || entry.shots.some((shot) => !ids.has(shot.id))));
  // (A name the person did not give is replaced without a trace.)
  if (alone) rename(book, day, from, name, Boolean(session.room) && !session.guess);
  else {
    for (const shot of mine) if (shot.status === 'filed') shot.room = name;
    const note = book.notes[noteKey(day, from)];
    if (note && note.time >= session.since && !sameRoom(from, name)) {
      delete book.notes[noteKey(day, from)];
      setNote(book, day, name, [book.notes[noteKey(day, name)]?.text, note.text].filter(Boolean).join('\n'));
    }
    emptied(book, day, from);
  }
  session.room = name;
  delete session.guess;
  if (session === book.sessions.at(-1)) book.room = name;
}

// Which room a picture shows, by what can be trusted: the address, the title in
// the line of crumbs or on the room's page, a tab of a room already known. What
// it says about Path and Module is noted. → the name the room is kept under, or ''.
function roomShown(book, address, thm) {
  const crumb = thm?.crumbs[0];
  const title = crumb?.room || thm?.header || '';
  // (A link in a task's text is not where one is.)
  const slug = address && title && roomKey(address) !== roomKey(title) && !thm.addressOnTop ? '' : address;
  let name = '';
  if (slug) {
    name = roomName(book, slug);
    // Spelled otherwise on the page than in the address: one room all the same.
    if (title && roomKey(title) !== roomKey(name)) book.aliases[roomKey(title)] = name;
  } else if (title) name = roomName(book, title);
  else if (thm?.tab) {
    const tab = roomName(book, thm.tab);
    const there = book.places[placeKey(tab)] || rooms(book).some((each) => roomKey(each) === roomKey(tab));
    if (there) name = tab;
  }
  if (crumb && name) learnRoom(book.places, name, { path: crumb.path, module: crumb.module, title });
  return name;
}

/**
 * Files one screenshot. `found` is what read() made of it, `heading` what stands
 * large on a task's page. → {shot, moved, entry, map}: `moved` is the room
 * chosen before, if this one changed it; `entry` the open entry it went into;
 * `map` the path overview it showed (which is no room's picture).
 */
export function file(book, { found, heading = '', hash, name, date }) {
  const taken = time(date);
  const session = entryFor(book, taken);
  const map = found.thm?.overview ?? null;
  const shown = map ? '' : roomShown(book, found.room, found.thm);
  let shot;
  let moved = null;
  if (map) {
    learnOverview(book.places, map);
    shot = cleanShot({ hash, file: name, date: taken, status: 'map', text: found.text });
    book.shots.push(shot);
    if (session) session.last = Math.max(session.last, taken);
  } else if (session) {
    // Every picture goes in, whatever is on it.
    shot = cleanShot({ hash, file: name, date: taken, status: 'filed', room: session.room || NO_ROOM, text: found.text, commands: found.commands });
    book.shots.push(shot);
    session.ids.push(shot.id);
    session.last = Math.max(session.last, taken);
    if (!session.typed) {
      if (shown && (!session.room || session.guess)) nameEntry(book, session, shown);
      else if (shown && roomKey(shown) !== roomKey(session.room)) {
        // On to the next room.
        session.room = shown;
        shot.room = shown;
        if (session === book.sessions.at(-1)) book.room = shown;
      } else if (!session.room && heading) {
        nameEntry(book, session, roomName(book, heading));
        session.guess = true;
      }
    } else if (found.thm?.crumbs[0] && !book.places[placeKey(session.room)]) {
      // (His own name for the room he is looking at.)
      learnRoom(book.places, session.room, found.thm.crumbs[0]);
    }
  } else {
    const usable = Boolean(shown) || found.commands.length > 0 || isTaskPage(found.text);
    shot = cleanShot({ hash, file: name, date: taken, status: usable ? 'filed' : 'nothing', room: usable ? shown || book.room || NO_ROOM : '', text: found.text, commands: found.commands });
    // A room on the screen says where the user is now.
    if (shown && roomKey(shown) !== roomKey(book.room)) {
      moved = book.room;
      book.room = shown;
    }
    book.shots.push(shot);
  }
  const unused = book.shots.filter((each) => each.status !== 'filed');
  if (unused.length > UNUSED) book.shots.splice(book.shots.indexOf(unused[0]), 1);
  return { shot, moved, entry: session, map };
}

/** A screenshot the search found nothing on, filed by hand all the same. */
export function fileAnyway(book, id) {
  const shot = book.shots.find((each) => each.id === id);
  if (shot) Object.assign(shot, { status: 'filed', room: book.room || NO_ROOM });
}

export function removeShot(book, id) {
  const gone = book.shots.find((each) => each.id === id);
  book.shots = book.shots.filter((each) => each.id !== id);
  if (gone?.status === 'filed') emptied(book, dayOf(gone.date), gone.room);
}

// With the last picture goes what was written from the pictures.
function emptied(book, day, room) {
  const extra = book.extra[noteKey(day, room)];
  if (extra && !shotsOf(book, day, room).length) {
    delete extra.auto;
    if (!extra.commands.length && !extra.concepts.length && !extra.raw && !extra.ai.length) delete book.extra[noteKey(day, room)];
  }
  dropRoom(book, room);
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
export function rename(book, day, from, to, own = true) {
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
  for (const session of book.sessions) {
    if (roomKey(session.room || NO_ROOM) === key && dayOf(session.since) === day) Object.assign(session, { room: name }, own ? { typed: true } : {});
  }
  // It stays where it stood.
  const place = own && book.places[placeKey(from)];
  if (place && from !== NO_ROOM && !book.places[placeKey(name)]) {
    delete book.places[placeKey(from)];
    book.places[placeKey(name)] = { ...place, room: name };
  }
  if (own && from !== NO_ROOM) book.aliases[key] = name;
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
  addPlaces(out, book.places);
  return out;
}

/** Notes when what changed, and what was deleted. Before every save. */
export function stamp(book, now = Date.now()) {
  observe(book.sync, current(book), now);
}

// One change from the phone, made to the book.
function takeIn(book, change) {
  if (change.k.startsWith('p|')) {
    if (change.d) delete book.places[change.k];
    else book.places[change.k] = change.v;
    return;
  }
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

/** Whether the phone's one word for all it has says the same as the book. */
export function sameAs(book, sum, now = Date.now()) {
  stamp(book, now);
  const records = recordsOf(book.sync, current(book));
  return sum === digest(records) || sum === oldDigest(records);
}

/** One word for all that is in the book, to compare with the phone's. */
export function sumOf(book, now = Date.now()) {
  stamp(book, now);
  return digest(recordsOf(book.sync, current(book)));
}

export function toMarkdown(book) {
  // The rooms by the names they are shown with.
  const all = entries(book);
  const names = new Map(roomsOf(all, { finished: Object.values(book.rooms), places: book.places }).map((room) => [room.key, room.name]));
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
  book.places = { ...other.places, ...book.places };
  book.aliases = { ...other.aliases, ...book.aliases };
  book.room ||= other.room;
  return added;
}
