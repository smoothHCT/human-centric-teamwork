// The logbook's entries, one per room and day, kept on this device only, and the
// whole of it as Markdown. Like the notebooks it never takes the last room in
// the storage: the chats must go on being saved.

import { describe, entryOf, explainFlag } from './commands.js';
import { GROUPS } from './dictionary.js';
import { MAX, cleanEntry, merge, newId } from './entry.js';
import { applyToPhone, cardKey, cleanLedger, cleanPlaces, cleanRoom, cleanValue, dayOf, digest, entryKey, observe, phoneRecords, placeKey, readRecords, reconcile, recordsOf, roomKey } from './sync.js';
import { learnFromTexts, learnOverview, learnRoom } from './thm.js';
import { importantCommands, sameRoom, writer } from './summary.js';

export const KEY = 'logbook';
export const DRAFT = 'logbook.draft'; // an entry not yet saved
export const NAMES = 'logbook.names'; // rooms' names written properly, only for showing
export const LIMIT = 800_000; // characters of everything together, as stored
export const ROOM = 200_000; // characters that stay free for the chats
export const FULL = 'Für das Logbuch ist der Platz voll. Kopiere es dir und lösche alte Einträge.';
export const NO_ROOM = 'Der Speicher ist fast voll. Lösche alte Chats oder Einträge, dann geht es wieder.';
export const AI_MARK = 'von der KI, bitte prüfen';
export { MAX, cleanEntry, merge };

const object = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const unique = (values) => [...new Set(values)];

const dayKey = (time) => new Date(time).toDateString();

/** "Heute", "Gestern" or "Dienstag, 29. Dezember". */
export function dayName(time, now = Date.now()) {
  if (dayKey(time) === dayKey(now)) return 'Heute';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(time) === yesterday.toDateString()) return 'Gestern';
  const year = new Date(time).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' };
  return new Date(time).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', ...year });
}

/** Entries, newest first → [{name, entries}] by day. */
export function byDay(entries, now = Date.now()) {
  const days = [];
  for (const entry of entries) {
    const key = dayKey(entry.date);
    if (days.at(-1)?.key !== key) days.push({ key, name: dayName(entry.date, now), entries: [] });
    days.at(-1).entries.push(entry);
  }
  return days;
}

/**
 * Every command of the logbook once, with all its options and the rooms it
 * came up in: [{name, group, what, ai, flags: [{flag, meaning, ai}], examples,
 * rooms: [{id, room}]}], sorted by group and name.
 */
export function commandsOf(entries) {
  const all = new Map();
  for (const entry of entries) {
    for (const command of entry.commands) {
      if (!all.has(command.name)) all.set(command.name, { name: command.name, flags: [], examples: [], rooms: [], ai: '', aiFlags: {} });
      const each = all.get(command.name);
      each.flags = unique([...each.flags, ...command.flags]);
      each.examples = unique([...each.examples, ...command.examples]);
      each.ai ||= command.ai; // (the newest entry comes first)
      for (const [flag, meaning] of Object.entries(command.aiFlags)) if (!Object.hasOwn(each.aiFlags, flag)) each.aiFlags[flag] = meaning;
      if (!each.rooms.some((room) => sameRoom(room.room, entry.room))) each.rooms.push({ id: entry.id, room: entry.room });
    }
  }
  const order = GROUPS.map(([id]) => id);
  return [...all.values()].map((each) => explained(each))
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.name.localeCompare(b.name, 'de'));
}

/** A stored command with what it means, from the dictionary where it can. */
export function explained(command) {
  const known = describe(command.name);
  return {
    ...command,
    group: known?.group ?? 'other',
    what: known?.what ?? command.ai ?? '',
    byAi: !known && Boolean(command.ai),
    flags: command.flags.map((flag) => {
      const meaning = explainFlag(command.name, flag);
      const guess = command.aiFlags?.[flag] ?? '';
      // (A plain word after an unknown command is no option of the dictionary's.)
      return { flag, meaning: meaning ?? guess, ai: meaning === null && Boolean(guess) };
    }),
  };
}

/** What neither dictionary nor entry can say yet: ["enum4linux", "ls -Z"]. */
export function unknownIn(commands) {
  const out = [];
  for (const command of commands) {
    if (!entryOf(command.name)) out.push(command.name);
    else for (const flag of command.flags) if (explainFlag(command.name, flag) === null) out.push(`${command.name} ${flag}`);
  }
  return out;
}

/** Every concept once, newest wording first: [{title, text, ai, rooms}]. */
export function conceptsOf(entries) {
  const all = new Map();
  for (const entry of entries) {
    for (const concept of [...entry.concepts, ...(entry.auto?.concepts ?? []).map((each) => ({ ...each, ai: true }))]) {
      const key = concept.title.toLowerCase();
      if (!all.has(key)) all.set(key, { ...concept, rooms: [] });
      const rooms = all.get(key).rooms;
      if (!rooms.some((room) => sameRoom(room.room, entry.room))) rooms.push({ id: entry.id, room: entry.room });
    }
  }
  return [...all.values()];
}

// ----------------------------------------------------------------- Markdown

const marked = (ai) => (ai ? ` _(${AI_MARK})_` : '');
const tick = (value) => {
  const fence = value.includes('`') ? '``' : '`';
  return fence === '`' ? `\`${value}\`` : `\`\` ${value} \`\``;
};

function entryText(entry, notes) {
  const out = [`### ${entry.room}`, ''];
  const learned = [...entry.learned, ...(entry.auto?.points ?? []).map((text) => ({ text, ai: true }))];
  if (learned.length) out.push('**Gelernt**', ...learned.map((each) => `- ${each.text}${marked(each.ai)}`), '');
  if (entry.commands.length) {
    out.push('**Befehle**');
    for (const command of entry.commands.map(explained)) {
      out.push(`- ${tick(command.name)}${command.what ? ` – ${command.what}${marked(command.byAi)}` : ''}`);
      for (const { flag, meaning, ai } of command.flags) out.push(`  - ${tick(flag)}${meaning ? `: ${meaning}${marked(ai)}` : ''}`);
      for (const example of command.examples) out.push(`  - Beispiel: ${tick(example)}`);
    }
    out.push('');
  }
  const concepts = [...entry.concepts, ...(entry.auto?.concepts ?? []).map((each) => ({ ...each, ai: true }))];
  if (concepts.length) out.push('**Wissen**', ...concepts.map((each) => `- **${each.title}:** ${each.text}${marked(each.ai)}`), '');
  if (notes && entry.raw) out.push('**Notizen**', '', '~~~~text', entry.raw.replaceAll('~~~~', '~~~'), '~~~~', '');
  return out;
}

// A finished room: the model's summary, and the commands from the dictionary.
function roomText(room, entries) {
  const out = [`### ${room.room}`, ''];
  const sum = room.sum;
  if (sum?.about) out.push('**Worum ging es**', '', sum.about, '');
  if (sum?.learned.length) out.push('**Das habe ich gelernt**', ...sum.learned.map((each) => `- ${each}`), '');
  if (sum && (sum.about || sum.learned.length)) {
    out.push(`_${writer(sum.by)}, bitte prüfen${sum.left ? ` · etwa ${sum.left} % des Textes wurden nicht gelesen` : ''}_`, '');
  }
  const commands = importantCommands(entries.filter((entry) => sameRoom(entry.room, room.room)));
  if (commands.length) out.push('**Wichtige Befehle**', ...commands.map((each) => `- ${tick(each.name)}${each.what ? ` – ${each.what}` : ''}`), '');
  return out;
}

/** Entries (newest first) as Markdown. Without `notes` it stays short. */
export function markdown(entries, { notes = true, cards = [], rooms = [] } = {}) {
  const out = ['# Logbuch', ''];
  const finished = rooms.filter((room) => room.done);
  if (finished.length) out.push('## Abgeschlossene Rooms', '', ...finished.flatMap((room) => roomText(room, entries)));
  for (const day of byDay(entries, 0)) {
    out.push(`## ${new Date(day.entries[0].date).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`, '');
    for (const entry of day.entries) out.push(...entryText(entry, notes));
  }
  if (cards.length) out.push('## Wissen', '', ...cards.flatMap((card) => [`### ${card.title || 'Ohne Titel'}`, '', card.text.trim(), '']));
  return `${out.join('\n').trimEnd()}\n`;
}

// ------------------------------------------------------------------ the store

const cleanCard = (value) => {
  const clean = object(value) && typeof value.id === 'string' && cleanValue(cardKey(value.id), value);
  return clean ? { id: value.id, ...clean, time: Number.isFinite(value.time) ? value.time : 0 } : null;
};

/** Every change returns { ok, error?, id? }: a change that does not fit is not made. */
export function createStore(storage = globalThis.localStorage, clock = Date.now) {
  let data = [];
  let cards = []; // written on the PC; they come with the sync
  let rooms = []; // finished ones, with their summaries
  let places = {}; // where rooms and modules stand: Path, Module (thm.js)
  let learnAll = true; // nothing was learned from the stored text yet
  let ledger = {}; // for the sync, see sync.js
  let stored = null;
  try {
    stored = storage?.getItem(KEY) ?? null;
    if (stored !== null) {
      const saved = JSON.parse(stored);
      data = list(saved?.entries).map(cleanEntry).filter(Boolean).slice(0, MAX.entries);
      cards = list(saved?.cards).map(cleanCard).filter(Boolean);
      rooms = list(saved?.rooms).map(cleanRoom).filter(Boolean);
      ledger = cleanLedger(saved?.sync);
      places = cleanPlaces(saved?.places);
      learnAll = saved?.thm !== 1;
    }
  } catch (error) {
    console.error(error);
    try {
      storage?.setItem(`${KEY}.broken`, stored); // for whoever can repair it
    } catch (full) {
      console.error(full);
    }
  }

  // Once, for what was photographed before there were paths.
  if (learnAll) learnFromTexts(places, data.map((entry) => ({ text: entry.raw, room: entry.room })));

  observe(ledger, phoneRecords(data, cards, rooms, places), clock()); // so that deleting it is noticed

  // Everything is stored as one, the ledger with what it speaks of: lost
  // entries can then never look like deleted ones.
  function write(entries, nextCards = cards, nextLedger = structuredClone(ledger), nextRooms = rooms, nextPlaces = places) {
    observe(nextLedger, phoneRecords(entries, nextCards, nextRooms, nextPlaces), clock());
    const json = JSON.stringify({ v: 1, thm: 1, entries, cards: nextCards, rooms: nextRooms, places: nextPlaces, sync: nextLedger });
    const before = storage?.getItem(KEY) ?? null;
    const grows = json.length > (before?.length ?? 0);
    // (What makes it smaller is always allowed.)
    if (json.length > LIMIT && grows) return FULL;
    try {
      storage?.setItem(KEY, json);
      if (grows) { // is there still room for the chats afterwards?
        storage?.setItem(`${KEY}.room`, 'x'.repeat(ROOM));
        storage?.removeItem(`${KEY}.room`);
      }
      data = entries;
      cards = nextCards;
      rooms = nextRooms;
      places = nextPlaces;
      ledger = nextLedger;
      snapshot = null;
      changed();
      return '';
    } catch (error) {
      console.error(error);
      try {
        storage?.removeItem(`${KEY}.room`);
        if (before === null) storage?.removeItem(KEY);
        else storage?.setItem(KEY, before);
      } catch (again) {
        console.error(again);
      }
      return NO_ROOM;
    }
  }

  const done = (error, id) => (error ? { ok: false, error } : { ok: true, id });
  const listeners = new Set();
  let snapshot = null; // outgoing(), kept while nothing changes: the rounds cost little
  let quiet = false; // while the other device's changes are written
  const changed = () => {
    if (!quiet) listeners.forEach((listener) => listener());
  };

  /** What there is now, as records for the other side. */
  function records() {
    const current = phoneRecords(data, cards, rooms, places);
    observe(ledger, current, clock()); // what was kept before there was a sync
    return recordsOf(ledger, current);
  }

  // Both sides have `record` now: that is what later changes are measured from.
  function agree(next, key, record) {
    if (!next[key]) return;
    if (record.d) delete next[key].b;
    else next[key].b = record.h;
  }

  return {
    entries: () => structuredClone(data).sort((a, b) => b.date - a.date),
    cards: () => structuredClone(cards).sort((a, b) => b.time - a.time),
    get: (id) => structuredClone(data.find((entry) => entry.id === id) ?? null),
    /** Told after every change made here (not after one from the other side). */
    watch(listener) {
      listeners.add(listener);
    },

    add(value) {
      const entry = cleanEntry({ ...value, id: '', date: clock() });
      if (!entry) return done('Wie heißt der Room?');
      const old = data.find((each) => sameRoom(each.room, entry.room) && dayKey(each.date) === dayKey(entry.date));
      if (old) {
        const both = { ...merge(old, entry), date: entry.date };
        return done(write(data.map((each) => (each === old ? both : each))), old.id);
      }
      if (data.length >= MAX.entries) return done(FULL);
      return done(write([...data, entry]), entry.id);
    },
    update(id, value) {
      const old = data.find((entry) => entry.id === id);
      const entry = old && cleanEntry({ of: old.of, auto: old.auto, ...value, id, date: old.date });
      if (!entry) return done(old ? 'Wie heißt der Room?' : 'Das gibt es nicht mehr.');
      const next = data.map((each) => (each === old ? entry : each));
      // A room that got another name takes its summary along.
      const moved = sameRoom(old.room, entry.room) || next.some((each) => sameRoom(each.room, old.room)) ? rooms
        : rooms.map((each) => (sameRoom(each.room, old.room) ? { ...each, room: entry.room } : each));
      // And it stays where it stood.
      const where = places[placeKey(old.room)];
      const there = { ...places };
      if (where && moved !== rooms && roomKey(old.room) !== roomKey(entry.room) && !there[placeKey(entry.room)]) {
        delete there[placeKey(old.room)];
        there[placeKey(entry.room)] = { ...where, room: entry.room };
      }
      return done(write(next, cards, structuredClone(ledger), moved, there), id);
    },

    // ------------------------------------------------------------ paths

    places: () => structuredClone(places),
    /**
     * What a photo or a text showed of Paths and Modules (readThm's crumbs and
     * overview), `room` the name it is saved under. Nothing is made up.
     */
    learn({ crumbs = [], overview = null }, room = '') {
      const next = structuredClone(places);
      let changed = overview ? learnOverview(next, overview) : false;
      for (const crumb of crumbs) {
        const stored = !crumb.room || (room && roomKey(crumb.room) === roomKey(room)) || crumbs.length === 1 ? room || crumb.room : crumb.room;
        // (A name of one's own stays; the official one only spells it.)
        if (stored && learnRoom(next, stored, { ...crumb, title: roomKey(crumb.room) === roomKey(stored) ? crumb.room : '' })) changed = true;
      }
      return done(changed ? write(data, cards, structuredClone(ledger), rooms, next) : '');
    },

    // ------------------------------------------------------------- finished rooms

    rooms: () => structuredClone(rooms),
    room: (name) => structuredClone(rooms.find((each) => sameRoom(each.room, name)) ?? null),
    /** „Room abgeschlossen“, and back: closing it again asks for a new summary. */
    finish(name, over = true) {
      const old = rooms.find((each) => sameRoom(each.room, name));
      const room = cleanRoom({ sum: null, asked: 0, ...old, room: old?.room ?? name, done: over, mark: clock(), ...(over ? { asked: clock() } : {}) });
      if (!room) return done('Wie heißt der Room?');
      return done(write(data, cards, structuredClone(ledger), [...rooms.filter((each) => each !== old), room]));
    },
    setSummary(name, sum) {
      const old = rooms.find((each) => sameRoom(each.room, name));
      if (!old) return done('Das gibt es nicht mehr.');
      const room = cleanRoom({ ...old, sum: { time: clock(), ...sum } });
      return done(write(data, cards, structuredClone(ledger), rooms.map((each) => (each === old ? room : each))));
    },
    /**
     * What a model wrote about the screenshot text of the entry with this
     * record key; `explained` are its words on commands the dictionary lacks.
     * Nothing of the person's is touched.
     */
    setAuto(key, auto, explained = {}) {
      const mine = data.filter((each) => entryKey(dayOf(each.date), each.room) === key);
      if (!mine.some((each) => each.of === auto.of)) return done('Das gibt es nicht mehr.');
      const next = data.map((each) => {
        if (!mine.includes(each)) return each;
        const commands = each.commands.map((command) => {
          const flags = command.flags.map((flag) => [flag, explained[`${command.name} ${flag}`]]).filter(([, meaning]) => meaning);
          return { ...command, ai: explained[command.name] || command.ai, aiFlags: { ...command.aiFlags, ...Object.fromEntries(flags) } };
        });
        return cleanEntry({ ...each, commands, auto });
      });
      return done(write(next));
    },
    remove(id) {
      const next = data.filter((entry) => entry.id !== id);
      // With a room's last entry goes what was written about the room.
      const left = rooms.filter((room) => next.some((entry) => sameRoom(entry.room, room.room)));
      return done(write(next, cards, structuredClone(ledger), left));
    },
    updateCard(id, value) {
      const card = cleanCard({ ...value, id, time: clock() });
      if (!card) return done('Die Karte ist leer.');
      return done(write(data, [...cards.filter((each) => each.id !== id), card]), id);
    },
    removeCard: (id) => done(write(data, cards.filter((each) => each.id !== id))),
    removeAll() {
      const result = done(write([], [], structuredClone(ledger), [], {}));
      try {
        storage?.removeItem(`${KEY}.broken`);
        storage?.removeItem(NAMES);
      } catch (error) {
        console.error(error);
      }
      return result;
    },

    // ------------------------------------------------------------- the sync

    /** → {records, sum}: what goes to the PC. */
    outgoing() {
      if (!snapshot) {
        const all = records();
        snapshot = { records: [...all.values()], sum: digest(all) };
      }
      return snapshot;
    },
    /** The PC has exactly what was sent. */
    same(sent) {
      const next = structuredClone(ledger);
      for (const record of sent) agree(next, record.k, record);
      if (JSON.stringify(next) === JSON.stringify(ledger)) return done('');
      quiet = true;
      const error = write(data, cards, next);
      quiet = false;
      return done(error);
    },
    /**
     * The PC's answer to `sent`. All of it is taken in or nothing.
     * → {ok, error?, changed: whether anything looks different now}
     */
    receive(answer, sent) {
      let theirs;
      try {
        theirs = readRecords(answer);
      } catch (error) {
        return { ok: false, error: error.message };
      }
      const gone = new Map(sent.map((each) => [each.k, each.d ? 'dead' : each.h]));
      const changes = reconcile(records(), theirs, (key) => gone.get(key));
      const next = applyToPhone(data, cards, changes, rooms, places);
      if (next.entries.length > MAX.entries) return { ok: false, error: FULL };
      const marks = structuredClone(ledger);
      observe(marks, phoneRecords(next.entries, next.cards, next.rooms, next.places), clock());
      for (const change of changes) if (marks[change.k]) marks[change.k].t = change.t; // when it was really made
      for (const [key, record] of theirs) agree(marks, key, record);
      if (!changes.length && JSON.stringify(marks) === JSON.stringify(ledger)) return { ok: true, changed: false };
      quiet = true;
      const error = write(next.entries, next.cards, marks, next.rooms, next.places);
      quiet = false;
      return error ? { ok: false, error } : { ok: true, changed: changes.length > 0 };
    },
    /** A new or removed pairing: nothing is agreed any more. */
    unpair() {
      const next = structuredClone(ledger);
      for (const each of Object.values(next)) delete each.b;
      quiet = true;
      write(data, cards, next);
      quiet = false;
    },

    // ------------------------------------------------------------- shown names

    /**
     * Proper names found in the PC's screenshot text, {room key: {name, of}};
     * `of` are the texts that were looked through. Only for showing: what is
     * stored and synced keeps the name it has.
     */
    names() {
      try {
        const names = JSON.parse(storage?.getItem(NAMES));
        return object(names) ? names : {};
      } catch {
        return {};
      }
    },
    learnName(key, name, of = []) {
      const names = this.names();
      names[key] = { name: name || names[key]?.name || '', of: unique([...list(names[key]?.of), ...of]).slice(-40) };
      try {
        storage?.setItem(NAMES, JSON.stringify(names));
      } catch (error) {
        console.error(error); // full: looked for again another time
      }
    },

    // The entry being written survives the app being closed for the camera.
    draft() {
      try {
        const draft = JSON.parse(storage?.getItem(DRAFT));
        return object(draft) ? draft : null;
      } catch {
        return null;
      }
    },
    keepDraft(draft) {
      try {
        if (draft) storage?.setItem(DRAFT, JSON.stringify(draft));
        else storage?.removeItem(DRAFT);
      } catch (error) {
        console.error(error); // full: it holds as long as the app is open
      }
    },
  };
}
