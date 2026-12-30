// The notebooks, their sources, chats and what the learner marked in them,
// kept on this device under a key of their own. Together they stay under LIMIT
// characters, and they never take the last room in the storage: memory.js
// drops old chats when it is full, and notebooks must not bring that about.

import { webAddress } from './web.js';

export const KEY = 'notebooks';
export const LIMIT = 1_000_000; // characters of everything together, as stored
export const ROOM = 200_000; // characters that stay free for the chats
export const MAX = {
  books: 30, sources: 20, text: 60_000, name: 60, title: 80,
  marks: 300, note: 500, lines: 200, label: 80, term: 60, terms: 300, sentence: 1500, question: 500,
  chats: 20, turns: 30, answer: 400,
};
const KINDS = ['text', 'file', 'photo', 'pdf', 'learn', 'web', 'report'];
export const FULL = 'Für Notizbücher ist der Platz voll. Lösche eine Quelle oder ein Notizbuch, die du nicht mehr brauchst.';
export const NO_ROOM = 'Der Speicher ist fast voll. Lösche alte Chats oder Notizbücher, dann geht es wieder.';

export const emptyNet = () => ({ lines: [], removed: [], names: {}, pinned: [] });

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const number = (value) => (Number.isFinite(value) ? value : 0);
const line = (value, max) => text(value, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const object = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

let count = 0;
export const newId = () => `${Date.now().toString(36)}-${(count += 1).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * A pasted or recognised text as it is kept: lines that a page or a PDF has
 * broken in the middle of a sentence are one line again, so that sentences
 * stay whole. Paragraphs, lists and headings stay.
 */
export function tidyText(value) {
  const out = [];
  let width = 0; // of the line before, as it was
  for (const raw of String(value).replace(/\r\n?/g, '\n').split('\n')) {
    const now = raw.replace(/[\t\u00a0 ]+/g, ' ').trim();
    const before = out.at(-1);
    if (now && before && !/^(?:[-*•–]|\d{1,3}[.)])\s/.test(now)) {
      const open = !/[.!?:…]["“”»)]*$/.test(before);
      if (/\p{L}-$/u.test(before) && /^\p{Ll}/u.test(now)) {
        // "Foto-" / "synthese", but "Ein-" / "und Ausgang".
        out[out.length - 1] = /^(?:und|oder|bzw)\b/.test(now) ? `${before} ${now}` : before.slice(0, -1) + now;
        width = now.length;
        continue;
      }
      if (open && (/^\p{Ll}/u.test(now) || /,$/.test(before) || width >= 55)) {
        out[out.length - 1] = `${before} ${now}`;
        width = now.length;
        continue;
      }
    }
    out.push(now);
    width = now.length;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ------------------------------------------------ checking what was stored

export function cleanNet(value) {
  const net = object(value) ? value : {};
  const names = {};
  for (const [term, shown] of Object.entries(object(net.names) ? net.names : {}).slice(0, MAX.terms)) {
    // (Never a key that would change the object itself.)
    if (term === '__proto__' || term.length > MAX.term || typeof shown !== 'string') continue;
    names[term] = shown.slice(0, MAX.term);
  }
  const words = (values) => list(values).filter((each) => typeof each === 'string' && each && each.length <= MAX.term).slice(0, MAX.terms);
  return {
    lines: list(net.lines).filter((each) => object(each) && typeof each.a === 'string' && each.a && typeof each.b === 'string' && each.b)
      .slice(0, MAX.lines).map((each) => ({
        a: each.a.slice(0, MAX.term),
        b: each.b.slice(0, MAX.term),
        label: text(each.label, MAX.label),
        // (null is the net's mark for a guess without a sentence.)
        source: each.source === null ? null : text(each.source, 60),
        sentence: Number.isInteger(each.sentence) ? each.sentence : text(each.sentence, MAX.sentence),
      })),
    removed: words(net.removed),
    names,
    pinned: words(net.pinned),
  };
}

function cleanSource(value) {
  if (!object(value) || typeof value.id !== 'string' || !value.id || typeof value.text !== 'string' || !value.text.trim()) return null;
  const source = {
    id: value.id.slice(0, 60),
    title: line(value.title, MAX.title) || 'Quelle',
    kind: KINDS.includes(value.kind) ? value.kind : 'text',
    text: value.text.slice(0, MAX.text),
    on: value.on !== false,
    added: number(value.added),
  };
  // Where a web page came from, and when.
  if (source.kind === 'web') Object.assign(source, { url: webAddress(value.url), fetched: number(value.fetched) });
  return source;
}

// One question and what was answered. Of the proof only the sentences are
// kept; the paragraph around them is read from the source again.
function cleanTurn(value, known) {
  if (!object(value) || !['done', 'none', 'gone', 'web'].includes(value.state)) return null;
  const q = line(value.q, MAX.question);
  if (!q) return null;
  // An answer from the web, with the pages' own sentences as its proof.
  if (value.state === 'web') {
    const refs = list(value.refs)
      .filter((each) => object(each) && webAddress(each.url) && typeof each.sentence === 'string' && each.sentence)
      .slice(0, 3).map((each) => ({ url: webAddress(each.url), title: line(each.title, MAX.title), sentence: each.sentence.slice(0, MAX.sentence) }));
    return refs.length ? { q, state: 'web', refs, answer: text(value.answer, MAX.answer) } : null;
  }
  const refs = value.state !== 'done' ? [] : list(value.refs)
    .filter((each) => object(each) && known.has(each.source) && typeof each.sentence === 'string' && each.sentence)
    .slice(0, 3).map((each) => ({ source: each.source, sentence: each.sentence.slice(0, MAX.sentence) }));
  const state = value.state === 'done' && !refs.length ? 'gone' : value.state;
  return { q, state, refs, answer: state === 'done' ? text(value.answer, MAX.answer) : '' };
}

function cleanChat(value, known) {
  if (!object(value) || typeof value.id !== 'string' || !value.id) return null;
  const turns = list(value.turns).map((each) => cleanTurn(each, known)).filter(Boolean).slice(-MAX.turns);
  if (!turns.length) return null;
  return { id: value.id.slice(0, 60), title: line(value.title, MAX.title) || turns[0].q.slice(0, MAX.title), updated: number(value.updated), turns };
}

function cleanBook(value) {
  if (!object(value) || typeof value.id !== 'string' || !value.id) return null;
  const sources = list(value.sources).map(cleanSource).filter(Boolean).slice(0, MAX.sources);
  const known = new Set(sources.map((source) => source.id));
  return {
    id: value.id.slice(0, 60),
    name: line(value.name, MAX.name) || 'Notizbuch',
    created: number(value.created),
    updated: number(value.updated),
    asked: number(value.asked),
    last: line(value.last, MAX.question),
    sources,
    marks: list(value.marks)
      .filter((each) => object(each) && typeof each.id === 'string' && known.has(each.source) && typeof each.sentence === 'string' && each.sentence)
      .slice(0, MAX.marks)
      .map((each) => ({
        id: each.id.slice(0, 60),
        source: each.source,
        sentence: each.sentence.slice(0, MAX.sentence),
        kind: ['keep', 'unclear'].includes(each.kind) ? each.kind : '',
        note: text(each.note, MAX.note),
      })),
    chats: list(value.chats).map((each) => cleanChat(each, known)).filter(Boolean).slice(0, MAX.chats),
    net: cleanNet(value.net),
  };
}

/** Whatever was stored, as books that can be shown. */
export function cleanData(value) {
  return { v: 1, books: list(value?.books).map(cleanBook).filter(Boolean).slice(0, MAX.books) };
}

// ------------------------------------------------------------------ the store

/** Every change returns { ok, error?, id? }: a change that does not fit is not made. */
export function createStore(storage = globalThis.localStorage) {
  let data = { v: 1, books: [] };
  let stored = null;
  try {
    stored = storage?.getItem(KEY) ?? null;
    if (stored !== null) data = cleanData(JSON.parse(stored));
  } catch (error) {
    console.error(error);
    try {
      storage?.setItem(`${KEY}.broken`, stored); // for whoever can repair it
    } catch (full) {
      console.error(full);
    }
  }

  // Writes, or leaves the storage as it was and says why.
  function write(json) {
    const before = storage?.getItem(KEY) ?? null;
    const grows = json.length > (before?.length ?? 0);
    try {
      storage?.setItem(KEY, json);
      if (grows) {
        // Is there still room for the chats afterwards?
        storage?.setItem(`${KEY}.room`, 'x'.repeat(ROOM));
        storage?.removeItem(`${KEY}.room`);
      }
      return true;
    } catch (error) {
      console.error(error);
      try {
        storage?.removeItem(`${KEY}.room`);
        if (before === null) storage?.removeItem(KEY);
        else storage?.setItem(KEY, before);
      } catch (again) {
        console.error(again);
      }
      return false;
    }
  }

  function change(edit) {
    const next = structuredClone(data);
    const result = edit(next);
    if (result?.error) return { ok: false, error: result.error };
    const json = JSON.stringify(next);
    const size = JSON.stringify(data).length;
    // (What makes it smaller is always allowed.)
    if (json.length > LIMIT && json.length > size) return { ok: false, error: FULL };
    if (!write(json)) return { ok: false, error: NO_ROOM };
    data = next;
    return { ok: true, id: result?.id };
  }

  const bookIn = (all, id) => all.books.find((book) => book.id === id);
  const gone = { error: 'Das gibt es nicht mehr.' };
  const inBook = (id, edit) => change((all) => {
    const book = bookIn(all, id);
    if (!book) return gone;
    const result = edit(book);
    book.updated = Date.now();
    return result;
  });

  return {
    books: () => structuredClone(data.books).sort((a, b) => b.updated - a.updated),
    book: (id) => structuredClone(bookIn(data, id) ?? null),
    size: () => JSON.stringify(data).length,

    addBook(name) {
      return change((all) => {
        if (all.books.length >= MAX.books) return { error: `Mehr als ${MAX.books} Notizbücher gehen nicht.` };
        const id = newId();
        const now = Date.now();
        all.books.push({ id, name: line(name, MAX.name) || 'Notizbuch', created: now, updated: now, asked: 0, last: '', sources: [], marks: [], chats: [], net: emptyNet() });
        return { id };
      });
    },
    renameBook: (id, name) => inBook(id, (book) => { book.name = line(name, MAX.name) || book.name; }),
    removeBook: (id) => change((all) => { all.books = all.books.filter((book) => book.id !== id); }),
    removeAll() {
      const result = change((all) => { all.books = []; });
      try { storage?.removeItem(`${KEY}.broken`); } catch (error) { console.error(error); }
      return result;
    },

    addSource(bookId, { title = '', kind = 'text', text: content = '', url, fetched }) {
      const tidy = tidyText(content);
      if (!tidy) return { ok: false, error: 'Da ist noch kein Text.' };
      if (tidy.length > MAX.text) {
        return { ok: false, error: `Das ist zu lang für eine Quelle (höchstens ${MAX.text.toLocaleString('de-DE')} Zeichen). Teile den Text.` };
      }
      return inBook(bookId, (book) => {
        if (book.sources.length >= MAX.sources) return { error: `Mehr als ${MAX.sources} Quellen passen nicht in ein Notizbuch.` };
        const id = newId();
        const first = line(tidy.split('\n')[0], 40);
        const source = cleanSource({ id, title: line(title, MAX.title) || first || 'Quelle', kind, text: tidy, added: Date.now(), url, fetched });
        book.sources.push(source);
        return { id };
      });
    },
    renameSource: (bookId, id, title) => inBook(bookId, (book) => {
      const source = book.sources.find((each) => each.id === id);
      if (!source) return gone;
      source.title = line(title, MAX.title) || source.title;
      return undefined;
    }),
    useSource: (bookId, id, on) => inBook(bookId, (book) => {
      const source = book.sources.find((each) => each.id === id);
      if (source) source.on = Boolean(on);
    }),
    removeSource: (bookId, id) => inBook(bookId, (book) => {
      book.sources = book.sources.filter((each) => each.id !== id);
      book.marks = book.marks.filter((each) => each.source !== id);
      // Its sentences go out of the chats too.
      for (const turn of book.chats.flatMap((chat) => chat.turns)) {
        if (turn.state === 'web' || !turn.refs.some((ref) => ref.source === id)) continue;
        turn.refs = turn.refs.filter((ref) => ref.source !== id);
        if (!turn.refs.length) Object.assign(turn, { state: 'gone', answer: '' });
      }
      // A line the learner drew stays; only its proof is gone.
      for (const each of book.net.lines) if (each.source === id) Object.assign(each, { source: null, sentence: '' });
    }),

    /** Sets what is noted at a sentence; with neither kind nor note it is taken away. */
    mark: (bookId, sourceId, sentence, patch) => inBook(bookId, (book) => {
      if (!book.sources.some((each) => each.id === sourceId)) return gone;
      const at = book.marks.findIndex((each) => each.source === sourceId && each.sentence === sentence);
      const mark = { id: newId(), source: sourceId, sentence, kind: '', note: '', ...book.marks[at], ...patch };
      mark.note = text(mark.note, MAX.note).trim();
      if (!mark.kind && !mark.note) {
        if (at >= 0) book.marks.splice(at, 1);
      } else if (at >= 0) book.marks[at] = mark;
      else if (book.marks.length >= MAX.marks) return { error: `Mehr als ${MAX.marks} Stellen gehen nicht.` };
      else book.marks.push(mark);
      return undefined;
    }),

    /**
     * Keeps a question and its answer at the end of a chat (which begins with
     * it). Old turns go when there are too many, or when the space is used up.
     */
    saveTurn(bookId, chatId, turn) {
      for (let keep = MAX.turns; ; keep = Math.floor(keep / 2)) {
        const result = inBook(bookId, (book) => {
          let chat = book.chats.find((each) => each.id === chatId);
          if (!chat) {
            if (book.chats.length >= MAX.chats) return { error: `Mehr als ${MAX.chats} Chats gehen nicht. Lösche einen.` };
            chat = { id: chatId, title: line(turn.q, MAX.title), updated: 0, turns: [] };
            book.chats.push(chat);
          }
          const clean = cleanTurn(turn, new Set(book.sources.map((source) => source.id)));
          if (!clean) return gone;
          // (A look on the web takes the place of the "not found" it began as.)
          const last = chat.turns.at(-1);
          if (clean.state === 'web' && last?.state === 'none' && last.q === clean.q) chat.turns.pop();
          chat.turns.push(clean);
          chat.turns = chat.turns.slice(-keep);
          chat.updated = Date.now();
          return undefined;
        });
        // (Shorter and shorter only helps a chat that has old turns to give.)
        const old = bookIn(data, bookId)?.chats.find((each) => each.id === chatId)?.turns.length ?? 0;
        if (result.ok || keep <= 1 || !old || (result.error !== FULL && result.error !== NO_ROOM)) return result;
      }
    },
    removeChat: (bookId, id) => inBook(bookId, (book) => { book.chats = book.chats.filter((each) => each.id !== id); }),

    setNet: (bookId, net) => inBook(bookId, (book) => { book.net = cleanNet(net); }),
    asked: (bookId, question) => inBook(bookId, (book) => {
      book.last = line(question, MAX.question);
      book.asked = Date.now();
    }),
  };
}
