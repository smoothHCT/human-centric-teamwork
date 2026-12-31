// Bringing the phone's logbook and the PC's together. Both sides turn what they
// keep into "records" (one per room and day, one per card, one per finished
// room, and since there are Paths one per place: where a room or a module
// stands), remember in a ledger when each changed and what was deleted, and
// merge record by record:
//
// - changed on one side only since both last agreed: that side wins, whole;
// - changed on both: both texts, lists put together;
// - deleted on one side, untouched on the other: deleted;
// - deleted on one side, changed on the other: kept.
//
// What "both last agreed on" is, the phone alone keeps (`b` in its ledger) and
// sends along, so that an answer lost on the way does no harm.
//
// A fingerprint has two parts: of what the person made, and of all of it. What
// a model added (summaries, explanations) is merged apart, and never brings
// back what was deleted.
//
// Everything from the other device is cleaned here before it is used. A
// device that does not know a kind of record (version 26.0 and places) leaves
// it out, and so takes nothing away: only what it sends is merged.

import { MAX, cleanEntry, merge, newId } from './entry.js';

export const LIMITS = { records: 5000, dead: 2000, card: 20_000, title: 80 };

/** Two spellings of one room: "Linux Fundamentals Part 1" and the address's. */
export const roomKey = (name) => String(name).toLowerCase()
  .replace(/[^\p{L}\p{N}|]/gu, '')
  .replace(/[il|]/g, '1')
  .replace(/o/g, '0');

export function dayOf(when) {
  const date = new Date(when);
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

// ------------------------------------------------------------------- places

export const placeKey = (room) => `p|r|${roomPrint(room)}`;
export const moduleKey = (path, module) => `p|m|${fingerprint(`${roomKey(path)}|${roomKey(module)}`)}`;
const KIND = /^[ecrp]\|/;

/**
 * Where a room stands, or a module: {room, path, module, no, at}. A room has a
 * name (the official one) and its path and module, `at` its place in the module;
 * a module has its number `no`. Or null.
 */
export function cleanPlace(value) {
  if (!object(value)) return null;
  const count = (n) => (Number.isFinite(n) && n > 0 && n < 100 ? Math.round(n) : 0);
  const room = line(value.room, MAX.room);
  const place = { room, path: line(value.path, 80), module: line(value.module, 80), no: room ? 0 : count(value.no), at: room ? count(value.at) : 0 };
  return (room && (place.path || place.module)) || (!room && place.module && place.no) ? place : null;
}

/** The record key a place goes by. */
export const keyOfPlace = (place) => (place.room ? placeKey(place.room) : moduleKey(place.path, place.module));

const DAY = /^\d{4}-\d\d-\d\d$/;
const noon = (day) => new Date(`${day}T12:00:00`).getTime();
/** The time of an entry, sure to lie on its day. */
export const dateOn = (day, date) => (Number.isFinite(date) && date > 0 && dayOf(date) === day ? date : noon(day));

// A fingerprint, to see whether something changed. Nothing secret hangs on it.
export function fingerprint(text) {
  let out = '';
  for (const seed of [0, 1]) {
    let a = 0xdeadbeef ^ seed;
    let b = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i += 1) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    out += (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  return out;
}

const roomPrint = (room) => fingerprint(roomKey(room) || String(room).trim().toLowerCase());
export const entryKey = (day, room) => `e|${day}|${roomPrint(room)}`;
export const cardKey = (id) => `c|${id}`;
export const roomRecordKey = (room) => `r|${roomPrint(room)}`;

const number = (value) => (Number.isFinite(value) && value > 0 ? value : 0);
const HASH = 80; // characters a fingerprint takes at most

/** A finished (or reopened) room with its summary, or null. */
export function cleanRoom(value) {
  const room = object(value) ? line(value.room, MAX.room) : '';
  if (!room) return null;
  const sum = object(value.sum) && typeof value.sum.of === 'string' ? {
    about: line(value.sum.about, 600),
    learned: (Array.isArray(value.sum.learned) ? value.sum.learned : []).map((each) => line(each, MAX.point)).filter(Boolean).slice(0, 8),
    of: line(value.sum.of, 40),
    asked: number(value.sum.asked),
    by: value.sum.by === 'online' ? 'online' : 'phone',
    left: Math.min(99, Math.round(number(value.sum.left))),
    time: number(value.sum.time),
  } : null;
  return { room, done: Boolean(value.done), mark: number(value.mark), asked: number(value.asked), sum };
}

const object = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const string = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const line = (value, max) => string(value, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const low = (value) => value.trim().toLowerCase();

const firstOf = (items, key) => {
  const seen = new Set();
  return items.filter((each) => !seen.has(key(each)) && seen.add(key(each)));
};

/** A record's content, in the only shape it is used in, or null. */
export function cleanValue(key, value) {
  if (!object(value) || typeof key !== 'string') return null;
  if (key.startsWith('r|')) {
    const clean = cleanRoom(value);
    return clean && roomRecordKey(clean.room) === key ? clean : null;
  }
  if (key.startsWith('p|')) {
    const place = cleanPlace(value);
    // (A room's key is that of the name it is stored under; its official title may differ.)
    return place && key.length <= 100 && (place.room ? key.startsWith('p|r|') : keyOfPlace(place) === key) ? place : null;
  }
  if (key.startsWith('c|')) {
    const title = line(value.title, LIMITS.title);
    const text = string(value.text, LIMITS.card);
    return key.length > 2 && key.length <= 62 && (title || text.trim()) ? { title, text } : null;
  }
  if (!DAY.test(value.day)) return null;
  const entry = cleanEntry({ ...value, id: 'x' });
  if (!entry || entryKey(value.day, entry.room) !== key) return null;
  const commands = entry.commands.reduce((all, command) => merge(all, { learned: [], commands: [command], concepts: [], raw: '' }),
    { ...entry, learned: [], commands: [], concepts: [], raw: '' }).commands;
  return {
    room: entry.room,
    day: value.day,
    learned: firstOf(entry.learned, (each) => low(each.text)),
    commands,
    concepts: firstOf(entry.concepts, (each) => low(each.title)),
    raw: entry.raw,
    ...(entry.of ? { of: entry.of } : {}),
    ...(entry.auto ? { auto: entry.auto } : {}),
  };
}

const sorted = (values) => [...values].sort();
const by = (name) => (a, b) => (a[name] < b[name] ? -1 : a[name] > b[name] ? 1 : 0);

// The order of commands, options and cards is no difference.
function canonical(value) {
  if (value.done !== undefined) return [[value.room, value.done, value.mark, value.asked], [value.sum]];
  if (value.path !== undefined) return [[value.room, value.path, value.module, value.no, value.at], []];
  if (value.day === undefined) return [[value.title, value.text], []];
  const commands = [...value.commands].sort(by('name'));
  return [
    [
      value.room,
      value.day,
      value.learned.map((each) => [each.text, each.ai]),
      commands.map((c) => [c.name, sorted(c.flags), sorted(c.examples)]),
      [...value.concepts].sort(by('title')).map((c) => [c.title, c.text, c.ai]),
      value.raw,
      value.of ?? '',
    ],
    // What a model added.
    [commands.map((c) => [c.ai, sorted(Object.keys(c.aiFlags)).map((flag) => [flag, c.aiFlags[flag]])]), value.auto ?? null],
  ];
}

export function hashOf(value) {
  const [own, added] = canonical(value);
  const core = fingerprint(JSON.stringify(own));
  return `${core}.${fingerprint(JSON.stringify(added))}`;
}
const core = (hash) => String(hash).split('.')[0];

// ------------------------------------------------------------------ the ledger

// {key: {h, t, d?, b?}}: the content's fingerprint, when it changed, whether it
// is deleted, and (on the phone) what both sides last agreed on.

export function cleanLedger(value) {
  const ledger = {};
  for (const [key, each] of Object.entries(object(value) ? value : {})) {
    if (!KIND.test(key) || key.length > 100 || !object(each)) continue;
    ledger[key] = {
      h: string(each.h, HASH),
      t: Number.isFinite(each.t) ? each.t : 0,
      ...(each.d ? { d: true } : {}),
      ...(typeof each.b === 'string' ? { b: each.b.slice(0, HASH) } : {}),
    };
  }
  return ledger;
}

/** Notes in `ledger` what differs in `current` (Map key → {v, date}) from before. */
export function observe(ledger, current, now = Date.now()) {
  for (const [key, { v }] of current) {
    const h = hashOf(v);
    const old = ledger[key];
    if (old && !old.d && old.h === h) continue;
    ledger[key] = { h, t: now, ...(old?.b !== undefined ? { b: old.b } : {}) };
  }
  const dead = [];
  for (const [key, each] of Object.entries(ledger)) {
    if (current.has(key)) continue;
    if (!each.d) Object.assign(each, { d: true, t: now });
    dead.push(key);
  }
  if (dead.length > LIMITS.dead) {
    dead.sort((a, b) => ledger[a].t - ledger[b].t);
    for (const key of dead.slice(0, dead.length - LIMITS.dead)) delete ledger[key];
  }
  return ledger;
}

/** The records as they are sent: Map key → {k, t, h, date, v, b?} or {k, t, d, was, b?}. */
export function recordsOf(ledger, current) {
  const out = new Map();
  for (const [key, each] of Object.entries(ledger)) {
    const base = each.b !== undefined ? { b: each.b } : {};
    const there = current.get(key);
    if (each.d) out.set(key, { k: key, t: each.t, d: true, was: each.h, ...base });
    else if (there) out.set(key, { k: key, t: each.t, h: each.h, date: there.date, v: there.v, ...base });
  }
  return out;
}

/** The other side's list, taken apart carefully. Throws if it is none. */
export function readRecords(list) {
  if (!Array.isArray(list) || list.length > LIMITS.records + LIMITS.dead) throw new Error('Das war kein Logbuch.');
  const out = new Map();
  for (const each of list) {
    if (!object(each) || typeof each.k !== 'string' || !KIND.test(each.k) || each.k.length > 100) continue;
    const base = typeof each.b === 'string' ? { b: each.b.slice(0, HASH) } : {};
    const t = Number.isFinite(each.t) ? each.t : 0;
    if (each.d === true) {
      out.set(each.k, { k: each.k, t, d: true, was: string(each.was, HASH), ...base });
      continue;
    }
    const v = cleanValue(each.k, each.v);
    if (v) out.set(each.k, { k: each.k, t, h: hashOf(v), date: Number.isFinite(each.date) ? each.date : 0, v, ...base });
  }
  return out;
}

// -------------------------------------------------------------------- merging

// Both texts, unless one already holds the other.
const both = (a, b, gap = '\n\n') => (a.includes(b) ? a : b.includes(a) ? b : `${a}${gap}${b}`);

// The model's part of `value`, taken from it or from `other`: the summary of
// the text the entry has now, the explanations of the commands it has.
function withAdded(value, other) {
  if (value.done !== undefined) {
    const sum = [value.sum, other.sum].filter(Boolean).sort((a, b) => b.time - a.time)[0] ?? null;
    return { ...value, sum };
  }
  if (value.day === undefined) return value;
  const auto = [value.auto, other.auto].find((each) => each && each.of === value.of) ?? value.auto ?? other.auto;
  const commands = value.commands.map((command) => {
    const there = other.commands.find((each) => each.name === command.name);
    return there ? { ...command, ai: command.ai || there.ai, aiFlags: { ...there.aiFlags, ...command.aiFlags } } : command;
  });
  const { auto: old, ...rest } = value;
  return { ...rest, commands, ...(auto ? { auto } : {}) };
}

function combine(key, older, newer) {
  if (key.startsWith('r|')) {
    const user = older.mark > newer.mark ? older : newer;
    return cleanValue(key, withAdded({ ...user }, user === newer ? older : newer));
  }
  if (key.startsWith('p|')) {
    // What one side knows and the other does not is kept; else the newer word.
    return cleanValue(key, Object.fromEntries(Object.keys(newer).map((field) => [field, newer[field] || older[field]])));
  }
  if (key.startsWith('c|')) {
    const lost = older.title && low(older.title) !== low(newer.title) ? `${older.title}: ` : '';
    return cleanValue(key, {
      title: newer.title || older.title,
      text: newer.text.includes(older.text) && !lost ? newer.text : both(`${lost}${older.text}`, newer.text),
    });
  }
  const sum = merge({ ...older, concepts: [], raw: '' }, { ...newer, concepts: [], raw: '' });
  const concepts = older.concepts.map((each) => ({ ...each }));
  for (const concept of newer.concepts) {
    const known = concepts.find((each) => low(each.title) === low(concept.title));
    if (!known) concepts.push(concept);
    else Object.assign(known, { text: both(known.text, concept.text, ' · '), ai: known.ai && concept.ai });
  }
  const raw = both(older.raw, newer.raw).trim();
  return cleanValue(key, {
    room: newer.room,
    day: newer.day,
    learned: sum.learned,
    commands: sum.commands,
    concepts,
    raw: raw.slice(-MAX.raw),
    of: newer.of || older.of,
    auto: sum.auto,
  });
}

const record = (key, t, v, date) => ({ k: key, t, h: hashOf(v), date, v });

/**
 * One record from two: `a` and `b` as records (either may be missing), `base`
 * the fingerprint both last agreed on ('dead': agreed to be deleted or gone).
 */
export function decide(a, b, base) {
  if (!a) return b;
  if (!b) return a;
  if (a.d && b.d) return a.t >= b.t ? a : b;
  if (a.d || b.d) {
    const [dead, live] = a.d ? [a, b] : [b, a];
    // (A summary written meanwhile is no reason to bring something back.)
    if (base !== undefined && base !== 'dead') return core(live.h) === core(base) ? dead : live;
    // Never agreed: deleted only if it is the very thing that was deleted later.
    return core(dead.was) === core(live.h) && dead.t >= live.t ? dead : live;
  }
  if (a.h === b.h) return a.t >= b.t ? a : b;
  if (a.h === base) return b;
  if (b.h === base) return a;
  const [older, newer] = a.t <= b.t ? [a, b] : [b, a];
  const date = Math.max(a.date, b.date);
  // One side only had a model add something: the other side's content stands.
  const untouched = base !== undefined && [a, b].find((each) => core(each.h) === core(base));
  const v = untouched
    ? cleanValue(a.k, withAdded((untouched === a ? b : a).v, untouched.v))
    : combine(a.k, older.v, newer.v);
  return record(a.k, newer.t, v, date);
}

/** What `mine` has to change to take in `theirs`: a list of records. */
export function reconcile(mine, theirs, baseOf) {
  const changes = [];
  for (const [key, other] of theirs) {
    const own = mine.get(key);
    const result = decide(own, other, baseOf(key, other));
    const differs = result.d ? Boolean(own) && !own.d : !own || own.d || own.h !== result.h;
    if (differs) changes.push(result);
  }
  return changes;
}

const hashes = (records) => [...records.values()].filter((each) => !each.d).map((each) => `${each.k} ${each.h}`).sort();

/** One word for everything that is there: equal on both sides, nothing to do. */
export const digest = (records) => fingerprint(`${hashes(records).join('\n')}\n#places`);

/**
 * The word of a phone that knows no places (26.0). (The mark above keeps a newer
 * phone's word apart, so that one without any place yet is still sent them.)
 */
export const oldDigest = (records) => fingerprint(hashes(records).filter((each) => !each.startsWith('p|')).join('\n'));

// ------------------------------------------------------------- the phone's side

/** The phone's entries, cards, rooms and places ({key: place}) → Map key → {v, date}. */
export function phoneRecords(entries, cards, rooms = [], places = {}) {
  const groups = new Map();
  for (const entry of [...entries].sort((a, b) => a.date - b.date)) {
    const day = dayOf(entry.date);
    const key = entryKey(day, entry.room);
    const group = groups.get(key);
    if (!group) groups.set(key, { day, date: entry.date, sum: entry });
    else Object.assign(group, { date: entry.date, sum: merge(group.sum, entry) });
  }
  const out = new Map();
  for (const [key, { day, date, sum }] of groups) {
    const v = cleanValue(key, { ...sum, day });
    if (v) out.set(key, { v, date });
  }
  for (const card of cards) {
    const v = cleanValue(cardKey(card.id), card);
    if (v) out.set(cardKey(card.id), { v, date: card.time });
  }
  for (const room of rooms) {
    const key = roomRecordKey(room.room);
    const v = cleanValue(key, room);
    if (v) out.set(key, { v, date: v.mark });
  }
  addPlaces(out, places);
  return out;
}

/** {key: place} into the records of either side. */
export function addPlaces(records, places) {
  for (const [key, place] of Object.entries(places)) {
    const v = cleanValue(key, place);
    if (v) records.set(key, { v, date: 1 });
  }
}

/** Stored places, cleaned. */
export function cleanPlaces(value) {
  const out = {};
  for (const [key, place] of Object.entries(object(value) ? value : {})) {
    const v = key.startsWith('p|') && cleanValue(key, place);
    if (v) out[key] = v;
  }
  return out;
}

/** The changes, made to the phone's entries, cards, rooms and places → new ones. */
export function applyToPhone(entries, cards, changes, rooms = [], places = {}) {
  let nextEntries = [...entries];
  let nextCards = [...cards];
  let nextRooms = [...rooms];
  const nextPlaces = { ...places };
  for (const change of changes) {
    if (change.k.startsWith('p|')) {
      if (change.d) delete nextPlaces[change.k];
      else nextPlaces[change.k] = change.v;
      continue;
    }
    if (change.k.startsWith('r|')) {
      nextRooms = nextRooms.filter((each) => roomRecordKey(each.room) !== change.k);
      if (!change.d) nextRooms.push(change.v);
      continue;
    }
    if (change.k.startsWith('c|')) {
      const id = change.k.slice(2);
      const card = !change.d && { id, ...change.v, time: change.t };
      const at = nextCards.findIndex((each) => each.id === id);
      if (change.d) nextCards = nextCards.filter((each) => each.id !== id);
      else if (at < 0) nextCards.push(card);
      else nextCards[at] = card;
      continue;
    }
    const mine = nextEntries.filter((each) => entryKey(dayOf(each.date), each.room) === change.k);
    nextEntries = nextEntries.filter((each) => !mine.includes(each));
    if (change.d) continue;
    const { day, ...value } = change.v;
    nextEntries.push({ ...value, id: mine[0]?.id ?? newId(), date: mine[0]?.date ?? dateOn(day, change.date) });
  }
  return { entries: nextEntries, cards: nextCards, rooms: nextRooms, places: nextPlaces };
}
