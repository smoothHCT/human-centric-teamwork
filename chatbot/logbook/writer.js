// The phone has the summaries written, one at a time: of what the PC's
// screenshots showed in an entry, and of a finished room. (It also looks in that
// text for the proper name of a room known only by its address; no model there.) It uses whichever
// model is selected in the app, only while the app is in front and nothing else
// is being generated, and it gives way at once. A request that fails is tried
// again later, a few times; an answer with nothing in it is not asked again
// until there is new text.

import { analyze } from './analyze.js';
import { properName, roomsOf, slugLike } from './rooms.js';
import { unknownIn } from './store.js';
import { roomRecordKey } from './sync.js';
import { SIZES, materialOf, pieces, sameRoom, stale, summarise } from './summary.js';

export const QUIET = 10 * 60_000; // ms without a new screenshot before an entry is written again
export const WAIT = [60_000, 5 * 60_000, 30 * 60_000]; // after a failed request
const BUSY = 10_000; // ms until the next look, while something else is generated
const PATIENCE = { phone: 240_000, online: 120_000 };
const AGAIN = 5 * 60_000; // before the PC is asked for the same text once more

class Interrupted extends Error {}

/**
 * `store()` the logbook's, `ask(system, text, signal)` a stream that gives way
 * to all others, `free()` whether nothing else is generated and the app is in
 * front, `online()` which kind of model is selected, `allowed()` the age rules,
 * `fetch(keys)` → Map key → {of, text, cut} from the PC, or null.
 */
export function createWriter({ store, ask, free, online, allowed, fetch, onState = () => {}, clock = Date.now, schedule = (run, ms) => setTimeout(run, ms), cancel = (timer) => clearTimeout(timer) }) {
  let timer = 0;
  let due = 0;
  let control = null; // the job under way
  let writing = ''; // its key
  const failed = new Map(); // job → {times, next}
  const asked = new Map(); // job → when the PC was asked for its text
  const written = new Map(); // room job → the pieces already written

  function kick(delay = 500) {
    if (control) return;
    const at = clock() + delay;
    if (timer && due <= at) return;
    cancel(timer);
    due = at;
    timer = schedule(() => {
      timer = 0;
      run().catch(console.error);
    }, delay);
  }

  /** All that is due, the rooms first (someone asked for those), newest first. */
  function jobs() {
    const records = store().outgoing().records.filter((each) => !each.d);
    const entries = records.filter((each) => each.k.startsWith('e|'));
    const out = [];
    for (const record of records.filter((each) => each.k.startsWith('r|'))) {
      const mine = entries.filter((each) => sameRoom(each.v.room, record.v.room));
      const material = materialOf(mine.map((each) => each.v));
      if (!mine.length || !stale(record.v, material)) continue;
      out.push({ id: `${record.k} ${material} ${record.v.asked}`, kind: 'room', key: record.k, room: record.v.room, asked: record.v.asked, material, entries: mine });
    }
    for (const record of [...entries].sort((a, b) => b.date - a.date)) {
      const { of, auto } = record.v;
      if (!of || auto?.of === of) continue;
      // (Written once already: wait until no more screenshots come.)
      out.push({ id: `${record.k} ${of}`, kind: 'entry', key: record.k, room: record.v.room, record, from: auto ? record.date + QUIET : 0 });
    }
    // Rooms still shown as their address spells them: is the name in the text?
    const names = store().names();
    const finished = records.filter((each) => each.k.startsWith('r|')).map((each) => each.v);
    for (const room of roomsOf(entries.map((each) => ({ ...each.v, date: each.date })), { finished, names })) {
      if (!slugLike(room.name)) continue;
      const unread = entries.filter((each) => sameRoom(each.v.room, room.name) && each.v.of && !names[room.key]?.of.includes(each.v.of));
      if (unread.length) out.push({ id: `name ${room.key} ${unread.map((each) => each.v.of).join(' ')}`, kind: 'name', key: room.key, room: room.name, entries: unread });
    }
    return out;
  }

  // One request; its whole answer, or why there is none.
  async function reply(system, text) {
    if (control.signal.aborted || !free()) throw new Interrupted();
    const own = new AbortController();
    const stop = () => own.abort();
    control.signal.addEventListener('abort', stop, { once: true });
    let late = false;
    const patience = schedule(() => { late = true; own.abort(); }, PATIENCE[online() ? 'online' : 'phone']);
    try {
      let answer = '';
      for await (const piece of ask(system, text, own.signal)) {
        answer += piece;
        if (answer.length > 6000) break;
      }
      if (own.signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
      return answer;
    } catch (error) {
      if (!late && error.name === 'AbortError') throw new Interrupted();
      throw error;
    } finally {
      cancel(patience);
      control.signal.removeEventListener('abort', stop);
    }
  }

  async function writeRoom(job, texts) {
    const sizes = SIZES[online() ? 'online' : 'phone'];
    const values = job.entries.map((each) => each.v);
    const lost = values.reduce((sum, each) => sum + (texts.cut.get(each.of) ?? 0), 0);
    const { read, left } = pieces(values, texts, sizes, lost);
    const id = `${job.id} ${sizes.chunk}`;
    if (!written.has(id)) written.set(id, []);
    const by = online() ? 'online' : 'phone';
    const sum = await summarise({ read, ask: reply, done: written.get(id) });
    written.delete(id);
    // New text came while it was being written: once more.
    const now = store().outgoing().records.filter((each) => !each.d && each.k.startsWith('e|') && sameRoom(each.v.room, job.room));
    if (materialOf(now.map((each) => each.v)) !== job.material) return;
    const result = store().setSummary(job.room, { ...sum, of: job.material, asked: job.asked, by, left });
    if (!result.ok) throw new Error(result.error);
  }

  async function writeEntry(job, texts) {
    const { of, room, commands } = job.record.v;
    const sizes = SIZES[online() ? 'online' : 'phone'];
    const notes = texts.get(of).slice(-sizes.entry); // the newest, if it is long
    const unknown = unknownIn(commands);
    const by = online() ? 'online' : 'phone';
    // The same questions and the same reading of the answer as for an entry made here.
    const answer = await analyze(async function* (system, text) { yield await reply(system, text); }, { room, notes, unknown, limit: sizes.entry });
    const result = store().setAuto(job.key, { of, by, points: answer.learned, concepts: answer.concepts }, answer.explained);
    if (!result.ok && result.error !== 'Das gibt es nicht mehr.') throw new Error(result.error);
  }

  function writeName(job, texts) {
    store().learnName(job.key, properName(job.room, [...texts.values()]), job.entries.map((each) => each.v.of));
  }

  // The PC's text for a job, or null: then it waits for the next sync.
  async function textsFor(job) {
    const wanted = (job.kind === 'entry' ? [job.record] : job.entries).filter((each) => each.v.of);
    const texts = new Map();
    texts.cut = new Map(); // of → characters the PC had to leave out
    if (!wanted.length) return texts;
    if (clock() - (asked.get(job.id) ?? -AGAIN) < AGAIN) return null;
    const got = await fetch(wanted.map((each) => each.k));
    if (!got) return null; // the PC is not there: the next sync asks again
    for (const record of wanted) {
      const there = got.get(record.k);
      if (there?.of !== record.v.of) continue;
      texts.set(there.of, there.text);
      texts.cut.set(there.of, there.cut ?? 0);
    }
    if (texts.size === new Set(wanted.map((each) => each.v.of)).size) return texts;
    asked.set(job.id, clock());
    return null;
  }

  async function run() {
    if (control || !allowed()) return;
    const all = jobs();
    const ready = all.filter((job) => !(job.from > clock()) && !((failed.get(job.id)?.next ?? 0) > clock()));
    // What waits for its time gets one.
    const later = all.flatMap((job) => [job.from, failed.get(job.id)?.next]).filter((at) => at > clock() && at !== Infinity);
    if (!ready.length) {
      if (later.length) kick(Math.min(...later) - clock());
      return;
    }
    if (!free()) return kick(BUSY);
    control = new AbortController();
    let did = false;
    try {
      for (const job of ready) {
        const texts = await textsFor(job);
        if (control.signal.aborted) break;
        if (!texts) continue; // the next job may need no PC
        if (!free()) {
          did = true;
          break;
        }
        writing = job.kind === 'room' ? job.key : '';
        onState();
        try {
          await ({ room: writeRoom, entry: writeEntry, name: writeName })[job.kind](job, texts);
          failed.delete(job.id);
        } catch (error) {
          if (!(error instanceof Interrupted)) {
            console.error(error);
            const times = (failed.get(job.id)?.times ?? 0) + 1;
            failed.set(job.id, { times, next: times > WAIT.length ? Infinity : clock() + WAIT[times - 1] });
          }
        }
        did = true;
        break; // one at a time
      }
    } finally {
      control = null;
      writing = '';
      onState();
    }
    if (did) kick(2000); // and the next, after a breath
    else if (later.length) kick(Math.max(BUSY, Math.min(...later) - clock()));
  }

  return {
    kick,
    run,
    /** The app left the screen. */
    stop() {
      cancel(timer);
      timer = 0;
      control?.abort();
    },
    /** For a finished room: 'writing', 'failed' or 'waiting'. */
    state(name) {
      const key = roomRecordKey(name);
      if (writing === key) return 'writing';
      return [...failed.keys()].some((id) => id.startsWith(`${key} `)) ? 'failed' : 'waiting';
    },
    /** Asked for by hand: forget what failed. */
    retry(name) {
      const key = roomRecordKey(name);
      for (const map of [failed, asked]) for (const id of map.keys()) if (id.startsWith(`${key} `)) map.delete(id);
      kick(0);
    },
  };
}
