// The screens beside the two tabs: history, one conversation, packs, own words
// and settings. They lie over the tab that opened them.
import { after, enter, badge, card, h, head, icon, iconButton, row, sheet, sky, toggle } from './ui.js';
import { german, own } from './languages.js';
import { dates, numbers } from './checks.js';

const SERIOUS = /gericht|anwalt|anwält|klage|polizei|arzt|ärzt|gesundheit|krank|diagnose|medikament|tablette|schmerz|operation|klinik|impf/i;
const SUMMARY = (language) => `Du fasst ein Gespräch zusammen, das mit einem Übersetzer geführt wurde. Antworte auf ${language}, in höchstens fünf kurzen Sätzen, ohne Überschrift und ohne Aufzählungszeichen. Nenne, was vereinbart ist und was noch offen ist. Behalte Zahlen, Daten, Uhrzeiten, Beträge und Namen genau so, wie sie dastehen. Erfinde nichts.`;
const LIMIT = 6000; // letters the model is given
const THEMES = [['auto', 'Wie das Handy'], ['light', 'Hell'], ['dark', 'Dunkel']];
const ANSWER_MS = 8000;

const bidi = (text) => `\u2068${text}\u2069`; // an Arabic name inside a German line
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

  const top = () => stack[stack.length - 1];
  const night = () => Boolean(el.closest('.tr')?.classList.contains('night'));
  const google = (dark = night()) => badge(dark, ctx.open);

  function open(name, arg) {
    ctx.bridge.hush();
    message = '';
    const last = top();
    if (!last || last.name !== name || last.arg !== arg) stack.push({ name, arg });
    el.hidden = false;
    if (name === 'settings') loadLangs();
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
    const before = key === shown ? el.querySelector('.tr-scroll')?.scrollTop ?? 0 : 0;
    shown = key;
    const cross = stack.length === 1 && (name === 'history' || name === 'settings');
    const background = sky(view.sky ?? 'blue', 0);
    background.style.setProperty('--h', `calc(var(--top, 0px) + ${view.height ?? 330}px)`);
    const scroll = h('div', { class: 'tr-scroll' },
      h('div', { class: 'tr-title' }, h('h1', { dir: 'auto' }, view.title), view.sub && h('p', {}, view.sub)),
      message && h('p', { class: 'tr-p-message', role: 'alert' }, message),
      view.body.flat(Infinity));
    el.replaceChildren(h('div', { class: 'tr-screen', 'data-panel': name },
      background,
      head({ left: cross ? 'x' : 'back', onleft: back }),
      scroll));
    scroll.scrollTop = before;
    if (!changed) return;
    // The history slides in from the left, the other lists rise; deeper comes
    // from the right and back from the left.
    const screen = el.firstChild;
    if (!from) enter(screen, name === 'history' ? { x: -56, y: 0, time: 380 } : { y: 48, scale: 0.98, time: 380 });
    else enter(screen, { x: stack.length > from ? 44 : -44, y: 0 });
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

  // ---------------------------------------------------------------- history

  function history() {
    const list = ctx.history.list();
    return {
      title: 'Verlauf',
      height: 270, // the headings below stand on the pale part
      body: [
        wide('Neues Gespräch', 'plus', () => { close(); ctx.resume(null); }),
        list.length > 0 && section('Gespräche'),
        list.length > 0 && card(list.map((one) => link(one.title || 'Gespräch',
          `${when(one.at)} · ${bidi(own(one.me))} / ${bidi(own(one.other))} · ${many(one.count, 'Satz', 'Sätze')}`,
          '', () => open('conversation', one.id)))),
        list.length > 0 && danger('Verlauf löschen', forgetAll),
        !list.length && note('Noch keine Gespräche. Was du unter „Sprechen“ übersetzt, wird nur auf diesem Handy gemerkt.'),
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
      return card(h('div', { class: 'tr-p-sum' }, label,
        h('p', { class: 'tr-p-text' }, 'Die Figur kann das Gespräch kurz zusammenfassen.'),
        button('Zusammenfassen', () => summarise(one.id))));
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
    return card(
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
  }

  function conversation(id) {
    const one = ctx.history.get(id);
    if (!one) return null;
    const count = many(one.turns.length, 'Satz', 'Sätze');
    return {
      sky: 'ember',
      title: one.title || 'Gespräch',
      sub: `${when(one.at)} · ${count}`,
      body: [
        summaryCard(one),
        card(
          link('Sätze lesen', count, 'keys', () => open('turns', id)),
          link('Gespräch fortsetzen', `${bidi(own(one.me))} / ${bidi(own(one.other))}`, 'mic', () => { close(); ctx.resume(id); }),
          link('PDF speichern', 'Gesprächsprotokoll', 'file', () => print(one)),
          link('Teilen', '', 'share', () => (ctx.bridge.available ? ctx.share(ctx.history.text(id)) : say('Teilen geht nur in der App.'))),
          link('Umbenennen', '', 'edit', () => rename(one))),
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
      sky: 'ember',
      height: 230,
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
          end: toggle(pack.on, pack.name, (on) => { ctx.words.setPack(pack.id, on); render(); }),
        }))),
        card(link('Eigene Wörter', `${many(mine, 'Wort', 'Wörter')} · gehen immer vor`, 'edit', () => open('words'))),
        note('Deine Wörter  ›  Pakete  ›  Google'),
        note('Die Pakete gelten zwischen Deutsch, Englisch und Spanisch. Kommt ein Wort nicht an, steht das unter der Übersetzung.'),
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
        card(h('p', { class: 'tr-p-equals' }, h('b', {}, 'Wort'), ' = ', h('b', {}, 'Übersetzung'))),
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
    if (top()?.name === 'settings') render();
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

  async function chooseMine() {
    const { me, other } = ctx.prefs.get();
    const code = await ctx.pickLanguage({ current: me, title: 'Meine Sprache' });
    if (!code || code === me) return;
    ctx.prefs.set({ me: code, ...(code === other && { other: me }) });
  }

  function settings() {
    const prefs = ctx.prefs.get();
    const switcher = (title, key, sub = '') => row({ title, sub, end: toggle(prefs[key], title, (on) => ctx.prefs.set({ [key]: on })) });
    return {
      title: 'Einstellungen',
      height: 190,
      body: [
        section('Sprache und Ton'),
        card(
          link('Meine Sprache', bidi(own(prefs.me)), '', chooseMine),
          switcher('Vorlesen', 'speak', 'Übersetzungen laut vorlesen')),
        section('Aussehen'),
        card(
          link('Darstellung', THEMES.find(([value]) => value === prefs.theme)?.[1] ?? 'Wie das Handy', '', chooseTheme),
          switcher('Effekte reduzieren', 'reduce')),
        section('Wörter'),
        card(
          link('Pakete', `${ctx.words.activeCount()} von ${ctx.words.packs().length} an`, 'cube', () => open('packs')),
          link('Eigene Wörter', many(ctx.words.own().length, 'Wort', 'Wörter'), 'edit', () => open('words'))),
        section('Sprachpakete von Google'),
        packRows(),
        section('Daten'),
        card(link('Verlauf löschen', many(ctx.history.list().length, 'Gespräch', 'Gespräche'), 'trash', forgetAll),
          link('Über das Übersetzen', '', 'lock', () => open('about'))),
      ],
    };
  }

  function about() {
    return {
      title: 'Über das Übersetzen',
      height: 260,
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

  const views = { history, conversation, turns, packs, words, settings, about };

  ctx.prefs.watch(() => { if (stack.length) render(); });

  return { el, open, back, close };
}
