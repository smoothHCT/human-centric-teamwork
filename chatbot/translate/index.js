// /Übersetzen: the view over the chat, its two tabs and what they share.
import { createBridge } from './bridge.js';
import { pickLanguage, speechTag } from './languages.js';
import { after, enter, h } from './ui.js';
import { createWords } from './words.js';
import { createHistory } from './history.js';
import { createSpeaking } from './sprechen.js';
import { createReading } from './lesen.js';
import { createPanels } from './panels.js';

const PREFS = 'translate.prefs';
const DEFAULTS = { me: 'de', other: 'es', speak: true, theme: 'auto', reduce: false, from: '', noted: false };

function createPrefs() {
  let values = { ...DEFAULTS };
  try { values = { ...values, ...JSON.parse(localStorage.getItem(PREFS)) }; } catch { /* the first time */ }
  const listeners = new Set();
  return {
    get: () => ({ ...values }),
    set(patch) {
      values = { ...values, ...patch };
      try { localStorage.setItem(PREFS, JSON.stringify(values)); } catch { /* full */ }
      listeners.forEach((listener) => listener(values));
    },
    watch: (listener) => listeners.add(listener),
  };
}

/**
 * `app` is what the chat lends: backend, ears (borrow, listen, stop), ask (the
 * model), allowed() (the age rules: a text if not), mayListen() (a text if the
 * microphone is not to open now), onOpen and onClose.
 */
export function createTranslator(app) {
  const prefs = createPrefs();
  const bridge = createBridge(app.backend.tr ?? null);
  const root = h('div', { class: 'tr', hidden: true, role: 'dialog', 'aria-label': 'Übersetzen' });
  document.body.append(root);
  let parts = null; // built at the first opening

  const ctx = {
    bridge,
    prefs,
    pickLanguage,
    words: createWords(localStorage),
    history: createHistory(localStorage),
    ears: app.ears && {
      // `callbacks` as backend.ears.watch takes them: {mic(state), heard(text, final)}
      listen(lang, callbacks) {
        const why = app.mayListen?.();
        if (why) {
          notice(why);
          callbacks.mic?.({ state: 'off', error: '' });
          return;
        }
        app.ears.borrow(callbacks);
        app.ears.listen(speechTag(lang));
      },
      stop: () => app.ears.stop(),
      finish: () => app.ears.finish(), // stop, but hand over what was said
    },
    // (system, text, signal) → async generator of the model's words. With an
    // online model chosen, the text leaves the phone: said every time.
    ask(system, text, signal) {
      if (app.online?.()) notice('Dein Online-Modell bekommt diesen Text.');
      return app.ask(system, text, signal);
    },
    notice,
    open: app.backend.open,
    copy: (text) => app.backend.copy?.(text),
    share: (text) => app.backend.share?.(text),
    /** Panels: 'history', 'conversation' (id), 'words', 'packs', 'settings'. */
    panel: (name, arg) => parts.panels.open(name, arg),
    /** The tab, 'speak' or 'read'. */
    tab: (name) => show(name),
    /** A tab's own screens hide the two tabs below. */
    tabs(visible) {
      const back = visible && parts.tabs.hidden;
      parts.tabs.hidden = !visible;
      if (back) enter(parts.tabs, { y: 20 });
    },
    /** From the history: that conversation again in "Sprechen". */
    resume(id) { show('speak'); parts.speaking.load(id); },
    close,
  };

  // Said at the bottom of the translator itself: the chat's notes lie under it.
  let toast = null;
  let toastTimer = 0;
  function notice(text) {
    toast?.remove();
    clearTimeout(toastTimer);
    toast = h('div', { class: 'tr-notice', role: 'status' }, text);
    (root.querySelector('dialog[open]') ?? root).append(toast);
    toastTimer = setTimeout(() => toast.remove(), Math.min(9000, 2500 + text.length * 55));
  }

  function build() {
    const speaking = createSpeaking(ctx);
    const reading = createReading(ctx);
    const panels = createPanels(ctx);
    const tabs = h('nav', { class: 'tr-tabs' }, [['speak', 'Sprechen'], ['read', 'Lesen']].map(([name, label]) =>
      h('button', { type: 'button', 'data-tab': name, onclick: () => show(name) }, label)));
    root.append(speaking.el, reading.el, tabs, panels.el);
    return { speaking, reading, panels, tabs, current: null };
  }

  function show(name) {
    const next = name === 'read' ? parts.reading : parts.speaking;
    if (parts.current !== next) {
      const switching = Boolean(parts.current);
      parts.current?.hide();
      if (parts.current) parts.current.el.hidden = true;
      parts.current = next;
      next.el.hidden = false;
      next.show();
      // It comes from the side its tab is on.
      if (switching) enter(next.el, { x: name === 'read' ? 36 : -36, y: 0 });
    }
    parts.tabs.dataset.on = name;
    for (const button of parts.tabs.children) button.setAttribute('aria-current', button.dataset.tab === name);
  }

  function look() {
    const { theme, reduce } = prefs.get();
    const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('night', dark);
    root.classList.toggle('calm', reduce);
  }
  prefs.watch(look);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', look);

  function open(tab) {
    const why = app.allowed?.();
    if (why) return app.notice?.(why);
    app.onOpen?.();
    look();
    root.hidden = false;
    document.body.classList.add('translating');
    if (!parts) {
      parts = build();
      parts.speaking.el.hidden = true;
      parts.reading.el.hidden = true;
      parts.panels.el.hidden = true;
      show(tab ?? 'speak');
    } else {
      parts.current.show();
      if (tab) show(tab);
    }
    if (!prefs.get().noted) note();
  }

  // Said once: who translates, and what Google learns.
  function note() {
    const box = h('div', { class: 'tr-note-first', role: 'alertdialog', 'aria-label': 'Über das Übersetzen' },
      h('div', {},
        h('b', {}, 'Übersetzt von Google, auf deinem Handy'),
        h('p', {}, 'Texte und Fotos werden zum Übersetzen nicht an Google geschickt. Google bekommt aber Nutzungsdaten, zum Beispiel Sprachpaar, Gerät und Dauer. Jede Sprache wird einmal geladen (etwa 30 MB).'),
        h('p', {}, 'Erklärt die Figur etwas, nutzt sie dein gewähltes Modell. Ist das ein Online-Modell, geht dieser Text dorthin.'),
        h('p', {}, 'Übersetzungen können falsch sein. Prüfe Wichtiges, vor allem bei Gesundheit, Geld und Verträgen.'),
        h('button', { type: 'button', class: 'tr-primary', onclick: () => {
          prefs.set({ noted: true });
          box.classList.add('leaving');
          after(box, () => box.remove(), 240);
        } }, 'Verstanden')));
    root.append(box);
    enter(box.firstChild, { y: 80, time: 460, delay: 120 });
  }

  function close() {
    if (root.hidden) return;
    parts?.current?.hide();
    bridge.hush();
    root.hidden = true;
    document.body.classList.remove('translating');
    app.onClose?.();
  }

  /** Android's back button: true if something in here went back. */
  function back() {
    if (root.hidden) return false;
    if (parts.panels.back() || parts.current.back()) return true;
    close();
    return true;
  }

  bridge.on('tr.open', () => open()); // from the phone's quick tile or app shortcut

  return { open, close, back, active: () => !root.hidden };
}
