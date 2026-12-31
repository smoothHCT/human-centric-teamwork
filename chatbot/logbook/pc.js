// The phone's side of the sync, as far as the page is concerned: when to ask
// the app to talk to the PC, and what to do with the answer. The way there is
// the app's (PcSync.kt), the merging is the store's (sync.js).
//
// It syncs when the app starts or comes back, when the Logbuch opens, after a
// change, and every half minute while the Logbuch is on the screen. With no PC
// there it asks less and less often, and never while the app is away.
// The screenshot text a summary is written from is asked for only when needed
// and not kept.

const LAST = 'logbook.pc'; // {last}: when the two last agreed
const EVERY = 30_000;
const SLOWEST = 300_000;
const PATIENCE = 90_000; // ms without any answer: ask anew

/**
 * `link` is backend.pc ({post, listen}) or null, `store` the logbook's,
 * `allowed()` the age rules, `onData()` after what came from the PC was taken
 * in, `onState()` after anything shown about the pairing changed.
 */
export function createPcSync({ link, store, allowed, onData, onState, onAgreed = () => {} }) {
  const state = { paired: false, name: '', last: 0, error: '', pairing: false };
  let open = false; // the Logbuch is on the screen
  let running = null; // {id, sent}: the exchange under way
  let again = false; // something changed while it ran
  let wants = null; // {keys, resolve}: texts the writer waits for
  let failed = 0;
  let tried = 0; // when
  let count = 0;
  let once = 0; // timers
  let round = 0;
  let watchdog = 0;

  try {
    state.last = Number(JSON.parse(localStorage.getItem(LAST))?.last) || 0;
  } catch {
    state.last = 0;
  }

  const visible = () => document.visibilityState !== 'hidden';

  // The quiet rounds, only while the Logbuch is on the screen.
  function plan() {
    clearTimeout(round);
    if (!state.paired || !open || !visible()) return;
    round = setTimeout(sync, Math.min(SLOWEST, EVERY * 2 ** Math.max(0, failed - 1)));
  }

  // Shortly: several changes in a row are one sync. It happens also if the
  // Logbuch is closed meanwhile.
  function soon(delay = 800) {
    if (!state.paired) return give(null);
    clearTimeout(once);
    once = setTimeout(sync, delay);
  }

  function rest() {
    clearTimeout(once);
    clearTimeout(round);
  }

  function give(texts) {
    wants?.resolve(texts);
    wants = null;
  }

  function sync() {
    rest();
    if (!link || !state.paired || !allowed() || !visible()) return give(null);
    if (running) {
      again = true;
      return;
    }
    const { records, sum } = store().outgoing();
    running = { id: (count += 1), sent: records, want: wants?.keys };
    tried = Date.now();
    clearTimeout(watchdog);
    watchdog = setTimeout(() => { running = null; give(null); plan(); }, PATIENCE);
    link.post({ type: 'pc.exchange', id: running.id, sum, records, ...(wants ? { want: wants.keys } : {}) });
    onState();
  }

  function answered(message) {
    if (!running || message.id !== running.id) return;
    const { sent, want } = running;
    running = null;
    clearTimeout(watchdog);
    if (!state.paired) return give(null); // „Trennen“ came between
    let result;
    if (!message.ok) result = { ok: false, error: message.error };
    else result = message.same ? store().same(sent) : store().receive(message.records, sent);
    if (result.ok) {
      failed = 0;
      state.error = '';
      state.last = Date.now();
      try {
        localStorage.setItem(LAST, JSON.stringify({ last: state.last }));
      } catch (error) {
        console.error(error);
      }
      if (result.changed) onData();
      onAgreed();
    } else {
      failed += 1;
      state.error = result.error || 'Das Abgleichen ging nicht.';
      if (message.code === 'unpaired') state.paired = false;
    }
    if (want && wants?.keys === want) {
      const texts = result.ok && Array.isArray(message.records) ? new Map(message.records
        .filter((each) => typeof each?.text === 'string' && typeof each?.v?.of === 'string')
        .map((each) => [each.k, { of: each.v.of, text: each.text.slice(-200_000), cut: Number(each.cut) || 0 }])) : null;
      give(texts);
    }
    onState();
    if (again) {
      again = false;
      soon();
    } else plan();
  }

  link?.listen((message) => {
    if (message.type === 'pc.state') {
      const was = state.paired;
      Object.assign(state, { paired: Boolean(message.paired), name: message.name || '' });
      onState();
      if (state.paired && !was) soon(300);
    } else if (message.type === 'pc.paired') {
      state.pairing = false;
      if (message.ok) {
        store().unpair(); // nothing is agreed with a new pairing
        running = null;
        failed = 0;
        Object.assign(state, { paired: true, name: message.name, error: '', last: 0 });
        sync();
      } else state.error = message.error;
      onState(message);
    } else if (message.type === 'pc.synced') answered(message);
  });

  document.addEventListener('visibilitychange', () => {
    if (!visible()) {
      rest();
      give(null); // whoever waits for text is not left hanging
    } else if (!failed || Date.now() - tried > 60_000) soon(500);
  });

  return {
    state: () => ({ ...state, busy: Boolean(running) }),
    /** At the start of the app. */
    start() {
      if (allowed()) link?.post({ type: 'pc.state' });
    },
    /** The Logbuch came onto the screen or left it. */
    shown(on) {
      open = on;
      if (on) {
        if (!state.paired) this.start();
        soon(300);
      } else clearTimeout(round);
    },
    /** Something was changed here. */
    changed: () => soon(1500),
    /** The screenshot text of these entries → Map key → {of, text}, or null. */
    fetch(keys) {
      if (!link || !state.paired) return Promise.resolve(null);
      give(null);
      return new Promise((resolve) => {
        wants = { keys, resolve };
        sync();
      });
    },
    now() {
      failed = 0;
      sync();
    },
    pair(code, address) {
      state.pairing = true;
      state.error = '';
      link.post({ type: 'pc.pair', code, address });
      onState();
    },
    forget() {
      Object.assign(state, { paired: false, name: '', error: '', last: 0 });
      running = null;
      give(null);
      rest();
      clearTimeout(watchdog);
      store().unpair();
      try {
        localStorage.removeItem(LAST);
      } catch (error) {
        console.error(error);
      }
      link.post({ type: 'pc.forget' });
      onState();
    },
  };
}
