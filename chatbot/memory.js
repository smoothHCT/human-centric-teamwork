// What the figure remembers: all chats, notes about the person, the chosen
// character and the ones the person made. Everything stays on this device
// (localStorage); nothing here talks to a network.

const KEY = 'memory';
const MAX_CHATS = 60;
const MAX_FACTS = 30;
export const FACT_LENGTH = 120;

const empty = () => ({ chats: [], current: null, facts: [], persona: 'warm', personas: [], friend: {}, lessons: {} });
// Friend mode: whether it is on, what she is called, the daily message, and
// what is coming up in the person's life (see friend.js).
const NO_FRIEND = { on: false, name: '', daily: false, plans: [] };
// Learn mode: the level, the scenes played and the sentences to repeat.
const NO_LESSONS = { level: 'A1', done: [], cards: [] };

// Notes that only differ in capitals or punctuation are the same note.
const same = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function createMemory(storage = globalThis.localStorage) {
  let data = empty();
  const stored = storage?.getItem(KEY);
  try {
    data = { ...data, ...JSON.parse(stored ?? '{}') };
  } catch (error) {
    console.error(error); // start afresh rather than not at all
    try {
      storage?.setItem(`${KEY}.broken`, stored); // for whoever can repair it
    } catch (full) {
      console.error(full);
    }
  }
  const list = (value) => (Array.isArray(value) ? value : []);
  data.chats = list(data.chats).filter((each) => each?.id && Array.isArray(each.messages));
  data.facts = list(data.facts).filter((each) => typeof each === 'string');
  data.personas = list(data.personas).filter((each) => each?.id);
  if (data.persona === 'coach') data.persona = 'brave'; // its successor among the friends
  data.friend = { ...data.friend, plans: list(data.friend?.plans).filter((each) => each?.what && each?.day) };
  data.lessons = { ...data.lessons, done: list(data.lessons?.done), cards: list(data.lessons?.cards).filter((each) => each?.en && each?.de) };

  // If the storage is full, the oldest chats make room.
  function save() {
    const chats = data.chats.slice();
    for (;;) {
      try {
        storage?.setItem(KEY, JSON.stringify({ ...data, chats }));
        data.chats = chats;
        return;
      } catch (error) {
        const oldest = chats.findLastIndex((each) => each.id !== data.current);
        if (oldest < 0) return console.error(error); // nothing is thrown away for nothing
        chats.splice(oldest, 1);
      }
    }
  }

  const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const chat = (id) => data.chats.find((each) => each.id === id);

  return {
    // ------------------------------------------------------------- chats

    // Newest first.
    chats: () => data.chats.map(({ id, title, updated }) => ({ id, title, updated })),
    currentId: () => data.current,

    // The messages of the chat that is open, [] for a new one.
    messages: () => chat(data.current)?.messages.slice() ?? [],

    // Stores the open chat and returns its id. A message is
    // { role, content, text, photo?, sources? }.
    keep(messages, now = Date.now()) {
      if (!messages.length) return data.current;
      let open = chat(data.current);
      if (!open) {
        const first = messages.find((each) => !each.hidden) ?? messages[0];
        const title = (first.text || (first.photo ? 'Foto' : first.content)).replace(/\s+/g, ' ').slice(0, 60);
        open = { id: newId(), title };
        data.current = open.id;
      }
      open.messages = messages.slice(); // the caller goes on changing its own list
      open.updated = now;
      data.chats = [open, ...data.chats.filter((each) => each.id !== open.id)].slice(0, MAX_CHATS);
      save();
      return open.id;
    },

    startNew() {
      data.current = null;
      save();
    },

    open(id) {
      if (chat(id)) data.current = id;
      save();
    },

    remove(id) {
      data.chats = data.chats.filter((each) => each.id !== id);
      if (data.current === id) data.current = null;
      save();
    },

    // --------------------------------------------------- about the person

    facts: () => data.facts.slice(),

    // Returns the note as stored, or null if there was nothing new.
    learn(text) {
      const fact = String(text).replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, FACT_LENGTH);
      if (!same(fact) || data.facts.some((known) => same(known) === same(fact))) return null;
      data.facts = [...data.facts, fact].slice(-MAX_FACTS);
      save();
      return fact;
    },

    forget(fact) {
      data.facts = data.facts.filter((known) => known !== fact);
      save();
    },

    // ------------------------------------------------------------ friend mode

    friend: () => ({ ...NO_FRIEND, ...data.friend }),
    setFriend(change) {
      data.friend = { ...NO_FRIEND, ...data.friend, ...change };
      save();
    },

    // ------------------------------------------------------------- learn mode

    lessons: () => ({ ...NO_LESSONS, ...data.lessons }),
    setLessons(change) {
      data.lessons = { ...NO_LESSONS, ...data.lessons, ...change };
      save();
    },

    // ------------------------------------------------------------ characters

    persona: () => data.persona,
    choosePersona(id) {
      data.persona = id;
      save();
    },
    ownPersonas: () => data.personas.slice(),

    // Adds a character, or changes it if it has an id already.
    savePersona({ id, name, prompt }) {
      const persona = { id: id || `own-${newId()}`, name: name.trim().slice(0, 30), prompt: prompt.trim().slice(0, 400) };
      const at = data.personas.findIndex((each) => each.id === persona.id);
      if (at < 0) data.personas.push(persona);
      else data.personas[at] = persona;
      save();
      return persona.id;
    },

    removePersona(id) {
      data.personas = data.personas.filter((each) => each.id !== id);
      if (data.persona === id) data.persona = 'warm';
      save();
    },
  };
}
