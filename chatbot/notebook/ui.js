// The notebooks: the view over the chat (as /Übersetzen is), its screens and
// the three tabs of a notebook: Quellen, Fragen, Netz. Everything from a source
// is put on the screen as text, never as HTML.
import { card, enter, h, iconButton, icon, row, still } from '../translate/ui.js';
import { LIMITS as FILE_LIMITS, openDocument, textOf } from '../translate/docx.js';
import { helpFor, inCrisis, keptHere, lookupQuery, neverSearched } from '../reply.js';
import { createNet } from './graph-ui.js';
import { createGather } from './gather.js';
import { fromWikipedia, hostOf, proposal } from './web.js';
import { sentences } from './text.js';
import { createStore, MAX, newId, tidyText } from './store.js';
import { pick } from './search.js';
import { NOT_IN, SYSTEM, buildPrompt, quotesAreReal, readAnswer } from './ask.js';
import { check, choices, cloze, kindOf, pool, terms } from './quiz.js';
import { PREFIX, layout, pocketText } from '../research/report.js';
import { swipeClose } from '../swipe.js';

const COVERS = ['blue', 'violet', 'ember'];
const PHOTO_SIDE = 2560; // px, the longest side that is read (as the camera of "Lesen")
const KINDS = { text: 'Text', file: 'Datei', photo: 'Buchfoto', pdf: 'PDF', learn: 'Aus /Lernen', web: 'Web', report: 'KI-Bericht' };
const ICONS = { text: 'menu', file: 'file', photo: 'cam', pdf: 'file', learn: 'cap', web: 'search', report: 'file' };
const day = (time) => new Date(time).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
const MARKS = { keep: 'Gemerkt', unclear: 'Unklar', '': 'Notiz' };

const coverOf = (id) => COVERS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COVERS.length];
const sky = (colour, height) => {
  const el = h('div', { class: `tr-sky tr-${colour}`, 'aria-hidden': 'true' });
  el.style.setProperty('--h', `${height}px`);
  return el;
};
const orb = () => h('span', { class: 'tr-orb', 'aria-hidden': 'true' });
const badge = (number) => h('i', { class: 'nb-num', 'aria-label': `Quelle ${number}` }, String(number));
const action = (label, onclick, cls = 'tr-quiet', more = {}) => h('button', { type: 'button', class: cls, onclick, ...more }, label);

// Three terms joined by lines: the net has no picture in translate/ui.js.
function netIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('tr-icon');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', 'M10.800 7.200L7 15.300M13.200 7.200L17 15.300M8 17.500h8M14 5.500a2 2 0 11-4 0 2 2 0 014 0zM8 17.500a2 2 0 11-4 0 2 2 0 014 0zM20 17.500a2 2 0 11-4 0 2 2 0 014 0z');
  svg.append(path);
  return svg;
}

/** The sentences of a source, paragraph by paragraph. */
const paragraphsOf = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean)
  .map((line) => ({ text: line, sentences: sentences(line) }));

/**
 * `app` is what the chat lends: bridge (translate/bridge.js), ask(system, text,
 * signal) → the model's words, ready(), group(), online(), notice(), onOpen(),
 * onClose(), web() → {allowed, possible, key}, search(query, signal), open(url),
 * placed() (the colour of the place may have changed), flash(x, y), haptic(kind),
 * keep(text, element) and kept(text) for the pocket.
 */
export function createNotebooks(app) {
  let store = null;
  let root = null;
  let screen;
  let netBox;
  let tabs;
  let view = { name: 'books' };
  let net = null; // {book, handle}
  let running = null; // {control, entry}: the one question being answered
  let reading = null; // AbortController of the photo or file being read
  const threads = new Map(); // "book/chat" → the questions shown in that chat
  const openChat = new Map(); // book id → the chat on screen
  const drafts = new Map(); // book id → a question typed and not yet asked
  let gather = null;

  // ------------------------------------------------------------------ frame

  function build() {
    store = createStore(globalThis.localStorage);
    root = h('div', { class: 'tr nb night', hidden: true, role: 'dialog', 'aria-label': 'Notizbücher' });
    screen = h('div', { class: 'tr-screen nb-screen' });
    netBox = h('div', { class: 'nb-net', hidden: true });
    tabs = h('nav', { class: 'tr-tabs nb-tabs', hidden: true, 'aria-label': 'Teile des Notizbuchs' },
      h('i', { 'aria-hidden': 'true' }),
      [['quellen', 'Quellen', () => icon('file', 24)], ['fragen', 'Fragen', orb], ['netz', 'Netz', netIcon]]
        .map(([name, label, glyph]) => h('button', { type: 'button', 'data-tab': name, onclick: () => go({ name: 'book', id: view.id, tab: name }) },
          glyph(), h('span', {}, label))));
    root.append(screen, netBox, tabs);
    document.body.append(root);
    new ResizeObserver(placeNotice).observe(root); // (the keyboard moves the foot)
    gather = createGather({
      app, sheet, notice, stopAsking,
      store: () => store,
      render: () => render(),
      help: (text) => helpSheet(helpFor(app.group(), text)),
      review: (bookId, found) => reviewSheet(bookId, found),
      openSource: (bookId, sourceId) => openSource(bookId, sourceId),
      go: (next) => go(next),
    });
  }

  let toast = null;
  let toastTimer = 0;
  function notice(text) {
    toast?.remove();
    clearTimeout(toastTimer);
    const mine = h('div', { class: 'tr-notice', role: 'status' }, text);
    toast = mine;
    // In a sheet it takes a row of its own under the title, so it lies on nothing.
    const open = [...root.querySelectorAll('dialog[open]')].pop();
    if (open) open.querySelector('h2').after(mine);
    else {
      root.append(mine);
      placeNotice();
    }
    enter(mine, { y: 12 });
    toastTimer = setTimeout(() => mine.remove(), Math.min(9000, 2500 + text.length * 55));
  }

  // Elsewhere it stands just above what is at the foot: a button, the question
  // field, the legend of the net or the tabs. (offsetTop: a part that is still
  // coming in counts where it will stand.)
  function placeNotice() {
    if (toast?.parentElement !== root) return;
    const tops = [...root.querySelectorAll('.nb-foot, .nb-composer, .net-foot:not(.net-gone), .net-sheet:not([hidden]), .nb-tabs')]
      .filter((part) => part.getClientRects().length)
      .map((part) => {
        let top = 0;
        for (let el = part; el && el !== root; el = el.offsetParent) top += el.offsetTop;
        return top;
      });
    toast.style.bottom = tops.length ? `${root.clientHeight - Math.min(...tops) + 8}px` : '';
  }

  // Says why a change was not made; true if it was.
  function done(result) {
    if (!result.ok) notice(result.error);
    return result.ok;
  }

  /** A sheet from below (a <dialog>, so that Android's back button closes it). */
  function sheet(title, fill, { onclose, keep = false, cls = '' } = {}) {
    const body = h('div', { class: 'tr-sheet-body' });
    const el = h('dialog', { class: `tr-sheet nb-sheet ${cls}`.trim(), 'aria-label': title },
      h('div', { class: 'tr-grab' }), h('h2', {}, title), body);
    el.addEventListener('click', (event) => {
      if (!keep && event.target === el && event.clientY < el.getBoundingClientRect().top) el.close();
    });
    el.addEventListener('close', () => {
      setTimeout(() => el.remove(), still(root) ? 0 : 360);
      onclose?.();
      app.placed?.();
    });
    root.querySelectorAll('dialog:not([open])').forEach((old) => old.remove());
    // (Not where a wipe would throw work away.)
    if (!keep) swipeClose(el, () => el.close());
    root.append(el);
    fill(body, () => el.close());
    el.showModal();
    app.placed?.();
    return el;
  }
  const closeSheets = () => root.querySelectorAll('dialog[open]').forEach((el) => el.close());

  function menu(title, entries) {
    sheet(title, (body, close) => {
      body.append(card(entries.map(([label, run]) => row({ title: label, onclick: () => { close(); run(); } }))));
    });
  }

  function nameSheet(title, value, save, label = 'Speichern', max = MAX.name) {
    sheet(title, (body, close) => {
      const input = h('input', { class: 'tr-field', maxlength: String(max), 'aria-label': 'Name', placeholder: 'z. B. Licht und Linsen', autocomplete: 'off' });
      input.value = value;
      body.append(h('form', { class: 'nb-form', onsubmit: (event) => {
        event.preventDefault();
        if (!input.value.trim()) return input.focus();
        if (save(input.value)) close();
      } }, input, h('button', { type: 'submit', class: 'tr-primary' }, label), action('Abbrechen', close)));
    });
  }

  function confirmSheet(title, text, yes, run) {
    sheet(title, (body, close) => {
      body.append(h('p', { class: 'nb-hint' }, text),
        action(yes, () => { close(); run(); }, 'tr-primary nb-destroy'), action('Abbrechen', close));
    });
  }

  function header(title, more = null, extra = null) {
    return h('header', { class: 'tr-head' },
      iconButton('back', 'Zurück', () => back()),
      h('b', {}, title),
      h('div', {}, extra, more && iconButton('dots', 'Mehr', more)));
  }

  // --------------------------------------------------------------- the views

  function go(next) {
    const before = view;
    view = next;
    if (net && !(next.id === net.book || next.book === net.book)) dropNet();
    render(before.name !== next.name || before.tab !== next.tab);
  }

  function render(fresh = false) {
    if (!root || root.hidden) return;
    const scrolled = fresh ? 0 : screen.querySelector('.tr-scroll')?.scrollTop ?? 0;
    const bookId = view.id ?? view.book;
    const book = bookId ? store.book(bookId) : null;
    if (bookId && !book) view = { name: 'books' };
    // (An answer that arrives must not take the keyboard from the next question.)
    const typing = document.activeElement?.classList.contains('nb-input');
    screen.replaceChildren(...{
      books: drawBooks,
      book: () => ({ quellen: drawSources, fragen: drawAsk, netz: drawNetHead })[view.tab](book),
      source: () => drawSource(book),
      marks: () => drawMarks(book),
      cloze: () => drawCloze(book),
    }[view.name]().filter(Boolean));
    const tab = view.name === 'book' ? view.tab : '';
    root.dataset.view = tab || view.name;
    root.classList.toggle('nb-fresh', fresh); // (what is new on the screen may come in)
    if (typing && !fresh) screen.querySelector('.nb-input')?.focus();
    tabs.hidden = view.name !== 'book';
    if (tab) {
      tabs.dataset.on = tab;
      for (const button of tabs.querySelectorAll('button')) button.setAttribute('aria-current', String(button.dataset.tab === tab));
    }
    netBox.hidden = tab !== 'netz';
    if (tab === 'netz') showNet(book);
    const scroll = screen.querySelector('.tr-scroll');
    if (scroll) scroll.scrollTop = scrolled;
    if (fresh) screen.querySelectorAll('.tr-head ~ *:not(.tr-sky)').forEach((part) => enter(part, { y: 10, time: 260 }));
    placeNotice();
    app.placed?.();
  }

  // ------------------------------------------------------------- notebooks

  const newBook = () => nameSheet('Neues Notizbuch', '', (name) => {
    const result = store.addBook(name);
    if (done(result)) go({ name: 'book', id: result.id, tab: 'quellen' });
    return result.ok;
  }, 'Anlegen');

  function drawBooks() {
    const books = store.books();
    const recent = books.filter((book) => book.last).sort((a, b) => b.asked - a.asked)[0];
    if (recent) books.splice(0, 0, ...books.splice(books.indexOf(recent), 1));
    const about = (book) => [
      book.sources.length === 0 ? 'noch keine Quelle' : book.sources.length === 1 ? '1 Quelle' : `${book.sources.length} Quellen`,
      book.marks.length === 0 ? '' : book.marks.length === 1 ? '1 Stelle' : `${book.marks.length} Stellen`,
    ].filter(Boolean).join(', ');
    return [
      sky('blue', 440),
      header('', books.length ? () => menu('Notizbücher', [['Alle Notizbücher löschen', () => confirmSheet(
        'Alle löschen?', 'Alle Notizbücher mit ihren Quellen, Stellen und Netzen werden gelöscht. Das lässt sich nicht zurückholen.',
        'Alle löschen', () => { stopAsking(); forget(); done(store.removeAll()); render(true); })]]) : null),
      h('div', { class: 'tr-title' }, h('h1', {}, 'Notizbücher'), h('p', {}, privacy())),
      h('div', { class: 'tr-scroll' },
        books.map((book) => h('div', { class: `tr-card nb-book${book === recent ? ' ui-rim' : ''}` },
          h('button', { type: 'button', class: 'nb-open', onclick: () => go({ name: 'book', id: book.id, tab: 'quellen' }) },
            h('i', { class: `nb-cover ${coverOf(book.id)}`, 'aria-hidden': 'true' }),
            h('span', {}, h('b', {}, book.name), h('small', {}, about(book))),
            icon('right', 20)),
          book === recent && h('div', { class: 'nb-last' }, h('small', {}, 'Zuletzt gefragt'), h('p', {}, book.last),
            action('Weiterfragen', () => go({ name: 'book', id: book.id, tab: 'fragen' }), 'nb-soft')))),
        !books.length && h('div', { class: 'tr-card nb-empty' },
          h('p', {}, 'Leg für ein Thema ein Notizbuch an. Dann gib Texte, Dateien oder Buchfotos dazu, frag deine Quellen und verbinde, was zusammengehört.'))),
      h('div', { class: 'nb-foot' }, h('button', { type: 'button', class: 'tr-primary', onclick: newBook }, icon('plus', 20), 'Neues Notizbuch')),
    ];
  }

  // Said only where it is true.
  function privacy() {
    if (app.online()) return 'Gespeichert nur hier. Fragen und Ausschnitte gehen an dein Online-Modell.';
    const web = app.web();
    return `Deine Quellen bleiben auf dem ${app.bridge.available ? 'Handy' : 'Gerät'}.${web.allowed && web.possible && web.wiki ? ' Findet sie dort nichts, geht die Frage an Wikipedia.' : ''}`;
  }

  const bookMenu = (book) => () => menu(book.name, [
    ['Meine Stellen', () => go({ name: 'marks', book: book.id, from: view })],
    ['Lückentext üben', () => startCloze(book.id)],
    ['Umbenennen', () => nameSheet('Umbenennen', book.name, (name) => {
      const ok = done(store.renameBook(book.id, name));
      render();
      return ok;
    })],
    ['Notizbuch löschen', () => confirmSheet('Notizbuch löschen?', `„${book.name}“ mit allen Quellen, Stellen und Linien wird gelöscht.`, 'Löschen', () => {
      if (running?.book === book.id) stopAsking();
      forget(book.id);
      if (done(store.removeBook(book.id))) go({ name: 'books' });
    })],
  ]);

  // --------------------------------------------------------------- sources

  function drawSources(book) {
    return [
      sky('blue', 300),
      header('', bookMenu(book)),
      h('div', { class: 'tr-title' }, h('h1', {}, book.name),
        h('p', {}, book.sources.length ? 'Angehakte Quellen werden befragt.' : privacy())),
      h('div', { class: 'tr-scroll' },
        book.sources.map((source, i) => h('div', { class: 'tr-card nb-source' },
          h('button', { type: 'button', class: 'nb-open', onclick: () => openSource(book.id, source.id) },
            h('i', { class: 'nb-thumb', 'aria-hidden': 'true' }, icon(ICONS[source.kind], 22)),
            h('span', {}, h('b', {}, badge(i + 1), source.title),
              h('small', {}, `${source.url ? hostOf(source.url) : KINDS[source.kind]}: ${source.text.slice(0, 90)}`))),
          h('button', { type: 'button', class: 'nb-check', role: 'checkbox', 'aria-checked': String(source.on), 'aria-label': `${source.title} befragen`,
            onclick: (event) => {
              // (Only the tick changes: nothing else on the screen moves.)
              const on = event.currentTarget.getAttribute('aria-checked') !== 'true';
              if (done(store.useSource(book.id, source.id, on))) event.currentTarget.setAttribute('aria-checked', String(on));
            } }, h('i', {}, icon('check', 18))))),
        // A new notebook shows the ways to a source at once; a filled one keeps
        // them behind one button, so that its sources have the room.
        !book.sources.length && [h('h4', { class: 'nb-addhead' }, 'Quelle hinzufügen'), ...ways(book.id)]),
      book.sources.length > 0 && h('div', { class: 'nb-foot' },
        h('button', { type: 'button', class: 'tr-primary', 'data-add': 'more', onclick: () => addSheet(book.id) }, icon('plus', 20), 'Quelle hinzufügen')),
    ];
  }

  // The five ways to a new source; `close` shuts the sheet they may stand in.
  function ways(bookId, close = () => {}) {
    const way = (name, cls, glyph, label, run) => h('button', { type: 'button', class: cls, 'data-add': name, onclick: () => { close(); run(); } }, icon(glyph, 22), label);
    return [
      h('div', { class: 'nb-add' },
        way('text', null, 'menu', 'Text', () => textSheet(bookId)),
        app.bridge.available && way('photo', null, 'cam', 'Buchfoto', () => choose(bookId, 'photo')),
        way('file', null, 'file', app.bridge.available ? 'Datei, PDF' : 'Datei', () => choose(bookId, 'file'))),
      way('learn', 'nb-wide', 'cap', 'Aus /Lernen zusammenstellen', () => gather.learnSheet(bookId)),
      app.web().allowed && way('web', 'nb-wide', 'search', `Quellen in Wikipedia suchen und zusammenführen`, () => gather.webSheet(bookId)),
    ].filter(Boolean);
  }

  const addSheet = (bookId) => sheet('Quelle hinzufügen', (body, close) => {
    body.append(...ways(bookId, close));
    body.tabIndex = -1;
    body.autofocus = true;
  });

  // From a question to the sources, with the ways to a new one in sight.
  function toAdd(bookId) {
    go({ name: 'book', id: bookId, tab: 'quellen' });
    if (store.book(bookId).sources.length) addSheet(bookId);
  }

  function textSheet(bookId) {
    sheet('Text als Quelle', (body, close) => {
      const title = h('input', { class: 'tr-field', maxlength: String(MAX.title), 'aria-label': 'Titel', placeholder: 'Titel (darf leer bleiben)', autocomplete: 'off' });
      const text = h('textarea', { class: 'tr-field nb-long', 'aria-label': 'Text', placeholder: 'Text hier einfügen' });
      body.append(h('form', { class: 'nb-form', onsubmit: (event) => {
        event.preventDefault();
        if (done(store.addSource(bookId, { title: title.value, text: text.value }))) { close(); render(); }
      } }, title, text, h('button', { type: 'submit', class: 'tr-primary' }, 'Speichern'), action('Abbrechen', close)));
    }, { keep: true });
  }

  // The phone's chooser: a picture (or the camera) or a file.
  function choose(bookId, kind) {
    const input = h('input', { type: 'file', class: 'tr-file', hidden: true, 'data-pick': kind,
      accept: kind === 'photo' ? 'image/*' : `.txt,.md,.markdown,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document${app.bridge.available ? ',.pdf,application/pdf' : ''}` });
    root.querySelectorAll('input[data-pick]').forEach((old) => old.remove());
    input.addEventListener('change', () => {
      const [file] = input.files;
      input.remove();
      if (file) (kind === 'photo' ? readPhoto : readFile)(bookId, file);
    });
    root.append(input);
    input.click();
  }

  async function readFile(bookId, file) {
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return gather.readPdf(bookId, file);
    try {
      if (file.size > FILE_LIMITS.file) throw new Error('Die Datei ist zu groß (höchstens 15 MB).');
      const doc = await openDocument(file.name, new Uint8Array(await file.arrayBuffer()));
      const lines = doc.paragraphs.map((paragraph) => {
        const line = textOf(paragraph, doc.segments);
        return doc.kind === 'md' ? line.slice(paragraph.lead?.length ?? 0).replace(/\*\*|__|`/g, '') : line;
      });
      const title = file.name.replace(/\.[a-z0-9]+$/i, '');
      if (done(store.addSource(bookId, { title, kind: 'file', text: lines.join('\n') }))) render();
    } catch (error) {
      notice(error.message.replace(/ zum Übersetzen/, '') || 'Diese Datei kann ich nicht öffnen.');
    }
  }

  async function jpegOf(file) {
    if (file.size > 40 * 1024 * 1024) throw new Error('Das Foto ist zu groß.');
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
      throw new Error('Dieses Bild lässt sich nicht öffnen.');
    });
    const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = h('canvas', {});
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  // The phone's own text recognition. German to German: nothing is translated,
  // and the picture is not kept.
  async function readPhoto(bookId, file) {
    reading?.abort();
    const control = new AbortController();
    reading = control;
    const busy = sheet('Buchfoto', (body, close) => {
      body.append(h('p', { class: 'nb-hint', role: 'status' }, 'Lese den Text …'),
        h('p', { class: 'nb-hint' }, 'Das liest Googles Texterkennung auf deinem Handy. Das Foto wird nicht hochgeladen und nicht gespeichert; Google bekommt aber Nutzungsdaten.'),
        action('Abbrechen', close));
    }, { onclose: () => control.abort(), keep: true });
    try {
      const image = await jpegOf(file);
      if (control.signal.aborted) return;
      const answer = await app.bridge.read(image, 'de', 'de', { signal: control.signal });
      if (control.signal.aborted) return;
      const found = tidyText(answer.units.map((unit) => [unit.text, unit.price].filter(Boolean).join(' ')).join('\n'));
      if (!found) throw new Error('Kein Text gefunden. Geh näher heran oder mach mehr Licht.');
      busy.close();
      reviewSheet(bookId, { kind: 'photo', title: `Buchfoto vom ${day(Date.now())}`, text: found });
    } catch (error) {
      if (control.signal.aborted) return;
      busy.close();
      notice(error.message || 'Das hat nicht geklappt.');
    }
  }

  // What the phone recognised is read and corrected before it is kept.
  function reviewSheet(bookId, found) {
    sheet('Text prüfen', (body, close) => {
      const title = h('input', { class: 'tr-field', maxlength: String(MAX.title), 'aria-label': 'Titel', autocomplete: 'off' });
      title.value = found.title.slice(0, MAX.title);
      const text = h('textarea', { class: 'tr-field nb-long', 'aria-label': 'Erkannter Text' });
      text.value = found.text;
      body.append(h('p', { class: 'nb-hint' }, ['Die Erkennung macht Fehler. Lies den Text und verbessere, was nicht stimmt.', found.note].filter(Boolean).join(' ')),
        h('form', { class: 'nb-form', onsubmit: (event) => {
          event.preventDefault();
          if (done(store.addSource(bookId, { title: title.value, kind: found.kind, text: text.value }))) { close(); render(); }
        } }, title, text, h('button', { type: 'submit', class: 'tr-primary' }, 'Speichern'), action('Verwerfen', close)));
      // (Without the keyboard: the text is to be read first.)
      body.tabIndex = -1;
      body.autofocus = true;
    }, { keep: true });
  }

  // -------------------------------------------------------------- questions

  // Each notebook has its chats; the newest one is on screen until another is
  // chosen. A new chat is kept from its first answer on.
  function chatOf(bookId) {
    if (!openChat.has(bookId)) {
      const stored = store.book(bookId)?.chats ?? [];
      openChat.set(bookId, [...stored].sort((a, b) => b.updated - a.updated)[0]?.id ?? newId());
    }
    return openChat.get(bookId);
  }
  function thread(bookId, chatId = chatOf(bookId)) {
    const key = `${bookId}/${chatId}`;
    if (!threads.has(key)) {
      const stored = store.book(bookId)?.chats.find((chat) => chat.id === chatId)?.turns ?? [];
      threads.set(key, stored.map((turn) => ({ ...turn })));
    }
    return threads.get(key);
  }
  // Read again from the store (after something was deleted).
  function forget(bookId = '') {
    for (const key of [...threads.keys()]) if (key.startsWith(bookId)) threads.delete(key);
    if (bookId) openChat.delete(bookId);
    else openChat.clear();
  }

  function showChat(bookId, chatId) {
    stopAsking();
    openChat.set(bookId, chatId);
    drafts.delete(bookId);
    render(true);
    showNewest();
  }

  function chatsSheet(bookId) {
    const chats = [...store.book(bookId).chats].sort((a, b) => b.updated - a.updated);
    sheet('Chats', (body, close) => {
      body.append(action('Neuer Chat', () => { close(); newChat(bookId); }, 'tr-primary'));
      if (chats.length) body.append(h('div', { class: 'tr-card nb-chats' }, chats.map((chat) => h('div', { class: 'nb-chat' },
        h('button', { type: 'button', class: 'nb-open', 'aria-current': String(chat.id === chatOf(bookId)), onclick: () => { close(); showChat(bookId, chat.id); } },
          h('span', {}, h('b', {}, chat.title), h('small', {}, day(chat.updated)))),
        iconButton('trash', `Chat „${chat.title}“ löschen`, () => {
          close();
          confirmSheet('Chat löschen?', `„${chat.title}“ wird gelöscht. Deine Quellen bleiben.`, 'Löschen', () => {
            stopAsking();
            if (done(store.removeChat(bookId, chat.id))) forget(bookId);
            render(true);
          });
        }, 'nb-trash')))));
      body.tabIndex = -1;
      body.autofocus = true;
    });
  }

  function newChat(bookId) {
    if (store.book(bookId).chats.length >= MAX.chats) return notice(`Mehr als ${MAX.chats} Chats gehen nicht. Lösche einen.`);
    showChat(bookId, newId());
    screen.querySelector('.nb-input')?.focus();
  }

  function drawAsk(book) {
    const entries = thread(book.id);
    const input = h('input', { class: 'nb-input', 'aria-label': 'Frage an deine Quellen', placeholder: 'Frag deine Quellen …', maxlength: String(MAX.question), enterkeyhint: 'send', autocomplete: 'off' });
    input.value = drafts.get(book.id) ?? '';
    input.addEventListener('input', () => drafts.set(book.id, input.value));
    const busy = running?.book === book.id;
    const send = h('button', { type: 'submit', class: 'nb-send', 'aria-label': busy ? 'Abbrechen' : 'Fragen' }, icon(busy ? 'stop' : 'send', 20));
    const form = h('form', { class: 'nb-composer', onsubmit: (event) => {
      event.preventDefault();
      if (running?.book === book.id) return stopAsking();
      if (!input.value.trim()) return input.focus();
      input.blur();
      ask(book.id, input.value);
    } }, input, send);
    return [
      sky('blue', 190),
      header(book.name, bookMenu(book), iconButton('bubble', 'Chats', () => chatsSheet(book.id))),
      h('div', { class: 'tr-scroll nb-thread', 'aria-live': 'polite' },
        entries.map((entry) => drawEntry(book, entry)),
        !entries.length && h('div', { class: 'tr-card nb-empty' },
          h('p', {}, book.sources.length
            ? 'Ich zeige dir zuerst die Stelle in deinen Quellen und darunter eine kurze Antwort.'
            : 'Hier ist noch keine Quelle. Gib zuerst eine dazu.'),
          app.online() && h('p', { class: 'nb-hint' }, 'Dein Online-Modell bekommt die Frage und Ausschnitte deiner Quellen.'),
          !book.sources.length && action('Quelle hinzufügen', () => toAdd(book.id), 'nb-soft'))),
      form,
    ];
  }

  // The paragraph the proof stands in, its sentences marked.
  function passageCards(book, refs) {
    const cards = new Map();
    for (const ref of refs) {
      const source = book.sources.find((each) => each.id === ref.source);
      if (!source || !source.text.includes(ref.sentence)) continue;
      // (A kept chat has only the sentence; the piece around it is gone.)
      const near = ref.passage ?? ref.sentence;
      const paragraph = source.text.split('\n').find((line) => line.includes(near)) ?? near;
      const shown = paragraph.length > 1500 ? near : paragraph.trim();
      const key = `${source.id}\n${shown}`;
      if (!cards.has(key)) cards.set(key, { source, shown, marked: [] });
      cards.get(key).marked.push(ref.sentence);
    }
    return [...cards.values()].map(({ source, shown, marked }) => {
      const text = h('p', {});
      let from = 0;
      for (const { at, end } of marked.map((sentence) => ({ at: shown.indexOf(sentence), end: shown.indexOf(sentence) + sentence.length }))
        .filter((each) => each.at >= 0).sort((a, b) => a.at - b.at)) {
        if (at < from) continue;
        text.append(shown.slice(from, at), h('mark', {}, shown.slice(at, end)));
        from = end;
      }
      text.append(shown.slice(from));
      return h('article', { class: 'tr-card nb-passage' },
        h('header', {}, badge(book.sources.indexOf(source) + 1), h('span', {}, source.title),
          action('Ganze Quelle', () => openSource(book.id, source.id, marked[0]), 'nb-link')),
        text, source.url && origin(source));
    });
  }

  // A web page names its address and the day it was read.
  // Under 18 it is text only: links lead out of the app, as in the chat.
  const origin = (source) => {
    const label = `${hostOf(source.url)} · abgerufen am ${day(source.fetched)}${fromWikipedia(source.url) ? ' · CC BY-SA 4.0' : ''}`;
    return app.group() === 'adult' ? action(label, () => app.open(source.url), 'nb-link nb-origin', { title: source.url })
      : h('p', { class: 'nb-hint nb-origin' }, label);
  };

  const said = (...children) => h('div', { class: 'nb-answer' }, orb(), h('div', {}, children));
  const chips = (...children) => h('div', { class: 'nb-chips' }, children);

  function drawEntry(book, entry) {
    const out = h('section', { class: 'nb-entry' }, h('p', { class: 'nb-question' }, entry.q));
    if (entry.help && entry.state !== 'help') out.append(h('div', { class: 'tr-card nb-help' }, h('p', {}, entry.help)));
    if (entry.state === 'help') {
      out.append(h('div', { class: 'tr-card nb-help' }, h('p', {}, entry.help),
        action('Im Chat weiterreden', () => close(), 'nb-soft'),
        action('Trotzdem in den Quellen suchen', () => {
          thread(book.id).splice(thread(book.id).indexOf(entry), 1);
          ask(book.id, entry.q, true);
        }, 'nb-link')));
    } else if (entry.state === 'busy') {
      out.append(said(h('p', { class: 'nb-wait' }, entry.looking ? `Das steht nicht in deinen Quellen. Ich schaue in Wikipedia nach …` : 'Ich suche in deinen Quellen …'),
        chips(action('Abbrechen', stopAsking, 'nb-pill'))));
    } else if (entry.state === 'done') {
      const cards = passageCards(book, entry.refs);
      if (!cards.length) out.append(said(h('p', {}, 'Die Stelle dazu gibt es nicht mehr.')));
      else {
        const numbers = [...new Set(entry.refs.map((ref) => book.sources.findIndex((each) => each.id === ref.source) + 1).filter(Boolean))];
        out.append(...cards, said(h('p', { class: 'nb-say' }, entry.answer || 'Das steht in der Stelle oben.', ' ', numbers.map(badge)),
          entry.answer && h('p', { class: 'nb-hint' }, 'KI-Antwort: Vergleiche sie mit der Stelle.')));
      }
    } else if (entry.state === 'web') {
      out.append(...entry.refs.map((ref, i) => {
        const page = entry.pages?.find((each) => each.url === ref.url);
        const have = book.sources.some((each) => each.url === ref.url);
        return h('div', { class: 'tr-card nb-webref' },
          i === 0 && h('p', { class: 'nb-hint' }, entry.refs.every((each) => fromWikipedia(each.url)) ? 'Nicht in deinen Quellen. Aus Wikipedia (CC BY-SA 4.0):' : 'Nicht in deinen Quellen. Aus dem Web:'),
          h('p', {}, ref.sentence),
          action(hostOf(ref.url), () => app.open(ref.url), 'nb-link', { title: ref.url }),
          page && !have && action('Als Quelle übernehmen', () => {
            if (done(store.addSource(book.id, { title: page.title, kind: 'web', text: page.text, url: page.url, fetched: Date.now() }))) {
              render();
              notice('Als Quelle übernommen.');
            }
          }, 'nb-pill'));
      }), said(h('p', { class: 'nb-say' }, entry.answer || 'Das steht auf der Seite oben.'),
        h('p', { class: 'nb-hint' }, 'KI-Antwort: Vergleiche sie mit der Seite.')));
    } else if (entry.state === 'gone') {
      out.append(said(h('p', {}, 'Die Quelle zu dieser Antwort wurde gelöscht.')));
    } else if (entry.state === 'none') {
      // The model can miss it, so this does not claim that it is not there.
      out.append(said(h('p', { class: 'nb-say' }, 'Ich habe dazu in deinen Quellen nichts gefunden.'),
        entry.problem && h('p', { class: 'nb-hint' }, entry.problem),
        webReady() && !neverSearched(entry.q) && !entry.problem && h('p', { class: 'nb-hint' }, `Bei „${searchLabel}“ geht deine Frage an Wikipedia.`),
        chips(webReady() && !neverSearched(entry.q) && !entry.problem && action(searchLabel, () => lookNow(book.id, chatOf(book.id), entry), 'nb-pill'),
          action('Quelle hinzufügen', () => toAdd(book.id), 'nb-pill'),
          action('Anders fragen', () => {
            drafts.set(book.id, entry.q);
            render();
            screen.querySelector('.nb-input').focus();
          }, 'nb-pill'))));
    } else {
      out.append(said(h('p', {}, entry.state === 'stopped' ? 'Abgebrochen.' : entry.message),
        chips(action('Noch einmal fragen', () => {
          thread(book.id).splice(thread(book.id).indexOf(entry), 1);
          ask(book.id, entry.q, entry.anyway);
        }, 'nb-pill'))));
    }
    return out;
  }

  // The newest question moves to the top of the list, its proof below it.
  function showNewest() {
    const list = screen.querySelector('.nb-thread');
    const newest = list?.querySelector('.nb-entry:last-of-type');
    if (newest) list.scrollTop += newest.getBoundingClientRect().top - list.getBoundingClientRect().top - 8;
  }

  const onAsk = (bookId) => view.name === 'book' && view.id === bookId && view.tab === 'fragen';

  function stopAsking() {
    if (!running) return;
    const { control, entry, book } = running;
    running = null;
    entry.state = 'stopped';
    control.abort();
    if (onAsk(book)) render();
  }

  async function ask(bookId, question, anyway = false) {
    const book = store.book(bookId);
    const q = question.replace(/\s+/g, ' ').trim().slice(0, MAX.question);
    if (!book || !q) return;
    const chatId = chatOf(bookId);
    const list = thread(bookId, chatId);
    const show = () => {
      drafts.delete(bookId);
      if (!onAsk(bookId)) return;
      render();
      showNewest();
    };
    // Someone in danger gets the numbers first, as in the chat; nothing of it
    // is kept. The sources are searched only if they ask for that again.
    if (!anyway && inCrisis(q)) {
      stopAsking();
      list.push({ q, state: 'help', help: helpFor(app.group(), q) });
      return show();
    }
    const used = book.sources.filter((source) => source.on);
    if (!used.length) return notice(book.sources.length ? 'Hake zuerst mindestens eine Quelle an.' : 'Gib zuerst eine Quelle dazu.');
    if (!app.ready()) return notice('Das Modell ist noch nicht bereit. Deine Quellen kannst du schon ansehen.');
    stopAsking();
    // What was said just before: a follow-up is understood from it.
    const before = list.filter((each) => each.state === 'done' || each.state === 'none').slice(-2);
    const entry = { q, state: 'busy', anyway };
    if (anyway && inCrisis(q)) entry.help = helpFor(app.group(), q); // the numbers stay
    list.push(entry);
    list.splice(0, list.length - MAX.turns);
    const control = new AbortController();
    running = { control, entry, book: bookId };
    show();
    if (app.online()) notice('Dein Online-Modell bekommt die Frage und Ausschnitte deiner Quellen.');
    try {
      const { text, refs } = buildPrompt(q, pick(q, used, { before: before.at(-1)?.q }), before);
      let raw = '';
      for await (const piece of app.ask(SYSTEM, text, control.signal)) {
        if (control.signal.aborted) break;
        raw += piece;
        if (raw.length > 1500) { control.abort(); break; } // it has lost its way
      }
      if (running?.control !== control) return;
      const read = readAnswer(raw, refs.length);
      if (!read.found) {
        entry.state = 'none';
        if (!anyway && await fromWeb(entry, q, before.at(-1)?.q, control)) show();
        if (running?.control !== control) return;
      } else {
        entry.state = 'done';
        entry.refs = read.numbers.map((n) => refs[n - 1]);
        entry.answer = quotesAreReal(read.answer, [q, ...used.map((source) => source.text)]) ? read.answer : '';
      }
      // (Nothing of a message that sounded like danger is kept.)
      if (!anyway) {
        const kept = (entry.refs ?? []).map(({ source, url, title, sentence }) => (entry.state === 'web' ? { url, title, sentence } : { source, sentence }));
        const saved = store.saveTurn(bookId, chatId, { ...entry, refs: kept });
        if (!saved.ok) notice(`Die Antwort ist nicht gespeichert. ${saved.error}`);
        else store.asked(bookId, q);
      }
    } catch (error) {
      if (running?.control !== control) return;
      if (error.name === 'AbortError') entry.state = 'stopped';
      else Object.assign(entry, { state: 'error', message: error.message || 'Das hat nicht geklappt.' });
    }
    running = null;
    if (onAsk(bookId)) {
      render();
      showNewest();
    }
  }

  // What the sources do not say is looked up in Wikipedia, for adults.
  // → true if the web had the answer; else the entry stays as not found.
  // What is about the person or their own people waits for their tap.
  const webReady = () => {
    const web = app.web();
    return web.allowed && web.possible && web.wiki;
  };
  const searchLabel = 'In Wikipedia suchen';

  async function fromWeb(entry, q, before, control, asked = false) {
    if (!webReady() || neverSearched(q) || (!asked && keptHere(q))) return false;
    entry.state = 'busy';
    entry.looking = true;
    if (onAsk(running?.book)) render();
    try {
      const results = await app.search(lookupQuery(q, before), control.signal);
      const pages = results.map((result) => proposal(result)).filter(Boolean);
      if (!pages.length) return false;
      const sources = pages.map((page) => ({ id: page.url, title: page.title, kind: 'web', text: page.text, on: true }));
      const { text, refs } = buildPrompt(q, pick(q, sources).map((piece) => ({ ...piece, web: true })));
      let raw = '';
      for await (const piece of app.ask(SYSTEM, text, control.signal)) {
        if (control.signal.aborted) return false;
        raw += piece;
        if (raw.length > 1500) break;
      }
      const read = readAnswer(raw, refs.length);
      if (!read.found) return false;
      entry.state = 'web';
      entry.refs = read.numbers.map((n) => ({ url: refs[n - 1].source, title: refs[n - 1].title, sentence: refs[n - 1].sentence }));
      entry.answer = quotesAreReal(read.answer, [q, ...pages.map((page) => page.text)]) ? read.answer : '';
      entry.pages = pages; // (for taking a page over as a source; not stored)
      return true;
    } catch (error) {
      if (control.signal.aborted) throw error;
      console.error(error);
      entry.problem = error.message;
      return false;
    } finally {
      entry.looking = false;
      if (entry.state === 'busy') entry.state = 'none';
    }
  }

  // "Im Web suchen" under a question that was not looked up on its own.
  async function lookNow(bookId, chatId, entry) {
    if (!app.ready()) return notice('Das Modell ist noch nicht bereit.');
    stopAsking();
    const control = new AbortController();
    running = { control, entry, book: bookId };
    let found = false;
    try {
      found = await fromWeb(entry, entry.q, '', control, true);
    } catch (error) {
      if (running?.control !== control) return undefined;
      entry.state = 'none';
    }
    if (running?.control !== control) return undefined;
    running = null;
    if (found) done(store.saveTurn(bookId, chatId, { ...entry, refs: entry.refs.map(({ url, title, sentence }) => ({ url, title, sentence })) }));
    else entry.problem ??= 'Auch in Wikipedia habe ich nichts Passendes gefunden.';
    if (onAsk(bookId)) {
      render();
      showNewest();
    }
    return undefined;
  }

  // ------------------------------------------------------- one source, marks

  function openSource(bookId, sourceId, sentence) {
    const book = store.book(bookId);
    const source = book?.sources.find((each) => each.id === sourceId);
    if (!source) return notice('Diese Quelle gibt es nicht mehr.');
    const at = typeof sentence === 'number' ? sentences(source.text)[sentence] : sentence;
    closeSheets();
    go({ name: 'source', book: bookId, source: sourceId, at, from: view });
    const lit = screen.querySelector('.nb-s.lit');
    lit?.scrollIntoView({ block: 'center' });
  }

  function drawSource(book) {
    const source = book.sources.find((each) => each.id === view.source);
    if (!source) {
      view = { name: 'book', id: book.id, tab: 'quellen' };
      return drawSources(book);
    }
    const marks = new Map(book.marks.filter((mark) => mark.source === source.id).map((mark) => [mark.sentence, mark]));
    const paragraphs = paragraphsOf(source.text);
    const all = paragraphs.flatMap((each) => each.sentences);
    // (A net may hand over a little more or less than one sentence.)
    const lit = view.at && (all.find((each) => each === view.at) ?? all.find((each) => each.includes(view.at) || view.at.includes(each)));
    // Sentences are numbered through the whole source, wherever they are shown.
    const starts = [];
    paragraphs.reduce((sum, each) => { starts.push(sum); return sum + each.sentences.length; }, 0);
    let bar = null;
    const report = source.kind === 'report';

    // One line of the source: its sentences to tap, and the notes under it.
    function line(at, cls = '') {
      const paragraph = paragraphs[at];
      // A page in the report's list: tapped, it opens in the browser.
      const listed = report && paragraph.text.match(/^\[(\d+)\] (.+) – (https?:\/\/\S+)$/);
      if (listed) {
        const [, number, title, url] = listed;
        return [h('p', {}, action(`[${number}] ${title} · ${hostOf(url)}`, () => app.open(url), 'nb-link nb-listed', { title: url }))];
      }
      const p = h('p', cls ? { class: cls } : {});
      const notes = [];
      let from = 0;
      let index = starts[at];
      for (const sentence of paragraph.sentences) {
        const found = paragraph.text.indexOf(sentence, from);
        p.append(paragraph.text.slice(from, found));
        from = found + sentence.length;
        const i = index++;
        const mark = marks.get(sentence);
        const span = h('span', {
          class: ['nb-s', mark?.kind, mark?.note && 'noted', view.picked === i && 'picked', sentence === lit && 'lit'].filter(Boolean).join(' '),
          role: 'button', tabindex: '0', 'data-i': String(i), 'aria-expanded': String(view.picked === i),
          'aria-description': mark ? MARKS[mark.kind] : null,
        }, report ? footnoted(sentence) : sentence);
        const pickIt = (event) => {
          event.preventDefault();
          const shown = view.picked != null;
          view.picked = view.picked === i && event.type !== 'contextmenu' ? null : i;
          view.marking = false;
          render();
          const chosen = screen.querySelector(`.nb-s[data-i="${i}"]`);
          if (!shown) enter(screen.querySelector('.nb-bar'), { y: 10, time: 200 });
          if (event.type === 'keydown') chosen?.focus();
        };
        span.addEventListener('click', pickIt);
        span.addEventListener('contextmenu', pickIt); // a long press on the phone
        span.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') pickIt(event); });
        p.append(span);
        if (view.picked === i) bar = markBar(book, source, sentence, mark);
        if (mark?.note) {
          notes.push(h('button', { type: 'button', class: 'nb-note', onclick: () => noteSheet(book.id, source.id, sentence, mark.note) },
            h('small', {}, mark.kind === 'unclear' ? 'Unklar' : 'Meine Notiz'), h('span', {}, mark.note)));
        }
      }
      p.append(paragraph.text.slice(from));
      return [p, ...notes];
    }

    // The lines that hold the sentence pointed at or picked.
    const holds = (at) => paragraphs[at].sentences.some((sentence, i) => sentence === lit || view.picked === starts[at] + i);
    const content = report ? reportBody(book, source, paragraphs, line, holds) : h('div', { class: 'tr-card nb-text' }, paragraphs.flatMap((_, at) => line(at)));
    return [
      sky('violet', 190),
      header(report ? 'Recherche' : source.title, () => menu(source.title, [
        ['Umbenennen', () => nameSheet('Umbenennen', source.title, (title) => {
          const ok = done(store.renameSource(book.id, source.id, title));
          render();
          return ok;
        }, 'Speichern', MAX.title)],
        ['Quelle löschen', () => confirmSheet('Quelle löschen?', `„${source.title}“ und ihre Stellen werden gelöscht. Deine Linien im Netz bleiben.`, 'Löschen', () => {
          if (running?.book === book.id) stopAsking();
          if (done(store.removeSource(book.id, source.id))) {
            forget(book.id);
            go(view.from);
          }
        })],
      ])),
      h('div', { class: `tr-scroll${report ? ' rs-report' : ''}` },
        source.url && h('div', { class: 'tr-card nb-address' }, h('p', {}, source.url), origin(source)),
        content,
        h('p', { class: 'tr-note' }, 'Tippe auf einen Satz: markieren, Notiz, Lücke oder ins Netz.')),
      // The bar of a picked sentence takes the foot's place: the text stays put.
      bar ? h('div', { class: 'nb-foot' }, bar) : h('div', { class: 'nb-foot nb-pair' },
        action('Meine Stellen', () => go({ name: 'marks', book: book.id, from: view })),
        action('Lückentext', () => startCloze(book.id, { source: source.id }))),
    ];
  }

  // The numbers of a report's sources stand small above the line.
  const footnoted = (sentence) => sentence.split(/(\[\d+\])/).map((part) => (/^\[\d+\]$/.test(part) ? h('sup', { class: 'rs-ref' }, part) : part));

  // A report: the question large, how much was read, then a card with the short
  // conclusion on top and the sections to open.
  function reportBody(book, source, paragraphs, line, holds) {
    const texts = paragraphs.map((each) => each.text);
    const plan = layout(texts);
    // Which sections stand open; kept while this report is on screen.
    if (!view.open) view.open = new Set(!plan.short.length && !plan.lead.length && plan.sections.length ? [plan.sections[0].head] : []);
    const open = view.open;
    const section = ({ head, lines }) => {
      if (holds(head) || lines.some(holds)) open.add(head);
      const body = h('div', { class: 'rs-body', hidden: !open.has(head) },
        lines.flatMap((at) => line(at, isSub(texts[at]) ? 'nb-h' : /^•/.test(texts[at]) ? 'rs-point' : '')));
      const button = h('button', { type: 'button', class: 'rs-head', 'aria-expanded': String(open.has(head)), onclick: () => {
        const show = body.hidden;
        if (show) open.add(head);
        else open.delete(head);
        body.hidden = !show;
        button.setAttribute('aria-expanded', String(show));
        if (show && !still(root) && body.animate) {
          body.animate([{ translate: '0 -8px', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
        }
      } }, h('span', {}, texts[head].replace(/:$/, '')), icon('right', 18));
      return h('section', { class: 'rs-sec' }, button, body);
    };
    const kept = pocketText(source.title.replace(PREFIX, ''), texts);
    const keepButton = app.keep && action(app.kept(kept) ? 'In der Tasche' : 'Behalten', (event) => {
      const button = event.currentTarget;
      if (app.kept(kept)) return notice('Der Bericht liegt schon in deiner Tasche.');
      app.keep(kept, button);
      if (!app.kept(kept)) return notice('Die Tasche ist voll. Lösche zuerst ein paar Karten.');
      button.textContent = 'In der Tasche';
      return notice('Liegt jetzt in deiner Tasche.');
    }, 'rs-keep');
    return [
      h('h1', { class: 'rs-question' }, source.title.replace(PREFIX, '')),
      plan.read > 0 && h('p', { class: 'rs-count' }, h('b', { class: 'rs-num' }, h('span', {}, String(plan.read))), h('span', { class: 'rs-unit' }, plan.read === 1 ? 'Quelle gelesen' : 'Quellen gelesen')),
      h('div', { class: 'rs-stack' }, h('article', { class: 'rs-card' },
        plan.short.length > 0 && h('div', { class: 'rs-short' }, h('h2', { class: 'ui-grad' }, 'Kurz gesagt'), plan.short.flatMap((at) => line(at))),
        plan.lead.length > 0 && h('div', { class: 'rs-lead' }, plan.lead.flatMap((at) => line(at))),
        plan.sections.map(section),
        plan.articles && section(plan.articles),
        h('div', { class: 'rs-actions' }, keepButton,
          book.sources.some((each) => each.on) && action('Frag dazu …', () => {
            go({ name: 'book', id: book.id, tab: 'fragen' });
            screen.querySelector('.nb-input')?.focus();
          }, 'rs-ask')),
        plan.note >= 0 && h('div', { class: 'rs-note' }, line(plan.note)))),
    ].filter(Boolean);
  }

  const isSub = (text) => text.length <= 80 && !/[.!?:…\]]$/.test(text) && !/^[•\[]/.test(text);

  function markBar(book, source, sentence, mark) {
    const set = (patch) => {
      if (!done(store.mark(book.id, source.id, sentence, patch))) return;
      view.picked = null;
      view.marking = false;
      render();
    };
    const button = (label, run, pressed) => h('button', { type: 'button', onclick: run, 'aria-pressed': pressed === undefined ? null : String(pressed) }, label);
    return h('div', { class: 'nb-bar', role: 'toolbar', 'aria-label': 'Zu diesem Satz' }, view.marking ? [
      button('Merken', () => set({ kind: 'keep' }), mark?.kind === 'keep'),
      button('Unklar', () => set({ kind: 'unclear' }), mark?.kind === 'unclear'),
      mark?.kind ? button('Entfernen', () => set({ kind: '' })) : null,
      button('Zurück', () => { view.marking = false; render(); }),
    ].filter(Boolean) : [
      button('Markieren', () => { view.marking = true; render(); }),
      button('Notiz', () => noteSheet(book.id, source.id, sentence, mark?.note ?? '')),
      button('Lücke', () => startCloze(book.id, { sentence, source: source.id })),
      button('Ins Netz', () => netSheet(book.id, source.id, sentence)),
    ]);
  }

  function noteSheet(bookId, sourceId, sentence, value) {
    sheet('Notiz', (body, close) => {
      const input = h('textarea', { class: 'tr-field', rows: '3', maxlength: String(MAX.note), 'aria-label': 'Deine Notiz', placeholder: 'z. B. Wie bei der Lupe in der Sonne.' });
      input.value = value;
      const save = (note) => {
        if (!done(store.mark(bookId, sourceId, sentence, { note }))) return;
        view.picked = null;
        close();
        render();
        // A note is the person's own words too.
        if (inCrisis(note)) helpSheet(helpFor(app.group(), note));
      };
      body.append(h('q', { class: 'nb-quote' }, sentence),
        h('form', { class: 'nb-form', onsubmit: (event) => { event.preventDefault(); save(input.value); } },
          input, h('button', { type: 'submit', class: 'tr-primary' }, 'Speichern'),
          value ? action('Notiz löschen', () => save('')) : action('Abbrechen', close)));
    }, { keep: true });
  }

  const helpSheet = (text) => sheet('Für dich', (body, close) => {
    body.append(h('p', { class: 'nb-help-text' }, text), action('Schließen', close, 'tr-primary'));
  }, { keep: true });

  // A line the learner draws from a sentence, which is its proof.
  function netSheet(bookId, sourceId, sentence) {
    sheet('Ins Netz', (body, close) => {
      const field = (label, placeholder, max = MAX.term) => h('input', { class: 'tr-field', 'aria-label': label, placeholder, maxlength: String(max), autocomplete: 'off' });
      const a = field('Erster Begriff', 'Erster Begriff');
      const b = field('Zweiter Begriff', 'Zweiter Begriff');
      const label = field('Wie hängen sie zusammen?', 'Wie hängen sie zusammen?', MAX.label);
      const join = h('button', { type: 'submit', class: 'tr-primary', disabled: true }, 'Verbinden');
      const found = terms(sentence).filter((term) => kindOf(term.word) === 'noun').slice(0, 8).sort((x, y) => x.at - y.at);
      const words = [...new Set(found.map((term) => term.word))];
      const offered = words.map((word) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => {
        const taken = [a, b].find((input) => input.value === word);
        if (taken) taken.value = '';
        else (!a.value ? a : b).value = word;
        update();
      } }, word));
      const update = () => {
        for (const button of offered) button.setAttribute('aria-pressed', String([a.value, b.value].includes(button.textContent)));
        join.disabled = !a.value.trim() || !b.value.trim() || !label.value.trim() || a.value.trim() === b.value.trim();
      };
      body.append(h('q', { class: 'nb-quote' }, sentence),
        h('form', { class: 'nb-form', onsubmit: (event) => {
          event.preventDefault();
          if (join.disabled) return;
          const state = store.book(bookId).net;
          const ends = [a.value.trim(), b.value.trim()];
          state.lines.push({ a: ends[0], b: ends[1], label: label.value.trim(), source: sourceId, sentence });
          state.removed = state.removed.filter((term) => !ends.includes(term));
          if (!done(store.setNet(bookId, state))) return;
          view.picked = null;
          close();
          render();
          if (inCrisis(label.value)) helpSheet(helpFor(app.group(), label.value));
          else notice('Ist jetzt im Netz.');
        } },
        words.length > 0 && h('div', { class: 'tr-chips' }, offered),
        a, b, label,
        h('div', { class: 'tr-chips' }, ['ist Teil von', 'führt zu', 'weil'].map((text) => h('button', { type: 'button', onclick: () => { label.value = text; update(); } }, text))),
        join, action('Abbrechen', close)));
      body.addEventListener('input', update);
      body.tabIndex = -1;
      body.autofocus = true;
    }, { keep: true });
  }

  function drawMarks(book) {
    const place = (mark) => {
      const i = book.sources.findIndex((each) => each.id === mark.source);
      return i * 1e6 + book.sources[i].text.indexOf(mark.sentence);
    };
    const marks = [...book.marks].sort((a, b) => place(a) - place(b));
    return [
      sky('violet', 190),
      header('Meine Stellen'),
      h('div', { class: 'tr-scroll' },
        marks.map((mark) => {
          const i = book.sources.findIndex((each) => each.id === mark.source);
          return h('article', { class: 'tr-card nb-passage nb-mine' },
            h('header', {}, badge(i + 1), h('span', {}, book.sources[i].title), h('em', {}, MARKS[mark.kind])),
            h('p', {}, mark.sentence),
            mark.note && h('p', { class: 'nb-mine-note' }, mark.note),
            h('div', { class: 'nb-row' },
              action('Zeigen', () => openSource(book.id, mark.source, mark.sentence), 'nb-link'),
              action('Lücke', () => startCloze(book.id, { sentence: mark.sentence, source: mark.source }), 'nb-link'),
              action('Entfernen', () => { if (done(store.mark(book.id, mark.source, mark.sentence, { kind: '', note: '' }))) render(); }, 'nb-link')));
        }),
        !marks.length && h('div', { class: 'tr-card nb-empty' }, h('p', {}, 'Noch nichts markiert. Öffne eine Quelle und tippe auf einen Satz.'))),
      marks.length > 0 && h('div', { class: 'nb-foot' }, action('Lückentext aus diesen Stellen', () => startCloze(book.id), 'tr-primary')),
    ];
  }

  // --------------------------------------------------------------- gap texts

  const shuffled = (values) => values.map((value) => [Math.random(), value]).sort((a, b) => a[0] - b[0]).map(([, value]) => value);

  // From one sentence, else from the marked ones, else from any of the sources.
  function startCloze(bookId, { sentence, source } = {}) {
    const book = store.book(bookId);
    if (!book) return;
    const chosen = book.sources.filter((each) => (source ? each.id === source : each.on));
    let queue;
    let marked = false;
    if (sentence) {
      queue = [{ sentence, source, marked: book.marks.some((mark) => mark.source === source && mark.sentence === sentence) }];
    } else {
      queue = shuffled(book.marks.filter((mark) => !source || mark.source === source)
        .map((mark) => ({ sentence: mark.sentence, source: mark.source, marked: true }))
        .filter((each) => cloze(each.sentence)));
      marked = queue.length > 0;
      if (!marked) {
        queue = shuffled(chosen.flatMap((each) => sentences(each.text)
          .filter((text) => text.length <= 400 && cloze(text))
          .map((text) => ({ sentence: text, source: each.id, marked: false }))));
      }
    }
    if (!queue.length) return notice('Daraus lässt sich noch keine Lücke machen. Gib eine Quelle mit ganzen Sätzen dazu.');
    closeSheets();
    const words = pool(book.sources.flatMap((each) => sentences(each.text)));
    const from = view.name === 'cloze' ? view.from : view;
    go({ name: 'cloze', book: bookId, queue, at: 0, words, from, ...gapAt(queue, 0, words) });
  }

  function gapAt(queue, at, words) {
    const gap = queue[at] ? cloze(queue[at].sentence) : null;
    return { at, gap, options: gap && choices(gap, words), result: null, writing: false };
  }

  function drawCloze(book) {
    const { queue, at, gap, options, result, words } = view;
    const item = queue[at];
    const source = book.sources.find((each) => each.id === item?.source);
    const move = () => {
      Object.assign(view, gapAt(queue, view.at + 1, words));
      render(true);
    };
    const finish = () => go(view.from);
    const answer = (given) => {
      if (!String(given).trim()) return;
      view.result = { right: check(given, gap.answer) };
      render();
    };
    let inside;
    if (!item) {
      inside = h('div', { class: 'tr-card nb-empty' }, h('p', {}, 'Das waren alle Stellen.'),
        action('Von vorn', () => { Object.assign(view, { queue: shuffled(queue) }, gapAt(queue, 0, words)); render(true); }, 'nb-soft'));
    } else if (!gap || !source) {
      inside = h('div', { class: 'tr-card nb-empty' }, h('p', {}, 'Aus diesem Satz lässt sich keine Lücke machen.'));
    } else {
      const input = h('input', { class: 'tr-field', 'aria-label': 'Fehlendes Wort', placeholder: 'Was fehlt?', autocomplete: 'off', enterkeyhint: 'done' });
      const writing = !options || view.writing;
      inside = h('div', { class: 'tr-card nb-cloze' },
        h('p', { class: 'nb-hint' }, `${item.marked ? 'Aus deiner Stelle in' : 'Aus'} „${source.title}“`),
        h('p', { class: 'nb-gap' }, gap.before,
          result ? h('mark', {}, gap.answer) : h('span', { class: 'nb-blank', role: 'img', 'aria-label': 'Lücke' }),
          gap.after),
        !result && !writing && h('div', { class: 'nb-options' }, options.map((word) => action(word, () => answer(word), 'nb-option'))),
        !result && !writing && action('Lieber selbst schreiben', () => {
          view.writing = true;
          render();
          screen.querySelector('.nb-cloze input').focus();
        }, 'nb-link'),
        !result && writing && h('form', { class: 'nb-form', onsubmit: (event) => { event.preventDefault(); answer(input.value); } },
          input, h('button', { type: 'submit', class: 'tr-quiet nb-soft' }, 'Prüfen')),
        result && h('p', { class: 'nb-result', role: 'status' }, result.right ? 'Genau.' : `Hier steht „${gap.answer}“.`),
        result && action('Im Text zeigen', () => openSource(book.id, item.source, item.sentence), 'nb-link'));
    }
    return [
      sky('violet', 190),
      header('Lückentext'),
      h('div', { class: 'tr-scroll' }, inside),
      h('div', { class: 'nb-foot nb-pair' },
        item ? action(result ? 'Weiter' : 'Überspringen', move) : null,
        action('Fertig', finish)),
    ];
  }

  // ----------------------------------------------------------------- the net

  function dropNet() {
    if (!net) return;
    try { net.handle.destroy(); } catch (error) { console.error(error); }
    net = null;
    netBox.replaceChildren();
  }

  // (No sky: around the net the ground is as dark as the net itself.)
  const drawNetHead = (book) => [header(book.name, bookMenu(book))];

  function showNet(book) {
    const data = { sources: book.sources.map(({ id, title, text }) => ({ id, title, text })), state: book.net };
    try {
      if (net?.book === book.id) return net.handle.update(data);
      dropNet();
      const box = h('div', { class: 'nb-netroot' });
      netBox.append(box); // (on the screen first: it may measure itself)
      net = {
        book: book.id,
        handle: createNet(box, {
          ...data,
          onState: (state) => {
            const before = new Set(store.book(book.id).net.lines.map((each) => each.label));
            const alarm = state.lines.find((each) => !before.has(each.label) && inCrisis(each.label));
            if (alarm) helpSheet(helpFor(app.group(), alarm.label));
            return done(store.setNet(book.id, state));
          },
          openSource: (sourceId, sentence) => openSource(book.id, sourceId, sentence),
        }),
      };
    } catch (error) {
      console.error(error);
      netBox.replaceChildren(h('p', { class: 'nb-hint' }, 'Das Netz lässt sich gerade nicht zeigen.'));
    }
  }

  // --------------------------------------------------------------- open, shut

  function open() {
    const group = app.group();
    if (group !== 'teen' && group !== 'adult') {
      return app.notice(group === 'kid' ? 'Das gibt es ab 13.' : 'Beantworte zuerst die Altersfrage.');
    }
    if (!root) build();
    if (!root.hidden) return;
    app.onOpen?.();
    root.hidden = false;
    document.body.classList.add('nb-shown');
    render(true);
  }

  function close() {
    if (!root || root.hidden) return;
    stopAsking();
    reading?.abort();
    closeSheets();
    dropNet();
    root.hidden = true;
    document.body.classList.remove('nb-shown');
    app.onClose?.();
  }

  /** Android's back button and the arrow: true if something in here went back. */
  function back() {
    if (!root || root.hidden) return false;
    const sheetOpen = root.querySelector('dialog[open]');
    if (sheetOpen) sheetOpen.close();
    else if (view.name === 'source' && view.picked != null) {
      view.picked = null;
      render();
    } else if (view.from) go(view.from);
    else if (view.name === 'book') {
      if (view.tab === 'netz' && net?.handle.back()) return true;
      stopAsking();
      go({ name: 'books' });
    } else close();
    return true;
  }

  // "/deepresearch": the notebooks open with the research on top.
  function research(topic = '') {
    open();
    if (root && !root.hidden) gather.researchSheet(null, topic);
  }

  // Violet where research is: its sheets and its reports.
  function violet() {
    if (!root || root.hidden) return false;
    if (root.querySelector('dialog[open].nb-violet')) return true;
    return view.name === 'source' && store.book(view.book)?.sources.find((each) => each.id === view.source)?.kind === 'report';
  }

  return { open, close, back, research, violet, active: () => Boolean(root) && !root.hidden };
}
