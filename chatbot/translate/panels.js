// The screens beside the tabs, over the tab that opened them: the menu as a
// drawer from the left; history, one conversation, packs, own words and
// settings as a sheet that floats above the app.
import { after, EASE, enter, still, badge, card, h, icon, iconButton, row, sheet, toggle } from './ui.js';
import { german, own } from './languages.js';
import { dates, numbers } from './checks.js';

const SERIOUS = /gericht|anwalt|anwält|klage|polizei|arzt|ärzt|gesundheit|krank|diagnose|medikament|tablette|schmerz|operation|klinik|impf/i;
const SUMMARY = (language) => `Du fasst ein Gespräch zusammen, das mit einem Übersetzer geführt wurde. Antworte auf ${language}, in höchstens fünf kurzen Sätzen, ohne Überschrift und ohne Aufzählungszeichen. Nenne, was vereinbart ist und was noch offen ist. Behalte Zahlen, Daten, Uhrzeiten, Beträge und Namen genau so, wie sie dastehen. Erfinde nichts.`;
const LIMIT = 6000; // letters the model is given
const THEMES = [['auto', 'Wie das Handy'], ['light', 'Hell'], ['dark', 'Dunkel']];
const ANSWER_MS = 8000;

const bidi = (text) => `\u2068${text}\u2069`; // an Arabic name inside a German line
// What can move when its view is drawn again, and what it is known by.
const PIECES = '.tr-row, h4, .tr-note, .tr-p-wide, .tr-danger, .tr-p-tools, .tr-p-line';
const known = (node) => (node.matches('.tr-row') ? node.querySelector('b')?.textContent : node.textContent);
const clock = (at) => new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

/** "Heute 10:42", "Gestern", "7. Dez." */
function when(at) {
  const date = new Date(at);
  const now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate())
    - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000);
  if (days === 0) return `Heute ${clock(at)}`;
  if (days === 1) return 'Gestern';
  return date.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
}

const chevron = () => h('span', { class: 'tr-p-go' }, icon('right', 18));
const link = (title, sub, iconName, onclick, end = chevron()) => row({ title, sub, iconName, onclick, end });
const section = (title) => h('h4', {}, title);
const note = (...text) => h('p', { class: 'tr-note' }, ...text);
const wide = (label, iconName, onclick, cls = 'tr-primary') =>
  h('button', { type: 'button', class: `${cls} tr-p-wide`, onclick }, iconName && icon(iconName, 19), label);
const danger = (label, onclick) => h('button', { type: 'button', class: 'tr-danger', onclick }, label);
const field = (label, props = {}) => {
  const input = h('input', { type: 'text', class: 'tr-field', autocomplete: 'off', dir: 'auto', ...props });
  return { input, el: h('label', { class: 'tr-p-label' }, h('span', {}, label), input) };
};

export function createPanels(ctx) {
  const el = h('div', { class: 'tr-panels', hidden: true });
  let stack = []; // [{name, arg}], the last one is shown
  let dialog = null; // the sheet that is open
  let job = null; // the summary being written: {id, abort, text, error}
  let langs = null; // the language packs: {downloaded, error}
  let message = ''; // what went wrong on this screen
  let shown = ''; // the view on the screen, to keep its scroll position
  let printBadge = null;
  // Behind the drawer or sheet: a tap beside it closes.
  const scrim = h('div', { class: 'tr-p-scrim', onclick: () => close() });

  const top = () => stack[stack.length - 1];
  const night = () => Boolean(el.closest('.tr')?.classList.contains('night'));
  const google = (dark = night()) => badge(dark, ctx.open);

  function open(name, arg) {
    ctx.bridge.hush();
    message = '';
    if (!stack.length) el.replaceChildren(); // what was still on its way out
    if (top()?.name === 'menu' && name !== 'menu') stack = []; // the drawer makes way
    const last = top();
    if (!last || last.name !== name || last.arg !== arg) stack.push({ name, arg });
    el.hidden = false;
    if (name === 'langs') loadLangs();
    render();
  }

  function back() {
    if (dialog?.el.open) { dialog.close(); return true; } // its own close event comes later
    if (!stack.length) return false;
    const left = stack.pop();
    if (left.name === 'conversation') stopSummary();
    ctx.bridge.hush();
    message = '';
    if (stack.length) render();
    else close();
    return true;
  }

  function close() {
    stopSummary();
    dialog?.close();
    if (stack.length) ctx.bridge.hush();
    stack = [];
    shown = '';
    message = '';
    el.hidden = true;
    after(el, () => { if (!stack.length) el.replaceChildren(); }, 320);
  }

  // A drawer or sheet that another replaces leaves over it.
  function retire(surface) {
    if (still(el)) return surface.remove();
    surface.className += ' tr-p-gone';
    surface.removeAttribute('data-panel');
    surface.inert = true;
    const to = surface.classList.contains('tr-p-drawer') ? { translate: '-100% 0' } : { translate: '0 48px', opacity: 0 };
    surface.animate([{ translate: '0 0', opacity: 1 }, to], { duration: 180, easing: 'ease-in', fill: 'forwards' })
      .finished.finally(() => surface.remove());
  }

  // Drawn again, what moved glides to its new place and what is new fades in.
  const places = (scroll) => new Map([...(scroll?.querySelectorAll(PIECES) ?? [])].map((node) => [known(node), node.getBoundingClientRect().top]));
  function glide(scroll, before) {
    if (still(el)) return;
    const nodes = [...scroll.querySelectorAll(PIECES)];
    for (const node of nodes) {
      const old = before.get(known(node));
      if (old === undefined) {
        if (nodes.length > before.size) enter(node, { y: 6 });
        continue;
      }
      const way = old - node.getBoundingClientRect().top;
      if (Math.abs(way) > 1) node.animate([{ translate: `0 ${way}px` }, { translate: '0 0' }], { duration: 320, easing: EASE });
    }
  }

  function render() {
    if (!stack.length) return;
    const { name, arg } = top();
    const view = views[name]?.(arg);
    if (!view) { // an unknown name, or a conversation that is gone
      stack.pop();
      return stack.length ? render() : close();
    }
    const key = `${stack.length}:${name}:${arg ?? ''}`;
    const changed = key !== shown;
    const from = Number(shown.split(':')[0]) || 0; // how deep it was
    const drawer = name === 'menu';
    const kind = drawer ? 'tr-p-drawer' : 'tr-p-sheet';

    // The drawer or sheet stays while what is in it changes.
    let surface = el.querySelector(':scope > .tr-screen:not(.tr-p-gone)');
    const replaced = surface && !surface.classList.contains(kind) ? surface : null;
    if (replaced) surface = null;
    const fresh = !surface;
    const old = surface?.querySelector(':scope > .tr-p-content:not(.tr-p-old)');
    const oldScroll = old?.querySelector('.tr-scroll');
    const scrolled = changed ? 0 : oldScroll?.scrollTop ?? 0;
    const before = changed ? null : places(oldScroll);
    const focused = !changed && old?.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    shown = key;

    const scroll = h('div', { class: 'tr-scroll' },
      message && h('p', { class: 'tr-p-message', role: 'alert' }, message),
      view.body.flat(Infinity));
    let content = h('div', { class: 'tr-p-content' },
      h('div', { class: 'tr-p-top' },
        stack.length > 1 && iconButton('back', 'Zurück', back, 'tr-p-nav'),
        h('div', { class: 'tr-title' }, h('h1', { dir: 'auto' }, view.title), view.sub && h('p', {}, view.sub)),
        !drawer && iconButton('x', 'Schließen', close, 'tr-p-nav')),
      view.fixed,
      scroll,
      view.foot && h('div', { class: 'tr-p-foot-bar' }, view.foot));

    if (!scrim.isConnected) {
      el.prepend(scrim);
      enter(scrim, { y: 0, time: 300 });
    }
    if (fresh) {
      surface = h('div', { class: `tr-screen ${kind}`, role: 'group' }, content);
      el.insertBefore(surface, replaced ?? null);
    } else if (!old) surface.append(content);
    else if (changed) old.replaceWith(content);
    else {
      // The same view drawn again: what is still coming in goes on doing so.
      old.replaceChildren(...content.childNodes);
      content = old;
    }
    surface.dataset.panel = name;
    surface.setAttribute('aria-label', view.title);
    if (replaced) retire(replaced);
    scroll.scrollTop = scrolled;
    if (focused) content.querySelector(`[aria-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });

    if (!changed) return glide(scroll, before);
    if (fresh && drawer) {
      // The drawer slides in from the left, its rows follow one after another.
      if (still(el)) return;
      surface.animate([{ translate: '-100% 0' }, { translate: '0 0' }], { duration: 420, easing: EASE });
      content.querySelectorAll('.tr-p-top, .tr-p-new, .tr-p-talk').forEach((node, i) => enter(node, { x: -14, y: 0, delay: 60 + Math.min(i, 8) * 28 }));
    } else if (fresh) {
      enter(surface, { y: 48, scale: 0.98, time: 380, delay: replaced ? 150 : 0 }); // (the drawer goes first)
    } else {
      // Deeper comes from the right and back from the left, once the old one
      // is nearly gone: two lists over each other cannot be read.
      const way = stack.length >= from ? 44 : -44;
      enter(content, { x: way, y: 0, delay: 80, time: 300 });
      if (old && !still(el)) {
        old.className += ' tr-p-old';
        old.inert = true;
        surface.append(old);
        old.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${-way / 2}px 0` }], { duration: 110, easing: 'ease-out', fill: 'forwards' })
          .finished.finally(() => old.remove());
      }
    }
  }

  function say(text) {
    message = text;
    render();
    el.querySelector('.tr-p-message')?.scrollIntoView({ block: 'nearest' });
  }

  // ---------------------------------------------------------------- sheets

  function ask(title, ...content) {
    dialog?.close();
    const mine = sheet({ label: title, onclose: () => { if (dialog === mine) dialog = null; } });
    dialog = mine;
    mine.body.append(h('h3', { class: 'tr-p-question' }, title), ...content);
    return mine;
  }

  function confirm(title, text, yes, onyes) {
    const box = ask(title, h('p', { class: 'tr-p-text' }, text),
      wide(yes, null, () => { box.close(); onyes(); }, 'tr-primary tr-p-destroy'),
      wide('Abbrechen', null, () => box.close(), 'tr-quiet'));
  }

  const forgetAll = () => confirm('Verlauf löschen?',
    'Alle gespeicherten Gespräche werden von diesem Handy gelöscht. Das lässt sich nicht rückgängig machen.',
    'Alles löschen', () => { stopSummary(); ctx.history.clear(); render(); });

  // ---------------------------------------------------------------- menu

  const talkLine = (one) => `${bidi(own(one.me))} / ${bidi(own(one.other))} · ${many(one.count, 'Satz', 'Sätze')}`;

  // The talks of "Sprechen" and the chats of "Fragen" in one list, newest first.
  function menu() {
    const talks = ctx.history.list().map((one) => ({
      at: one.at, title: one.title || 'Gespräch', sub: `${stamp(one.at)} · ${talkLine(one)}`, onclick: () => open('conversation', one.id),
    }));
    const chats = (ctx.chat?.list() ?? []).map((one) => ({
      at: one.updated, title: one.title || 'Chat', sub: `${stamp(one.updated)} · Chat mit der Figur`, chat: true,
      onclick: () => { close(); ctx.tab('ask'); ctx.chat.open(one.id); },
    }));
    const all = [...talks, ...chats].sort((a, b) => b.at - a.at);
    return {
      title: 'Übersetzen',
      fixed: h('div', { class: 'tr-p-new' }, wide('Neues Gespräch', 'plus', fresh, 'tr-quiet'), all.length > 0 && section('Gespräche')),
      body: [
        all.map((one) => h('button', { type: 'button', class: `tr-p-talk${one.chat ? ' tr-p-chat' : ''}`, onclick: one.onclick },
          h('b', { dir: 'auto' }, one.title), h('small', {}, one.sub))),
        !all.length && note('Noch keine Gespräche.'),
      ],
      foot: [
        wide('Zurück zum Chat', 'back', () => ctx.close(), 'tr-quiet'),
        wide('Einstellungen', null, () => open('settings'), 'tr-quiet'),
      ],
    };
  }

  const stamp = (at) => `${new Date(at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} ${clock(at)}`;

  // A new conversation of the kind that is open.
  function fresh() {
    const asking = ctx.current() === 'ask';
    close();
    if (asking) ctx.chat.fresh();
    else ctx.resume(null);
  }

  // ---------------------------------------------------------------- history

  function history() {
    const list = ctx.history.list();
    const chats = ctx.chat?.list() ?? [];
    return {
      title: 'Verlauf',
      body: [
        wide('Neues Gespräch', 'plus', fresh, 'tr-quiet'),
        list.length > 0 && card(list.map((one) => link(one.title || 'Gespräch', `${when(one.at)} · ${talkLine(one)}`,
          '', () => open('conversation', one.id)))),
        list.length > 0 && danger('Verlauf löschen', forgetAll),
        chats.length > 0 && section('Chats mit der Figur'),
        chats.length > 0 && card(chats.map((one) => link(one.title || 'Chat', stamp(one.updated), '',
          () => { close(); ctx.tab('ask'); ctx.chat.open(one.id); }))),
        !list.length && !chats.length && note('Noch keine Gespräche. Sie werden nur auf diesem Handy gemerkt.'),
      ],
    };
  }

  // ---------------------------------------------------------------- one conversation

  // The sentences with their dates, seen from the day they were said.
  function appointments(one) {
    const found = new Map();
    const today = new Date().toLocaleDateString('sv-SE');
    for (const turn of one.turns) {
      const text = turn.from === 'de' ? turn.source : turn.to === 'de' ? turn.target : '';
      if (!text) continue;
      for (const date of dates(text, new Date(turn.at))) {
        if (date.iso >= today) found.set(`${date.iso} ${date.time}`, { ...date, turn, text });
      }
    }
    return [...found.values()].sort((a, b) => a.iso.localeCompare(b.iso));
  }

  function transcript(one) {
    const lines = one.turns.map((turn) => `${turn.who === 'me' ? 'Ich' : 'Gegenüber'}: ${turn.from === one.me ? turn.source : turn.target}`);
    let text = lines.join('\n');
    const cut = text.length > LIMIT;
    if (cut) text = text.slice(-LIMIT).replace(/^[^\n]*\n/, '');
    return { text, cut };
  }

  function stopSummary() {
    job?.abort.abort();
    job = null;
  }

  async function summarise(id) {
    stopSummary();
    const one = ctx.history.get(id);
    const mine = { id, abort: new AbortController(), text: '', error: '', node: null };
    job = mine;
    render();
    try {
      for await (const piece of ctx.ask(SUMMARY(german(one.me)), transcript(one).text, mine.abort.signal)) {
        if (job !== mine) return;
        mine.text += piece;
        if (mine.node) mine.node.textContent = mine.text.replace(/\*\*/g, '');
      }
      if (job !== mine) return;
      const text = mine.text.replace(/\*\*/g, '').trim();
      if (!text) throw new Error('Es kam keine Antwort.');
      ctx.history.setSummary(id, text);
      job = null;
    } catch (error) {
      if (job !== mine) return;
      mine.error = error.message || 'Es kam keine Antwort.';
    }
    render();
  }

  function summaryCard(one) {
    const label = h('small', { class: 'tr-p-kicker' }, 'Zusammenfassung · von der Figur, kann falsch sein');
    const serious = SERIOUS.test(`${one.title} ${transcript(one).text}`)
      && h('p', { class: 'tr-p-ask' }, 'Bei Gesundheit und Gericht: bitte nachfragen.');
    const button = (text, onclick) => h('button', { type: 'button', class: 'tr-p-chip', onclick }, text);
    if (job?.id === one.id && !job.error) {
      const text = h('p', { class: 'tr-p-summary', 'aria-live': 'polite' }, job.text);
      job.node = text;
      return card(h('div', { class: 'tr-p-sum' }, label, text,
        h('p', { class: 'tr-p-busy' }, 'Die Figur schreibt …'), serious,
        button('Abbrechen', () => { stopSummary(); render(); })));
    }
    if (job?.id === one.id) {
      return card(h('div', { class: 'tr-p-sum' }, label,
        h('p', { class: 'tr-p-fail', role: 'alert' }, `Die Zusammenfassung hat nicht geklappt. ${job.error}`),
        button('Nochmal versuchen', () => summarise(one.id))));
    }
    if (!one.summary) {
      return card(h('div', { class: 'tr-p-sum' }, label, button('Zusammenfassen', () => summarise(one.id))));
    }
    // A figure the model brought along by itself is pointed out.
    const source = one.turns.map((turn) => `${turn.source} | ${turn.target} | ${turn.original ?? ''}`).join(' | ');
    const extra = numbers([source, source, source].join(' | '), one.summary).extra;
    return card(h('div', { class: 'tr-p-sum' }, label,
      h('p', { class: 'tr-p-summary', dir: 'auto' }, one.summary),
      extra.length > 0 && h('p', { class: 'tr-p-mark tr-p-bad' }, icon('warn', 15), `Steht so nicht im Gespräch: ${extra.join(', ')}`),
      transcript(one).cut && h('p', { class: 'tr-p-ask' }, 'Das Gespräch ist lang: nur der letzte Teil ist zusammengefasst.'),
      serious,
      button('Neu erstellen', () => summarise(one.id))));
  }

  async function badgeData() {
    if (printBadge === null) {
      try {
        const blob = await (await fetch('translate/badge/color.png')).blob();
        printBadge = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
      } catch { return ''; }
    }
    return printBadge ?? '';
  }

  async function print(one) {
    if (!ctx.bridge.available) return say('Als PDF speichern geht nur in der App.');
    const image = await badgeData();
    let html = ctx.history.html(one.id);
    if (image) html = html.replace('<footer>', `<footer><img src="${image}" alt="powered by Google Translate" height="16"><br>`);
    ctx.bridge.post({ type: 'tr.print', title: one.title || 'Gespräch', html });
  }

  function rename(one) {
    const name = field('Name des Gesprächs', { value: one.title, maxlength: 80 });
    const form = h('form', { class: 'tr-p-form' }, name.el, h('button', { type: 'submit', class: 'tr-primary tr-p-wide' }, 'Speichern'));
    const box = ask('Umbenennen', form);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      ctx.history.rename(one.id, name.input.value);
      box.close();
      render();
    });
  }

  function reminder(one, date) {
    const { turn, text } = date;
    const title = text.length > 100 ? `${text.slice(0, 99)}…` : text;
    const label = `${date.label}${date.time ? `, ${date.time}` : ''}`;
    const original = turn.original ?? turn.source;
    const box = card(
      link('Erinnern', `${label}, in den Kalender`, 'bell', () => {
        if (!ctx.bridge.available) return say('Der Kalender geht nur in der App.');
        ctx.bridge.post({ type: 'tr.calendar', title: `${one.title || 'Gespräch'}: ${title}`, date: date.iso, time: date.time });
      }),
      h('div', { class: 'tr-p-original' },
        h('small', {}, 'Datum im Original prüfen:'),
        h('q', { dir: 'auto', lang: turn.from }, original),
        original !== text && h('small', {}, 'Übersetzt:'),
        original !== text && h('q', { dir: 'auto', lang: 'de' }, text),
        original !== text && google()));
    box.classList.add('tr-p-remind');
    return box;
  }

  function conversation(id) {
    const one = ctx.history.get(id);
    if (!one) return null;
    const count = many(one.turns.length, 'Satz', 'Sätze');
    const tool = (label, iconName, onclick) => h('button', { type: 'button', onclick }, icon(iconName, 21), h('span', {}, label));
    return {
      title: one.title || 'Gespräch',
      sub: `${when(one.at)} · ${count}`,
      body: [
        summaryCard(one),
        card(
          link('Sätze lesen', count, 'keys', () => open('turns', id)),
          link('Gespräch fortsetzen', `${bidi(own(one.me))} / ${bidi(own(one.other))}`, 'mic', () => { close(); ctx.resume(id); })),
        h('div', { class: 'tr-p-tools' },
          tool('PDF speichern', 'file', () => print(one)),
          tool('Teilen', 'share', () => (ctx.bridge.available ? ctx.share(ctx.history.text(id)) : say('Teilen geht nur in der App.'))),
          tool('Umbenennen', 'edit', () => rename(one))),
        appointments(one).slice(0, 4).map((date) => reminder(one, date)),
        danger('Gespräch löschen', () => confirm('Gespräch löschen?', `„${one.title || 'Gespräch'}“ (${count}) wird von diesem Handy gelöscht.`, 'Löschen', () => {
          stopSummary();
          ctx.history.remove(id);
          back();
        })),
        note('Maschinell erstellt, bitte prüfen.'),
      ],
    };
  }

  function figureCheck(turn) {
    const result = numbers(turn.original ?? turn.source, turn.target);
    if (!result.has) return null;
    if (result.ok) return h('span', { class: 'tr-p-mark tr-p-ok' }, icon('check', 15), 'Zahlen gleich');
    const text = result.missing.length && result.extra.length
      ? `Zahl weicht ab: ${result.missing.join(', ')} / ${result.extra.join(', ')}`
      : result.missing.length ? `Zahl fehlt: ${result.missing.join(', ')}` : `Zahl zusätzlich: ${result.extra.join(', ')}`;
    return h('span', { class: 'tr-p-mark tr-p-bad' }, icon('warn', 15), text);
  }

  async function read(turn) {
    message = '';
    try {
      await ctx.bridge.say(turn.target, turn.to);
    } catch (error) {
      say(`Vorlesen hat nicht geklappt. ${error.message}`);
    }
  }

  function turns(id) {
    const one = ctx.history.get(id);
    if (!one) return null;
    return {
      title: one.title || 'Gespräch',
      sub: many(one.turns.length, 'Satz', 'Sätze'),
      body: [
        one.turns.map((turn) => h('article', { class: `tr-p-line${turn.who === 'me' ? '' : ' tr-p-theirs'}` },
          h('small', {}, `${clock(turn.at)} · ${turn.who === 'me' ? 'Du' : 'Gegenüber'} · ${bidi(own(turn.from))} → ${bidi(own(turn.to))}`),
          h('p', { class: 'tr-p-source', dir: 'auto', lang: turn.from }, turn.source),
          turn.simple && turn.original && h('p', { class: 'tr-p-ask' },
            'Von der Figur einfacher gesagt, kann falsch sein. Gesagt: ', h('q', { dir: 'auto' }, turn.original)),
          h('p', { class: 'tr-p-target', dir: 'auto', lang: turn.to }, turn.target),
          h('div', { class: 'tr-p-marks' },
            figureCheck(turn),
            (turn.used ?? []).filter((word) => !word.kept).map((word) => h('span', { class: 'tr-p-mark tr-p-bad' },
              icon('warn', 15), h('span', { dir: 'auto' }, `Wörterbuch nicht angekommen: ${word.term} → ${word.target}`)))),
          h('div', { class: 'tr-p-foot' },
            google(),
            iconButton('sound', 'Vorlesen', () => read(turn), 'tr-p-small'),
            iconButton('copy', 'Kopieren', () => ctx.copy(turn.target), 'tr-p-small')))),
        note('Maschinell erstellt, bitte prüfen.'),
      ],
    };
  }

  // ---------------------------------------------------------------- packs and words

  function packs() {
    const all = ctx.words.packs();
    const total = all.filter((pack) => pack.on).reduce((sum, pack) => sum + pack.count, 0);
    const mine = ctx.words.own().length;
    return {
      title: 'Pakete',
      sub: total ? `${total} Wörter in 3 Sprachen` : 'Alle Pakete sind aus',
      body: [
        card(all.map((pack) => row({
          title: pack.name,
          iconName: pack.icon,
          end: toggle(pack.on, pack.name, (on) => { ctx.words.setPack(pack.id, on); render(); slide(pack.name, on); }),
        }))),
        card(link('Eigene Wörter', `${many(mine, 'Wort', 'Wörter')} · gehen immer vor`, 'edit', () => open('words'))),
        note('Die Pakete gelten zwischen Deutsch, Englisch und Spanisch.'),
      ],
    };
  }

  function addWord() {
    const { me, other } = ctx.prefs.get();
    const word = field(`Wort (${german(me)})`, { maxlength: 60, required: true });
    const translation = field(`Übersetzung (${german(other)})`, { maxlength: 60, placeholder: 'Leer: bleibt gleich, für Namen' });
    const form = h('form', { class: 'tr-p-form' }, word.el, translation.el,
      h('button', { type: 'submit', class: 'tr-primary tr-p-wide' }, 'Hinzufügen'));
    const box = ask('Wort hinzufügen', form);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!word.input.value.trim()) return word.input.focus();
      ctx.words.add(word.input.value, translation.input.value);
      box.close();
      render();
    });
    word.input.focus();
  }

  function words() {
    const list = ctx.words.own();
    const { me, other } = ctx.prefs.get();
    // Said only for a word that belongs to other languages than those in use.
    const elsewhere = ({ word, translation, langs: pair }) => pair && word.toLowerCase() !== translation.toLowerCase()
      && !(pair.includes(me) && pair.includes(other));
    return {
      title: 'Eigene Wörter',
      sub: 'Gilt in beide Richtungen, auch für Namen.',
      body: [
        list.length > 0 && card(list.map((entry, index) => row({
          title: entry.word,
          sub: elsewhere(entry) ? `${bidi(entry.translation)} · nur ${entry.langs.map(german).join(' und ')}` : entry.translation,
          end: iconButton('trash', `${entry.word} löschen`, () => { ctx.words.remove(index); render(); }, 'tr-p-small'),
        }))),
        wide('Wort hinzufügen', 'plus', addWord),
      ],
    };
  }

  // ---------------------------------------------------------------- settings

  // Android answers tr.langs; the ids are far above those of the bridge's own questions.
  let question = 900000000;
  let waiting = null; // {id, timer}
  const answered = (message_) => {
    if (!waiting || message_.id !== waiting.id) return;
    clearTimeout(waiting.timer);
    waiting = null;
    if (message_.type === 'tr.error') langs = { downloaded: langs?.downloaded ?? null, error: message_.message };
    else langs = { downloaded: message_.downloaded ?? [], error: '' };
    if (top()?.name === 'langs') render();
  };
  ctx.bridge.on('tr.langs', answered);
  ctx.bridge.on('tr.error', answered);

  function sendLangs(message_) {
    if (!ctx.bridge.available) {
      langs = { downloaded: null, error: 'Die Sprachpakete gibt es nur in der App.' };
      return;
    }
    clearTimeout(waiting?.timer);
    const id = ++question;
    waiting = {
      id,
      timer: setTimeout(() => answered({ type: 'tr.error', id, message: 'Die Liste lässt sich gerade nicht lesen.' }), ANSWER_MS),
    };
    ctx.bridge.post({ ...message_, id });
  }
  const loadLangs = () => sendLangs({ type: 'tr.langs' });

  function packRows() {
    if (!langs?.downloaded) {
      return [note(langs?.error || 'Wird nachgesehen …')];
    }
    const codes = [...langs.downloaded].sort((a, b) => german(a).localeCompare(german(b), 'de'));
    return [
      langs.error && h('p', { class: 'tr-p-message', role: 'alert' }, langs.error),
      codes.length > 0 && card(codes.map((code) => row({
        title: german(code),
        sub: code === 'en' ? 'Gehört fest dazu' : 'Etwa 30 MB',
        end: code !== 'en' && iconButton('trash', `Sprachpaket ${german(code)} löschen`, () => confirm(
          `${german(code)} löschen?`,
          'Beim nächsten Übersetzen in diese Sprache lädt dein Handy das Paket neu (etwa 30 MB, mit Internet).',
          'Löschen', () => { sendLangs({ type: 'tr.delete', lang: code }); render(); }), 'tr-p-small'),
      }))),
      !codes.length && note('Noch keine geladen.'),
    ];
  }

  function chooseTheme() {
    const { theme } = ctx.prefs.get();
    const box = ask('Darstellung', card(THEMES.map(([value, label]) => row({
      title: label,
      end: value === theme && icon('check', 19),
      onclick: () => { box.close(); ctx.prefs.set({ theme: value }); },
    }))));
  }

  // A switch that was drawn anew still glides to where it was put.
  function slide(label, on) {
    const input = el.querySelector(`.tr-p-content:not(.tr-p-old) .tr-switch[aria-label="${CSS.escape(label)}"]`);
    if (!input) return;
    input.checked = !on;
    void getComputedStyle(input, '::after').transform; // where it starts from
    input.checked = on;
  }

  // Few rows: what is changed rarely lies one step further.
  function settings() {
    const prefs = ctx.prefs.get();
    const switcher = (title, sub, key) => row({ title, sub, end: toggle(prefs[key], title, (on) => { ctx.prefs.set({ [key]: on }); slide(title, on); }) });
    const between = () => h('hr', { class: 'tr-p-line-between' });
    return {
      title: 'Einstellungen',
      body: [
        section('Hören und Sprechen'),
        card(switcher('Vorlesen', 'Übersetzung laut sprechen', 'speak')),
        between(),
        section('Fachwörter und Sprachen'),
        card(
          link('Pakete', `${ctx.words.activeCount()} von ${ctx.words.packs().length} an`, '', () => open('packs')),
          link('Sprachen auf dem Handy', 'Zum Übersetzen ohne Internet', '', () => open('langs'))),
        between(),
        section('Aussehen'),
        card(
          link('Darstellung', THEMES.find(([value]) => value === prefs.theme)?.[1] ?? 'Wie das Handy', '', chooseTheme),
          switcher('Effekte reduzieren', 'Weniger Bewegung', 'reduce')),
        between(),
        card(link('Über das Übersetzen', 'Wer übersetzt, und was Google erfährt', '', () => open('about'))),
      ],
    };
  }

  function languages() {
    return { title: 'Sprachen', sub: 'Sprachpakete von Google', body: [packRows()] };
  }

  function about() {
    return {
      title: 'Über das Übersetzen',
      body: [
        card(h('div', { class: 'tr-p-sum' },
          h('p', { class: 'tr-p-text' }, 'Die Übersetzung macht „Google Translate“, direkt auf deinem Handy. Texte und Fotos werden zum Übersetzen nicht an Google geschickt.'),
          h('p', { class: 'tr-p-text' }, 'Google bekommt aber Nutzungsdaten, zum Beispiel Sprachpaar, Gerät und Dauer.'),
          h('p', { class: 'tr-p-text' }, 'Zusammenfassungen und Erklärungen schreibt die Figur, nicht Google. Sie können falsch sein.'),
          h('button', { type: 'button', class: 'tr-p-chip', onclick: () => ctx.open('http://translate.google.com') }, 'translate.google.com'),
          google())),
        section('Haftungsausschluss'),
        card(h('div', { class: 'tr-p-sum' },
          h('p', { class: 'tr-p-text' }, 'Dieser Dienst kann Übersetzungen enthalten, die von Google bereitgestellt werden. Google übernimmt für die Übersetzungen keine Gewährleistung, weder ausdrücklich noch stillschweigend. Das gilt auch für Richtigkeit und Zuverlässigkeit sowie für die stillschweigende Gewährleistung der Marktgängigkeit, der Eignung für einen bestimmten Zweck und der Nichtverletzung von Rechten Dritter.'),
          h('p', { class: 'tr-p-fine', lang: 'en' }, 'THIS SERVICE MAY CONTAIN TRANSLATIONS POWERED BY GOOGLE. GOOGLE DISCLAIMS ALL WARRANTIES RELATED TO THE TRANSLATIONS, EXPRESS OR IMPLIED, INCLUDING ANY WARRANTIES OF ACCURACY, RELIABILITY, AND ANY IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.'))),
        note('Gespräche und eigene Wörter werden nur auf diesem Handy gespeichert.'),
      ],
    };
  }

  const views = { menu, history, conversation, turns, packs, words, settings, langs: languages, about };

  ctx.prefs.watch(() => { if (stack.length) render(); });

  return { el, open, back, close };
}
