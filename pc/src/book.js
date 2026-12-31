// The logbook on the PC. What is kept: the screenshots read (with the room and
// the commands found on each), what the user wrote per room and day, and their
// own cards. Days and rooms are put together from that, so that taking one
// screenshot out again takes out exactly what it brought.

import { MAX, cleanEntry, markdown, merge } from '../../chatbot/logbook/store.js';
import { roomKey } from './read.js';

export const NO_ROOM = 'Ohne Raum';
const TEXT = 8000; // characters kept of what a screenshot said
const NOTE = 8000;
const UNUSED = 100; // screenshots without a find that stay listed

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const line = (value, max) => text(value, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const time = (value) => (Number.isFinite(value) && value > 0 ? value : Date.now());

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function dayOf(when) {
  const date = new Date(when);
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const emptyBook = () => ({ v: 1, room: '', shots: [], notes: {}, cards: [], aliases: {} });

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
  book.cards = list(value.cards).map((card) => ({ id: line(card?.id, 60) || newId(), title: line(card?.title, 80), text: text(card?.text, 4000), time: time(card?.time) }))
    .filter((card) => card.title || card.text);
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
  return [...out.values()].filter((room) => room !== NO_ROOM).sort((a, b) => a.localeCompare(b, 'de'));
}

/** The name a room goes by: renamed once, or already known, or as it came. */
export function roomName(book, name) {
  const key = roomKey(name);
  if (Object.hasOwn(book.aliases, key)) return book.aliases[key];
  if (book.room && roomKey(book.room) === key) return book.room;
  return rooms(book).find((each) => roomKey(each) === key) ?? name;
}

/**
 * Files one screenshot. `found` is what read() made of it. → {shot, moved}:
 * `moved` is the room chosen before, if this one changed it.
 */
export function file(book, { found, hash, name, date }) {
  const address = found.room ? roomName(book, found.room) : '';
  const usable = Boolean(address) || found.commands.length > 0;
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
  book.shots = book.shots.filter((each) => each.id !== id);
}

export function setNote(book, day, room, value) {
  const key = noteKey(day, room);
  if (value.trim()) book.notes[key] = { day, room, text: value.slice(0, NOTE), time: book.notes[key]?.time ?? Date.now() };
  else delete book.notes[key];
}

/** Takes a command off every screenshot: it was read wrongly, or is not wanted. */
export function removeCommand(book, name) {
  for (const shot of book.shots) shot.commands = shot.commands.filter((each) => each.name !== name);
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
  if (from !== NO_ROOM) book.aliases[key] = name;
  delete book.aliases[roomKey(name)];
  if (roomKey(book.room) === key) book.room = name;
}

/** Rooms by day, newest first, in the shape the phone's logbook uses. */
export function entries(book) {
  const all = new Map();
  const at = (day, room, date) => {
    const key = noteKey(day, room);
    if (!all.has(key)) all.set(key, { id: key, day, room, date, note: '', shots: [], commands: [], learned: [], concepts: [], raw: '' });
    const entry = all.get(key);
    entry.date = Math.max(entry.date, date);
    return entry;
  };
  for (const shot of book.shots) {
    if (shot.status !== 'filed') continue;
    const entry = at(dayOf(shot.date), shot.room, shot.date);
    entry.shots.push(shot);
    const sum = merge({ ...entry, commands: entry.commands }, { learned: [], commands: shot.commands, concepts: [], raw: '' });
    entry.commands = sum.commands;
  }
  for (const note of Object.values(book.notes)) {
    const [year, month, date] = note.day.split('-').map(Number);
    const entry = at(note.day, note.room, new Date(year, month - 1, date).getTime());
    entry.note = note.text;
    entry.learned = note.text.split('\n').map((each) => each.replace(/^\s*[-*•]\s+/, '').trim()).filter(Boolean).map((each) => ({ text: each, ai: false }));
  }
  return [...all.values()].sort((a, b) => (a.day === b.day ? b.date - a.date : b.day.localeCompare(a.day)));
}

export function toMarkdown(book) {
  let out = markdown(entries(book), { notes: false });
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
  book.aliases = { ...other.aliases, ...book.aliases };
  book.room ||= other.room;
  return added;
}
