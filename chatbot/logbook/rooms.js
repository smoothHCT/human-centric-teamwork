// The logbook seen room by room, for the phone and the PC: all days of a room
// together, its readable name, and what stands under „Wissen“. Only ways of
// looking: nothing here changes what is stored or synced.

import { dayName } from './store.js';
import { placeKey, roomKey } from './sync.js';

/** One room, however it is spelled. */
export const roomId = (name) => roomKey(name) || String(name).toLowerCase();

/** A name as it stands in a room's address: "defensivesecurityintro". */
export const slugLike = (name) => /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(name);

const bare = (text) => String(text).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/**
 * The address name written properly, as it stands in one of `texts`
 * ("Defensive Security Intro", the page's heading), or ''. Only the very same
 * letters count, and it has to begin with a capital.
 */
export function properName(slug, texts) {
  const want = bare(slug);
  if (!want) return '';
  let best = '';
  let top = 0;
  for (const text of texts) {
    for (const line of String(text ?? '').split('\n')) {
      if (line.length > 600 || !bare(line).includes(want)) continue;
      // (An address or a file name is no heading.)
      const words = line.split(/[\s|>›»•·:,;!?()"„“]+/).filter((each) => !/[/\\]|\.\p{L}/u.test(each))
        .map((each) => each.replace(EDGES, '')).filter(Boolean);
      for (let from = 0; from < words.length; from += 1) {
        let got = '';
        for (let to = from; to < words.length && got.length < want.length; to += 1) {
          got += bare(words[to]);
          if (got !== want) continue;
          const run = words.slice(from, to + 1);
          if (!/^\p{Lu}/u.test(run[0])) continue;
          const name = run.join(' ');
          // Most words with a capital first; a line in capitals only comes last.
          const score = run.filter((each) => /^[\p{Lu}\p{N}]/u.test(each)).length * 10 + run.length - (name === name.toUpperCase() ? 9 : 0);
          if (score > top) [best, top] = [name, score];
        }
      }
    }
  }
  return best;
}

const textsOf = (entry) => [
  entry.raw,
  ...(entry.shots ?? []).map((shot) => shot.text),
  ...entry.learned.map((each) => each.text),
  ...(entry.auto?.points ?? []),
  ...(entry.auto?.concepts ?? []).map((each) => `${each.title}\n${each.text}`),
];

/**
 * Entries → the rooms, the one worked in last first: [{key, stored, name,
 * entries (newest first), date, first}]. `stored` is the spelling that is kept,
 * `name` the one that is shown. `finished`: the room records with their
 * summaries, `names`: proper names found before, {key: {name}}, `places`: where
 * the rooms stand, with their official names.
 */
export function roomsOf(entries, { finished = [], names = {}, places = {} } = {}) {
  const all = new Map();
  for (const entry of [...entries].sort((a, b) => b.date - a.date)) {
    const key = roomId(entry.room);
    if (!all.has(key)) all.set(key, { key, entries: [], date: entry.date });
    const room = all.get(key);
    room.entries.push(entry);
    room.first = entry.date;
  }
  return [...all.values()].map((room) => {
    const stored = room.entries[0].room;
    const official = places[placeKey(stored)]?.room;
    let name = official && !slugLike(official) ? official : room.entries.map((each) => each.room).find((each) => !slugLike(each));
    // (Kept under its old word; shown with the new one.)
    if (name === 'Ohne Raum') name = 'Ohne Room';
    if (!name) {
      const sum = finished.find((each) => roomId(each.room) === room.key)?.sum;
      const known = names[room.key]?.name;
      name = (known && bare(known) === bare(stored) ? known : '')
        || properName(stored, [...room.entries.flatMap(textsOf), sum?.about, ...(sum?.learned ?? [])]) || stored;
    }
    return { ...room, stored, name };
  });
}

const short = (time, now) => {
  const day = dayName(time, now);
  if (day === 'Heute' || day === 'Gestern') return day;
  const year = new Date(time).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' };
  return new Date(time).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...year });
};

/** "Heute", "Dienstag, 29. Dezember" or "27. Dezember – Heute". */
export function datesOf(room, now = Date.now()) {
  if (new Date(room.first).toDateString() === new Date(room.date).toDateString()) return dayName(room.date, now);
  return `${short(room.first, now)} – ${short(room.date, now)}`;
}

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * What stands under „Wissen“, nothing twice: {own: [text] the person's points,
 * ai: [text] the model's, concepts, aiConcepts: [{title, text}]}. Once the room
 * has a summary with learned points, those are the model's words on it, and
 * what it said about single entries is left out.
 */
export function knowledgeOf(entries, sum = null) {
  const oldest = [...entries].sort((a, b) => a.date - b.date);
  const seen = new Set();
  const once = (text) => !seen.has(plain(text)) && Boolean(seen.add(plain(text)));
  const own = oldest.flatMap((entry) => entry.learned.filter((each) => !each.ai).map((each) => each.text)).filter(once);
  const ai = (sum?.learned.length ? sum.learned
    : oldest.flatMap((entry) => [...entry.learned.filter((each) => each.ai).map((each) => each.text), ...(entry.auto?.points ?? [])])).filter(once);
  const titles = new Set();
  const first = (each) => !titles.has(plain(each.title)) && Boolean(titles.add(plain(each.title)));
  const written = oldest.flatMap((entry) => entry.concepts);
  const concepts = written.filter((each) => !each.ai).filter(first);
  const aiConcepts = [...written.filter((each) => each.ai), ...[...oldest].reverse().flatMap((entry) => entry.auto?.concepts ?? [])].filter(first);
  return { own, ai, concepts, aiConcepts };
}
