// The logbook's entries, one per room and day, kept on this device only, and the
// whole of it as Markdown. Like the notebooks it never takes the last room in
// the storage: the chats must go on being saved.

import { describe, entryOf, explainFlag } from './commands.js';
import { GROUPS } from './dictionary.js';

export const KEY = 'logbook';
export const DRAFT = 'logbook.draft'; // an entry not yet saved
export const LIMIT = 800_000; // characters of everything together, as stored
export const ROOM = 200_000; // characters that stay free for the chats
export const MAX = { entries: 500, room: 60, raw: 40_000, learned: 30, point: 200, commands: 80, flags: 30, examples: 5, line: 200, concepts: 20, title: 40, card: 300, explanation: 160 };
export const FULL = 'Für das Logbuch ist der Platz voll. Kopiere es dir und lösche alte Einträge.';
export const NO_ROOM = 'Der Speicher ist fast voll. Lösche alte Chats oder Einträge, dann geht es wieder.';
export const AI_MARK = 'von der KI, bitte prüfen';

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const line = (value, max) => text(value, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const object = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const unique = (values) => [...new Set(values)];
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

let count = 0;
const newId = () => `${Date.now().toString(36)}-${(count += 1).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function cleanCommand(value) {
  const name = object(value) ? line(value.name, 41) : '';
  if (!name) return null;
  const aiFlags = [];
  for (const [flag, meaning] of Object.entries(object(value.aiFlags) ? value.aiFlags : {}).slice(0, MAX.flags)) {
    if (flag !== '__proto__' && flag.length <= 40 && line(meaning, MAX.explanation)) aiFlags.push([flag, line(meaning, MAX.explanation)]);
  }
  return {
    name,
    flags: unique(list(value.flags).map((flag) => line(flag, 40)).filter(Boolean)).slice(0, MAX.flags),
    examples: unique(list(value.examples).map((each) => line(each, MAX.line)).filter(Boolean)).slice(0, MAX.examples),
    ai: line(value.ai, MAX.explanation), // the model's sentence on a command the dictionary lacks
    aiFlags: Object.fromEntries(aiFlags),
  };
}

export function cleanEntry(value) {
  if (!object(value)) return null;
  const room = line(value.room, MAX.room);
  if (!room) return null;
  return {
    id: text(value.id, 60) || newId(),
    room,
    date: Number.isFinite(value.date) ? value.date : 0,
    learned: list(value.learned).map((each) => ({ text: line(each?.text, MAX.point), ai: Boolean(each?.ai) })).filter((each) => each.text).slice(0, MAX.learned),
    commands: list(value.commands).map(cleanCommand).filter(Boolean).slice(0, MAX.commands),
    concepts: list(value.concepts).map((each) => ({ title: line(each?.title, MAX.title), text: line(each?.text, MAX.card), ai: Boolean(each?.ai) }))
      .filter((each) => each.title && each.text).slice(0, MAX.concepts),
    raw: text(value.raw, MAX.raw).trim(),
  };
}

/** The same room on the same day, told twice, is one entry. */
export function merge(old, more) {
  const learned = [...old.learned];
  for (const point of more.learned) if (!learned.some((each) => same(each.text, point.text))) learned.push(point);
  const commands = old.commands.map((each) => ({ ...each }));
  for (const command of more.commands) {
    const known = commands.find((each) => each.name === command.name);
    if (!known) commands.push(command);
    else {
      known.flags = unique([...known.flags, ...command.flags]);
      known.examples = unique([...known.examples, ...command.examples]);
      known.ai = command.ai || known.ai;
      known.aiFlags = { ...known.aiFlags, ...command.aiFlags };
    }
  }
  const concepts = old.concepts.filter((each) => !more.concepts.some((other) => same(other.title, each.title)));
  const raw = [old.raw, more.raw].filter(Boolean).join('\n\n');
  return cleanEntry({
    ...old,
    learned,
    commands,
    concepts: [...concepts, ...more.concepts],
    raw: raw.length > MAX.raw ? raw.slice(raw.length - MAX.raw) : raw,
  });
}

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
      if (!each.rooms.some((room) => same(room.room, entry.room))) each.rooms.push({ id: entry.id, room: entry.room });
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
    for (const concept of entry.concepts) {
      const key = concept.title.toLowerCase();
      if (!all.has(key)) all.set(key, { ...concept, rooms: [] });
      const rooms = all.get(key).rooms;
      if (!rooms.some((room) => same(room.room, entry.room))) rooms.push({ id: entry.id, room: entry.room });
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
  if (entry.learned.length) out.push('**Gelernt**', ...entry.learned.map((each) => `- ${each.text}${marked(each.ai)}`), '');
  if (entry.commands.length) {
    out.push('**Befehle**');
    for (const command of entry.commands.map(explained)) {
      out.push(`- ${tick(command.name)}${command.what ? ` – ${command.what}${marked(command.byAi)}` : ''}`);
      for (const { flag, meaning, ai } of command.flags) out.push(`  - ${tick(flag)}${meaning ? `: ${meaning}${marked(ai)}` : ''}`);
      for (const example of command.examples) out.push(`  - Beispiel: ${tick(example)}`);
    }
    out.push('');
  }
  if (entry.concepts.length) out.push('**Wissen**', ...entry.concepts.map((each) => `- **${each.title}:** ${each.text}${marked(each.ai)}`), '');
  if (notes && entry.raw) out.push('**Notizen**', '', '~~~~text', entry.raw.replaceAll('~~~~', '~~~'), '~~~~', '');
  return out;
}

/** Entries (newest first) as Markdown. Without `notes` it stays short. */
export function markdown(entries, { notes = true } = {}) {
  const out = ['# Logbuch', ''];
  for (const day of byDay(entries, 0)) {
    out.push(`## ${new Date(day.entries[0].date).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`, '');
    for (const entry of day.entries) out.push(...entryText(entry, notes));
  }
  return `${out.join('\n').trimEnd()}\n`;
}

// ------------------------------------------------------------------ the store

/** Every change returns { ok, error?, id? }: a change that does not fit is not made. */
export function createStore(storage = globalThis.localStorage, clock = Date.now) {
  let data = [];
  let stored = null;
  try {
    stored = storage?.getItem(KEY) ?? null;
    if (stored !== null) data = list(JSON.parse(stored)?.entries).map(cleanEntry).filter(Boolean).slice(0, MAX.entries);
  } catch (error) {
    console.error(error);
    try {
      storage?.setItem(`${KEY}.broken`, stored); // for whoever can repair it
    } catch (full) {
      console.error(full);
    }
  }

  function write(entries) {
    const json = JSON.stringify({ v: 1, entries });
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

  return {
    entries: () => structuredClone(data).sort((a, b) => b.date - a.date),
    get: (id) => structuredClone(data.find((entry) => entry.id === id) ?? null),

    add(value) {
      const entry = cleanEntry({ ...value, id: '', date: clock() });
      if (!entry) return done('Wie heißt der Raum?');
      const old = data.find((each) => same(each.room, entry.room) && dayKey(each.date) === dayKey(entry.date));
      if (old) {
        const both = { ...merge(old, entry), date: entry.date };
        return done(write(data.map((each) => (each === old ? both : each))), old.id);
      }
      if (data.length >= MAX.entries) return done(FULL);
      return done(write([...data, entry]), entry.id);
    },
    update(id, value) {
      const old = data.find((entry) => entry.id === id);
      const entry = old && cleanEntry({ ...value, id, date: old.date });
      if (!entry) return done(old ? 'Wie heißt der Raum?' : 'Das gibt es nicht mehr.');
      return done(write(data.map((each) => (each === old ? entry : each))), id);
    },
    remove: (id) => done(write(data.filter((entry) => entry.id !== id))),
    removeAll() {
      const result = done(write([]));
      try {
        storage?.removeItem(`${KEY}.broken`);
      } catch (error) {
        console.error(error);
      }
      return result;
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
