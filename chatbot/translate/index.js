// /Übersetzen: the view over the chat, its three tabs and what they share. The
// third tab, "Fragen", is the chat itself, seen through the view.
import { createBridge } from './bridge.js';
import { pickLanguage, speechTag } from './languages.js';
import { after, enter, h, icon, still, topBar } from './ui.js';
import { createWords } from './words.js';
import { createHistory } from './history.js';
import { createSpeaking } from './sprechen.js';
import { createReading } from './lesen.js';
import { createPanels } from './panels.js';

const PREFS = 'translate.prefs';
const DEFAULTS = { me: 'de', other: 'es', speak: true, theme: 'auto', reduce: false, from: '', noted: false };
const TABS = [['speak', 'Sprechen', 'bubble'], ['read', 'Lesen', 'file'], ['ask', 'Fragen', '']];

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
 * microphone is not to open now), onOpen and onClose, and chat (the tab
 * "Fragen": show(on), stopListening(), list(), open(id), fresh()).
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
          callbacks.mic?.({ state: 'off', error: '', refused: true });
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
    /** Panels: 'menu', 'history', 'conversation' (id), 'words', 'packs', 'settings'. */
    panel(name, arg) {
      if (parts.current === parts.screens.ask) {
        app.chat?.stopListening();
        document.activeElement?.blur(); // the keyboard goes
      }
      parts.panels.open(name, arg);
    },
    /** The tab, 'speak', 'read' or 'ask'. */
    tab: (name) => show(name),
    /** The one that is open. */
    current: () => parts.tabs.dataset.on,
    /** A tab's own screens hide the three tabs below. */
    tabs(visible) {
      const was = !parts.tabs.hidden;
      if (!visible && was) sink();
      parts.tabs.hidden = !visible;
      if (visible && !was) enter(parts.tabs, { y: 20 });
    },
    chat: app.chat,
    /** From the history: that conversation again in "Sprechen". */
    resume(id) { show('speak'); parts.speaking.load(id); },
    close,
  };

  // The tabs leave the layout at once; a likeness of them sinks away.
  function sink() {
    const { offsetTop: top, offsetLeft: left, offsetWidth: width, offsetHeight: height } = parts.tabs;
    if (!height || still(root)) return;
    const ghost = parts.tabs.cloneNode(true);
    ghost.className = 'tr-tabs-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.style.cssText = `top:${top}px;left:${left}px;width:${width}px;height:${height}px`;
    root.append(ghost);
    ghost.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 24px' }], { duration: 200, easing: 'ease-in', fill: 'forwards' })
      .finished.finally(() => ghost.remove());
  }

  // Said at the bottom of the translator itself: the chat's notes lie under it.
  let toast = null;
  let toastTimer = 0;
  function notice(text) {
    toast?.remove();
    clearTimeout(toastTimer);
    const mine = h('div', { class: 'tr-notice', role: 'status' }, text);
    toast = mine;
    (root.querySelector('dialog[open]') ?? root).append(mine);
    enter(mine, { y: 12 });
    toastTimer = setTimeout(() => {
      mine.classList.add('leaving');
      after(mine, () => mine.remove(), 240);
    }, Math.min(9000, 2500 + text.length * 55));
  }

  // "Fragen": only the head of a tab; below it the chat and the figure show
  // through (see style.css, body.tr-asking).
  function createAsking() {
    let leaving = 0;
    return {
      el: h('div', { class: 'tr-ask' }, topBar(ctx)),
      show() {
        clearTimeout(leaving);
        app.chat?.show(true); // (seen through the fading ground, so it need not move)
      },
      // The chat takes its own shape again once nobody sees it change: under
      // another tab, or at once when the translator closes.
      hide(closing) {
        clearTimeout(leaving);
        // (Closing, the chat is seen at once: then it changes softly.)
        if (closing || still(root)) app.chat?.show(false, closing && !still(root));
        else leaving = setTimeout(() => app.chat?.show(false), 360);
      },
      back() {
        if (!app.chat?.stopListening()) show('speak');
        return true;
      },
    };
  }

  function build() {
    const screens = { speak: createSpeaking(ctx), read: createReading(ctx), ask: createAsking() };
    const panels = createPanels(ctx);
    const mark = h('i', { 'aria-hidden': 'true' });
    const tabs = h('nav', { class: 'tr-tabs' }, mark, TABS.map(([name, label, glyph]) =>
      h('button', { type: 'button', 'data-tab': name, onclick: () => show(name) },
        glyph ? icon(glyph, 24) : h('span', { class: 'tr-orb', 'aria-hidden': 'true' }), h('span', {}, label))));
    root.append(...Object.values(screens).map((screen) => screen.el), tabs, panels.el);
    return { screens, speaking: screens.speak, panels, tabs, mark, current: null };
  }

  // The old screen is gone before the new one comes: never both to be read.
  function fadeAway(el, top, height) {
    if (!height || still(root)) return;
    el.classList.add('tr-leaving');
    el.style.top = `${top}px`;
    el.style.height = `${height}px`;
    el.leaving = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, easing: 'linear', fill: 'forwards' });
    el.leaving.onfinish = () => stay(el);
  }

  function stay(el) {
    el.leaving?.cancel();
    el.leaving = null;
    el.classList.remove('tr-leaving');
    el.style.top = '';
    el.style.height = '';
  }

  function show(name) {
    // Someone practising comes back to their scene instead of losing it.
    if (name === 'ask' && app.chat?.inLesson?.()) return close();
    const next = parts.screens[name] ?? parts.screens.speak;
    const names = TABS.map(([each]) => each);
    const to = Math.max(0, names.indexOf(name));
    const from = names.indexOf(parts.tabs.dataset.on);
    const last = parts.current;
    if (last !== next) {
      if (last) {
        const { offsetTop, offsetHeight } = last.el;
        last.hide();
        last.el.hidden = true;
        fadeAway(last.el, offsetTop, offsetHeight);
        if (last === parts.screens.ask) app.onLeaveAsk?.(); // ears and voice; an answer goes on
      }
      parts.current = next;
      root.classList.toggle('asking', names[to] === 'ask');
      stay(next.el);
      next.el.hidden = false;
      next.show();
      // Head and sky stay put; what is under them comes from the side its tab
      // is on. Out of the chat, the whole screen blends in.
      if (last === parts.screens.ask) enter(next.el, { y: 0, delay: 100 });
      else if (last && names[to] !== 'ask') {
        next.el.querySelectorAll('.tr-head ~ *').forEach((part) => enter(part, { x: to > from ? 36 : -36, y: 0, delay: 100 }));
      }
      // The bright pill stretches while it travels to its tab.
      if (from >= 0 && !still(root)) {
        const long = 1 + 0.22 * Math.abs(to - from);
        parts.mark.animate([{ scale: '1 1' }, { scale: `${long} 0.92`, offset: 0.4 }, { scale: '1 1' }], { duration: 440, easing: 'ease-in-out' });
      }
    }
    parts.tabs.dataset.on = names[to];
    for (const button of parts.tabs.querySelectorAll('button')) button.setAttribute('aria-current', button.dataset.tab === names[to]);
  }

  function look() {
    const { theme, reduce } = prefs.get();
    const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('calm', reduce);
    const paint = () => root.classList.toggle('night', dark);
    // Light and dark blend into each other instead of snapping over.
    if (root.hidden || root.classList.contains('night') === dark || still(root) || !document.startViewTransition) paint();
    else document.startViewTransition(paint);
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
      for (const screen of Object.values(parts.screens)) screen.el.hidden = true;
      parts.panels.el.hidden = true;
      show(tab ?? 'speak');
    } else {
      // Opened again after "Fragen" it begins with speaking: else nothing would
      // seem to have happened.
      const wanted = tab ?? (parts.current === parts.screens.ask ? 'speak' : null);
      if (!wanted || parts.screens[wanted] === parts.current) parts.current.show();
      else show(wanted);
    }
    if (!prefs.get().noted) note();
  }

  // Said once: who translates, and what Google learns.
  function note() {
    if (root.querySelector('.tr-note-first:not(.leaving)')) return;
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
    parts?.panels.close();
    parts?.current?.hide(true);
    // (A tab left a moment ago may still be on its way out.)
    if (parts && parts.current !== parts.screens.ask) parts.screens.ask.hide(true);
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

  // (The notebooks read photos over the same bridge: the phone has one listener.)
  /** A photo from outside, read and translated at once. */
  function photo(file) {
    open('read');
    if (!root.hidden) parts.screens.read.openFile(file);
  }

  return { open, close, back, photo, active: () => !root.hidden, bridge };
}
