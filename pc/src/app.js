// The window: waits for the program to say there is a new screenshot, reads it
// here in the page (text recognition on this PC) and files it. It also answers
// when the paired phone brings its logbook. Everything taken from a picture, a
// file or the phone is put on the screen as text, never as HTML.

import { GROUPS } from '../../chatbot/logbook/dictionary.js';
import { AI_MARK, commandsOf, dayName, explained } from '../../chatbot/logbook/store.js';
import { importantCommands, sameRoom, writer } from '../../chatbot/logbook/summary.js';
import { prepare } from './prep.js';
import { read, roomKey } from './read.js';
import * as books from './book.js';

const TABS = { days: 'Tage', commands: 'Befehle', knowledge: 'Wissen' };
const SLOW = 90_000; // ms one picture may take

let book = books.emptyBook();
let status = { folders: [], pending: [], auto: true };
let client = 0;
let tab = 'days';
let query = '';
let loaded = false;
let busy = null; // {done, total}
let trouble = ''; // what stands in the way, in words
const open = new Set(); // the folded parts that stay open
const fields = new Map(); // textareas, kept so that typing is never torn apart
let fromPhone = false; // while what the phone changed is drawn, also into the field in use
let answering = 0; // the phone's question being answered
let phoneBox = null; // the open „Handy“ dialog

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(3).filter((child) => child !== null && child !== undefined && child !== false && child !== ''));
  return el;
}
const button = (label, onclick, cls = '', more = {}) => h('button', { type: 'button', class: cls, onclick, ...more }, label);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const clock = (when) => new Date(when).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ the program

async function api(path, body) {
  const response = await fetch(`api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(answer.error || 'Das Programm antwortet nicht.');
  return answer;
}

// One write at a time, and always the newest.
let saving = Promise.resolve();
let dirty = false;
function save() {
  dirty = true;
  saving = saving.then(async () => {
    if (!dirty) return;
    dirty = false;
    books.stamp(book); // when it changed, for the phone
    try {
      const response = await fetch(`api/state?client=${client}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(book) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Speichern ging nicht.');
      if (trouble.startsWith('Nicht gespeichert')) {
        trouble = '';
        drawStatus();
      }
    } catch (error) {
      console.error(error);
      dirty = true;
      trouble = `Nicht gespeichert: ${error.message}`;
      drawStatus();
    }
  });
  return saving;
}

function connect() {
  const events = new EventSource('api/events');
  events.addEventListener('hello', async (event) => {
    client = Number(event.data);
    try {
      if (!loaded) {
        const stored = await (await fetch('api/state')).json();
        book = books.cleanBook(stored);
        books.stamp(book); // what is there now can be noticed as deleted
        loaded = true;
        render();
      } else if (dirty) await save();
      await refresh();
    } catch (error) {
      console.error(error);
      trouble = 'Das Logbuch ließ sich nicht laden. Schließ das Fenster und starte es neu.';
      drawStatus();
    }
  });
  events.addEventListener('news', () => refresh().catch(console.error));
  events.addEventListener('gone', () => {
    events.close();
    client = 0;
    cover('Das Logbuch ist jetzt in einem anderen Fenster offen.', 'Du kannst dieses Fenster schließen.');
  });
  events.onerror = () => {
    if (events.readyState === EventSource.CLOSED) cover('Das Logbuch wurde beendet.', 'Schließ das Fenster und starte Logbuch.exe neu.');
    else {
      trouble = 'Keine Verbindung zum Programm …';
      drawStatus();
    }
  };
  events.onopen = () => {
    if (trouble.startsWith('Keine Verbindung')) {
      trouble = '';
      drawStatus();
    }
  };
}

function cover(title, hint) {
  document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
  document.body.replaceChildren(h('main', { class: 'cover' }, h('h1', {}, title), h('p', {}, hint)));
}

async function refresh() {
  status = await api('status');
  drawStatus();
  drawPhone();
  if (!loaded) return;
  if (status.phone?.ask && status.phone.ask !== answering) answerPhone().catch(console.error);
  if (tab === 'days' && !book.shots.length) render();
  for (const shot of status.pending) {
    if (!queued.has(shot.id)) enqueue({ id: shot.id, name: shot.name, date: shot.mtime, hash: shot.hash });
  }
}

// ------------------------------------------------------------------ the phone

// The program passes on what the paired phone asks; the logbook is here.
async function answerPhone() {
  answering = status.phone.ask;
  const question = await api(`phone/ask?client=${client}`);
  if (!question) return;
  let answer;
  try {
    if (question.body.t === 'sum') answer = { same: question.body.sum === books.sumOf(book) };
    else {
      const result = books.syncWith(book, question.body.records, Date.now(), question.body.want);
      if (result.changed) {
        await save();
        if (dirty) throw new Error('Am PC ging das Speichern nicht.');
        fromPhone = true;
        render();
        fromPhone = false;
      }
      answer = { records: result.records };
    }
  } catch (error) {
    console.error(error);
    answer = { error: error.message };
  }
  await fetch(`api/phone/answer?client=${client}&id=${question.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(answer) });
}

const paired = () => Boolean(status.phone?.paired);
const synced = (when) => (when ? `${dayName(when) === 'Heute' ? '' : `${dayName(when)}, `}${clock(when)} Uhr` : '');

async function tellPhone(what) {
  try {
    status.phone = await api('phone', { do: what });
  } catch (error) {
    notice(error.message);
  }
  drawStatus();
  drawPhone();
}

function phoneParts(phone) {
  const address = phone.addresses?.length > 0 && h('p', { class: 'hint' }, 'Findet das Handy den PC nicht, tippe dort diese Adresse ein: ', phone.addresses.map((each, i) => [i > 0 && ' oder ', h('code', {}, each)]));
  const offline = phone.addresses?.length === 0 && 'Der PC ist gerade in keinem Netzwerk. Verbinde ihn mit deinem WLAN.';
  const trouble = (phone.trouble || offline) && h('p', { class: 'trouble' }, phone.trouble || offline);
  if (phone.code) {
    return [
      h('p', {}, 'Am Handy: Logbuch öffnen → „⋯“ → „Mit dem PC verbinden“ und diesen Code eintippen:'),
      h('p', { class: 'code' }, phone.code.match(/.{4}/g).join('-')),
      h('p', { class: 'hint' }, 'Der Code gilt 10 Minuten. Beide müssen im selben WLAN sein.'),
      status.windows && h('p', { class: 'hint' }, 'Fragt Windows, ob Logbuch ins Netzwerk darf: „Private Netzwerke“ erlauben.'),
      address, trouble,
      h('div', { class: 'row end' }, button('Abbrechen', () => tellPhone('cancel'))),
    ];
  }
  if (phone.paired) {
    return [
      h('p', {}, h('strong', {}, `Verbunden mit ${phone.name}.`)),
      h('p', {}, phone.last ? `Zuletzt abgeglichen: ${synced(phone.last)}` : 'Noch nicht abgeglichen.'),
      h('p', { class: 'hint' }, 'Abgeglichen wird, wenn beide im selben WLAN sind, dieses Fenster offen ist (minimiert reicht) und am Handy die App läuft. Kommt nichts an? Sieh nach, ob die Windows-Firewall Logbuch im privaten Netzwerk erlaubt.'),
      h('p', { class: 'hint' }, SENDS),
      address, trouble,
      h('div', { class: 'row between' },
        button('Trennen', () => confirm('Handy trennen?', 'Beide behalten ihre Einträge. Tippe auch am Handy auf „Trennen“.', 'Trennen', () => tellPhone('forget')), 'link danger'),
        button('Fertig', () => phoneBox?.close(), 'primary')),
    ];
  }
  return [
    h('p', {}, 'Dann haben Handy und PC dasselbe Logbuch: verschlüsselt direkt von Gerät zu Gerät, im selben WLAN, ohne Cloud.'),
    h('p', { class: 'hint' }, SENDS),
    h('p', { class: 'hint' }, 'Deine Screenshots selbst bleiben auf dem PC.'),
    status.windows && h('p', { class: 'hint' }, 'Windows fragt dabei einmal, ob Logbuch ins Netzwerk darf: „Private Netzwerke“ erlauben.'),
    trouble,
    h('div', { class: 'row between' }, button('Fertig', () => phoneBox?.close()), button('Handy verbinden', () => tellPhone('pair'), 'primary', { id: 'pair' })),
  ];
}

// Drawn anew only when something in it changed.
function drawPhone() {
  if (!phoneBox?.isConnected || !status.phone) return;
  const { left, ask, ...shown } = status.phone;
  const key = JSON.stringify(shown);
  if (phoneBox.dataset.shown === key) return;
  phoneBox.dataset.shown = key;
  phoneBox.querySelector('.phone').replaceChildren(...phoneParts(status.phone).flat().filter(Boolean));
}

async function showPhone() {
  status = await api('status').catch(() => status);
  phoneBox = dialog('Handy', () => h('div', { class: 'phone' }));
  drawPhone();
}

// ------------------------------------------------------------------ reading

let engine = null;
async function recognizer() {
  engine ??= window.Tesseract.createWorker('eng', 1, {
    workerPath: new URL('ocr/worker.min.js', location.href).href,
    corePath: new URL('ocr/tesseract-core-simd-lstm.wasm.js', location.href).href,
    langPath: new URL('ocr', location.href).href,
    cacheMethod: 'none',
    workerBlobURL: false,
    errorHandler: (error) => console.error(error),
  }).then(async (worker) => {
    await worker.setParameters({ tessedit_pageseg_mode: '3', preserve_interword_spaces: '1', user_defined_dpi: '192' });
    return worker;
  });
  return engine;
}
function dropEngine() {
  const old = engine;
  engine = null;
  old?.then((worker) => worker.terminate()).catch(() => {});
}

function within(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, fail) => { timer = setTimeout(() => fail(new Error('zu langsam')), ms); })])
    .finally(() => clearTimeout(timer));
}

const queue = [];
const queued = new Set();
let working = false;
let batch = []; // what the running round filed, for "Rückgängig"

function enqueue(job) {
  queued.add(job.id);
  queue.push(job);
  if (busy) busy.total += 1;
  work();
}

async function work() {
  if (working) return;
  working = true;
  busy = { done: 0, total: queue.length };
  batch = [];
  while (queue.length && client) {
    const job = queue.shift();
    drawStatus();
    try {
      await handle(job);
      if (trouble.startsWith('Die Texterkennung')) trouble = '';
    } catch (error) {
      console.error(error);
      dropEngine();
      trouble = 'Die Texterkennung geht gerade nicht. Schließ das Fenster und starte das Logbuch neu.';
      queued.delete(job.id); // it stays waiting in the program
    }
    busy.done += 1;
  }
  working = false;
  busy = null;
  drawStatus();
}

async function handle(job) {
  const done = async () => {
    if (!job.blob) await api('done', { id: job.id });
  };
  if (job.hash && book.shots.some((shot) => shot.hash === job.hash)) {
    if (job.blob) notice('Dieses Bild ist schon im Logbuch.');
    await done();
    return;
  }
  let blob = job.blob;
  if (!blob) {
    const response = await fetch(`api/shot?id=${encodeURIComponent(job.id)}`);
    if (response.status === 404) return; // deleted meanwhile
    if (!response.ok) throw new Error('Bild nicht lesbar');
    blob = await response.blob();
  }
  let picture = null;
  try {
    picture = await prepare(blob);
  } catch (error) {
    console.error(error);
  }
  if (!picture) {
    book.shots.push(books.cleanShot({ hash: job.hash, file: job.name, date: job.date, status: 'unread' }));
  } else {
    const worker = await recognizer();
    const { data } = await within(worker.recognize(picture), SLOW);
    const { shot, moved } = books.file(book, { found: read(data.text), hash: job.hash, name: job.name, date: job.date });
    if (shot.status === 'filed') batch.push({ id: shot.id, moved });
    else if (job.blob) notice('Auf dem Bild habe ich keine Befehle und keine Raumadresse gefunden.');
  }
  await save();
  // Only what is on the disk is ticked off; else the program offers it again.
  if (!dirty) await done();
  render();
  tell();
}

// A word about what was just filed, with the way back.
function tell() {
  const mine = batch.map((each) => book.shots.find((shot) => shot.id === each.id)).filter(Boolean);
  if (!mine.length) return;
  const names = [...new Set(mine.flatMap((shot) => shot.commands.map((command) => command.name)))];
  const where = [...new Set(mine.map((shot) => shot.room))].join(', ');
  const what = `${mine.length > 1 ? `${mine.length} Bilder · ` : ''}${where} · ${names.length ? count(names.length, 'Befehl', 'Befehle') : 'Raum erkannt'}`;
  const taken = batch;
  notice(`Eingetragen: ${what}`, {
    label: 'Rückgängig',
    run: async () => {
      for (const { id, moved } of [...taken].reverse()) {
        books.removeShot(book, id);
        if (moved !== null) book.room = moved;
      }
      batch = [];
      await save();
      render();
      notice('Zurückgenommen.');
    },
  });
}

let noticeTimer = 0;
function notice(message, action) {
  const toast = $('toast');
  if (!toast) return;
  clearTimeout(noticeTimer);
  toast.replaceChildren(h('span', {}, message), ...(action ? [button(action.label, () => { toast.hidden = true; action.run(); })] : []));
  toast.hidden = false;
  noticeTimer = setTimeout(() => { toast.hidden = true; }, action ? 15_000 : 5000);
}

// Pictures dropped on the window or pasted into it.
async function take(files) {
  for (const file of files) {
    if (!/^image\/(png|jpe?g|webp|bmp)$/.test(file.type)) continue;
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    enqueue({ id: `hand-${books.newId()}`, name: file.name || 'Eingefügtes Bild', date: Date.now(), hash, blob: file });
  }
}

// ------------------------------------------------------------------ the views

const words = () => query.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (...parts) => {
  const hay = parts.flat(3).join(' ').toLowerCase();
  return words().every((word) => hay.includes(word));
};

const fold = (key, summary, ...body) => {
  const el = h('details', { class: 'fold', 'data-key': key, open: open.has(key) }, h('summary', {}, summary), h('div', { class: 'fold-body' }, body));
  el.addEventListener('toggle', () => (el.open ? open.add(key) : open.delete(key)));
  return el;
};

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    notice('Kopiert.');
  } catch {
    notice('Kopieren ging nicht. Markiere den Text und drücke Strg+C.');
  }
}

const aiMark = () => h('span', { class: 'ai' }, AI_MARK);
// The entry's cards, with those a model made from the screenshots.
const cardsOf = (entry) => [...entry.concepts, ...(entry.auto?.concepts ?? []).map((each) => ({ ...each, ai: true }))];
// Said wherever the phone's summaries are spoken of.
const SENDS = 'Die Zusammenfassungen schreibt die KI, die am Handy eingestellt ist. Ist das eine Online-KI, geht dafür der gelesene Text deiner Screenshots (nie die Bilder) an diesen Dienst.';
const concept = (each) => h('p', {}, h('strong', {}, `${each.title}: `), each.text, each.ai && aiMark());

function commandRow(key, command, extra = []) {
  return fold(`${key}|${command.name}`,
    [h('code', {}, command.name), h('span', { class: 'what' }, command.what || 'Noch keine Erklärung.', command.byAi && aiMark())],
    command.flags.length > 0 && h('dl', {}, command.flags.map(({ flag, meaning, ai }) => [h('dt', {}, h('code', {}, flag)), h('dd', {}, meaning || 'Noch keine Erklärung.', ai && aiMark())])),
    command.examples.map((example) => h('div', { class: 'example' }, h('code', {}, example), button('Kopieren', () => copy(example), 'link'))),
    extra);
}

function area(key, value, onchange, label, placeholder) {
  let el = fields.get(key);
  if (!el) {
    el = h('textarea', { 'data-key': key, rows: '2', 'aria-label': label, placeholder });
    el.addEventListener('input', () => {
      grow(el);
      el.change(el.value);
    });
    fields.set(key, el);
  }
  el.change = onchange;
  put(el, value);
  return el;
}
// A field in use is left alone, unless the phone changed what is in it.
function put(el, value) {
  if (el.value === value || (document.activeElement === el && !fromPhone)) return;
  const at = el.selectionStart;
  el.value = value;
  if (document.activeElement === el) el.setSelectionRange(at, at);
}
function grow(el) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + 2}px`;
}

function shotRow(shot, buttons) {
  return h('li', {},
    h('div', { class: 'shot' }, h('span', {}, `${clock(shot.date)} · ${shot.file}`, shot.status === 'unread' && ' · nicht lesbar'), ...buttons),
    shot.text && fold(`text|${shot.id}`, 'Gelesener Text', h('pre', {}, shot.text)));
}

async function change(fn) {
  fn();
  await save();
  render();
}

// What the phone's model wrote about the screenshots of one card.
function entrySummary(entry) {
  const points = entry.auto?.points ?? [];
  const due = paired() && entry.of && entry.auto?.of !== entry.of;
  if (!points.length && !due) return false;
  return h('section', { class: 'summary' },
    points.length > 0 && [h('h4', {}, 'Zusammenfassung vom Handy'), h('ul', {}, points.map((each) => h('li', {}, each))), h('p', {}, aiMark(), ` Geschrieben ${writer(entry.auto.by)}.`)],
    due && h('p', { class: 'hint' }, 'Die Zusammenfassung kommt vom Handy, sobald beide sich getroffen haben.'));
}

function roomSummary(name) {
  const { sum } = books.roomState(book, name);
  const due = books.summaryDue(book, name);
  const some = Boolean(sum && (sum.about || sum.learned.length));
  const commands = importantCommands(books.entries(book).filter((each) => sameRoom(each.room, name)));
  const waiting = !paired() ? 'Die Zusammenfassung schreibt die KI am Handy. Verbinde dazu dein Handy.'
    : sum ? 'Es gibt Neues. Dein Handy schreibt sie neu, sobald beide sich getroffen haben.'
      : 'Die Zusammenfassung schreibt dein Handy. Sie kommt, sobald beide sich getroffen haben.';
  return h('section', { class: 'summary room' },
    h('h4', {}, 'Zusammenfassung des Raums'),
    due && h('p', { class: 'hint' }, waiting),
    sum?.about && [h('h5', {}, 'Worum ging es'), h('p', {}, sum.about)],
    sum?.learned.length > 0 && [h('h5', {}, 'Das habe ich gelernt'), h('ul', {}, sum.learned.map((each) => h('li', {}, each)))],
    sum && !some && !due && h('p', { class: 'hint' }, 'Dafür steht noch zu wenig da.'),
    some && h('p', {}, aiMark(), ` Geschrieben ${writer(sum.by)}.`),
    some && sum.left > 0 && h('p', { class: 'hint' }, `Der Raum ist lang: Etwa ${sum.left} % des Textes wurden nicht gelesen.`),
    commands.length > 0 && [h('h5', {}, 'Wichtige Befehle'), h('ul', { class: 'plain' }, commands.map((each) => h('li', {}, h('code', {}, each.name), each.what && ` ${each.what}`)))],
    !due && button('Neu schreiben', () => change(() => books.finishRoom(book, name)), 'link'));
}

// `real`: the card has something in it; `first`: the newest one of its room.
function roomCard(entry, first) {
  const real = entry.room !== books.NO_ROOM && (entry.shots.length > 0 || entry.note.trim() || entry.commands.length > 0 || entry.raw);
  const done = Boolean(books.roomState(book, entry.room)?.done);
  const commands = entry.commands.map(explained);
  const rename = () => ask('Raum umbenennen', entry.room === books.NO_ROOM ? '' : entry.room, (name) => change(() => books.rename(book, entry.day, entry.room, name)));
  const drop = () => confirm('Raum löschen?', `„${entry.room}“ vom ${dayName(entry.date)} wird gelöscht${paired() ? ', beim nächsten Abgleich auch am Handy' : ''}.`, 'Löschen', () => change(() => {
    books.removeEntry(book, entry.day, entry.room);
    if (book.room && roomKey(book.room) === roomKey(entry.room)) book.room = '';
  }));
  const ai = entry.learned.filter((each) => each.ai);
  return h('article', { class: 'card', 'data-room': entry.room },
    h('header', {}, h('h3', {}, entry.room, done && h('span', { class: 'done' }, 'abgeschlossen')), h('div', {},
      first && (real || done) && button(done ? 'Wieder öffnen' : 'Raum abgeschlossen', () => change(() => books.finishRoom(book, entry.room, !done)), 'link'),
      button(entry.room === books.NO_ROOM ? 'Raum benennen' : 'Umbenennen', rename, 'link'),
      button('Löschen', drop, 'link danger', { 'aria-label': `${entry.room} löschen` }))),
    first && done && roomSummary(entry.room),
    // What stands beside the commands on a wide screen.
    h('div', { class: 'mine' },
      h('label', {}, 'Was ich gelernt habe'),
      area(`note|${entry.id}`, entry.note, (value) => {
        books.setNote(book, entry.day, entry.room, value);
        save();
      }, `Was ich gelernt habe: ${entry.room}`, 'Schreib es in deinen Worten auf …'),
      ai.length > 0 && h('p', { class: 'hint' }, aiMark(), ' ', ai.map((each) => `„${each.text}“`).join(' ')),
      entrySummary(entry),
      entry.shots.length > 0 && fold(`shots|${entry.id}`, count(entry.shots.length, 'Bild', 'Bilder'),
        h('ul', {}, [...entry.shots].sort((a, b) => a.date - b.date).map((shot) => shotRow(shot, [
          button('Entfernen', () => change(() => books.removeShot(book, shot.id)), 'link danger'),
        ])))),
      cardsOf(entry).length > 0 && fold(`concepts|${entry.id}`, count(cardsOf(entry).length, 'Wissenskarte', 'Wissenskarten'), cardsOf(entry).map(concept)),
      entry.raw && fold(`raw|${entry.id}`, 'Notizen vom Handy', h('pre', {}, entry.raw))),
    commands.length > 0 && h('div', { class: 'commands' }, commands.map((command) => commandRow(entry.id, command))));
}

function drawDays() {
  const all = books.entries(book);
  const today = books.dayOf(Date.now());
  // The room chosen at the top has its card today, so that one can write at once.
  if (book.room && !all.some((entry) => entry.day === today && roomKey(entry.room) === roomKey(book.room))) {
    all.unshift({ id: `${today}|${roomKey(book.room)}`, day: today, room: book.room, date: Date.now(), note: '', shots: [], commands: [], learned: [], concepts: [], raw: '' });
  }
  const found = all.filter((entry) => matches(entry.room, entry.note, entry.commands.map((command) => [command.name, explained(command).what, command.examples]), entry.shots.map((shot) => shot.text), entry.raw, entry.auto?.points, cardsOf(entry).map((each) => [each.title, each.text])));
  const out = [];
  let day = '';
  for (const entry of found) {
    if (entry.day !== day) {
      day = entry.day;
      out.push(h('h2', {}, dayName(entry.date)));
    }
    out.push(roomCard(entry, found.find((each) => sameRoom(each.room, entry.room)) === entry));
  }
  if (!book.shots.length && !query) {
    out.unshift(h('div', { class: 'card empty' },
      h('p', {}, h('strong', {}, 'So geht’s:'), ' Drück ', h('kbd', {}, 'Windows'), ' + ', h('kbd', {}, 'Druck'), ', während ein Raum oder dein Terminal zu sehen ist. Den Rest macht das Logbuch, solange dieses Fenster offen ist (minimiert reicht).'),
      h('p', { class: 'hint' }, 'Tipp: Mach zuerst ein Bild, auf dem die Adresse des Raums zu sehen ist. Dann weiß das Logbuch, in welchem Raum du bist.')));
  }
  if (query && !found.length) out.push(h('p', { class: 'hint' }, 'Dazu habe ich nichts.'));
  const unused = book.shots.filter((shot) => shot.status !== 'filed').filter((shot) => matches(shot.file, shot.text));
  if (unused.length) {
    out.push(fold('unused', `${count(unused.length, 'Bild', 'Bilder')} ohne Fund`,
      h('p', { class: 'hint' }, 'Darauf standen weder Befehle noch eine Raumadresse.'),
      h('ul', {}, unused.slice().reverse().map((shot) => shotRow(shot, [
        shot.status !== 'unread' && button('Trotzdem eintragen', () => change(() => books.fileAnyway(book, shot.id)), 'link'),
        button('Entfernen', () => change(() => books.removeShot(book, shot.id)), 'link danger'),
      ])))));
  }
  return out;
}

function drawCommands() {
  const all = commandsOf(books.entries(book));
  const found = all.filter((command) => matches(command.name, command.what, command.flags.map((each) => [each.flag, each.meaning]), command.rooms.map((room) => room.room), command.examples));
  if (!all.length) return [h('div', { class: 'card empty' }, h('p', {}, 'Noch keine Befehle. Sie kommen aus deinen Screenshots.'))];
  if (!found.length) return [h('p', { class: 'hint' }, 'Dazu habe ich nichts.')];
  return GROUPS.flatMap(([id, name]) => {
    const group = found.filter((command) => command.group === id);
    return group.length ? [h('h2', {}, name), h('div', { class: 'card commands' }, group.map((command) => commandRow('all', command, [
      h('p', { class: 'hint' }, `Aus: ${command.rooms.map((room) => room.room).join(', ')}`),
      button('Falsch gelesen? Befehl entfernen', () => confirm(`„${command.name}“ entfernen?`, 'Er verschwindet aus allen Räumen.', 'Entfernen', () => change(() => books.removeCommand(book, command.name))), 'link danger'),
    ])))] : [];
  });
}

function drawKnowledge() {
  const cards = book.cards.filter((card) => matches(card.title, card.text));
  const learned = books.entries(book).filter((entry) => entry.note.trim() && matches(entry.room, entry.note));
  const found = books.entries(book).flatMap((entry) => cardsOf(entry).filter((each) => matches(each.title, each.text, entry.room)).map((each) => ({ ...each, room: entry.room })));
  const add = () => {
    const card = { id: books.newId(), title: '', text: '', time: Date.now() };
    query = '';
    $('search').value = '';
    book.cards.unshift(card);
    save();
    render();
    document.querySelector(`[data-key="title|${card.id}"]`)?.focus();
  };
  return [
    h('div', { class: 'row' }, h('h2', {}, 'Wie etwas funktioniert'), button('Neue Karte', add, 'primary', { id: 'new-card' })),
    ...cards.map((card) => {
      let title = fields.get(`title|${card.id}`);
      if (!title) {
        title = h('input', { 'data-key': `title|${card.id}`, class: 'card-title', placeholder: 'Begriff, zum Beispiel: Port', 'aria-label': 'Begriff' });
        title.addEventListener('input', () => {
          title.change(title.value);
        });
        fields.set(`title|${card.id}`, title);
      }
      title.change = (value) => { card.title = value; save(); };
      put(title, card.title);
      return h('article', { class: 'card' }, title,
        area(`card|${card.id}`, card.text, (value) => { card.text = value; save(); }, 'So funktioniert es', 'So funktioniert es …'),
        h('div', { class: 'row end' }, button('Karte löschen', () => confirm('Karte löschen?', card.title || 'Diese Karte', 'Löschen', () => change(() => { book.cards = book.cards.filter((each) => each !== card); })), 'link danger')));
    }),
    !book.cards.length && h('p', { class: 'hint' }, 'Hier schreibst du eigene Karten: was ein Port ist, wie SSH funktioniert …'),
    found.length > 0 && h('h2', {}, 'Aus deinen Einträgen'),
    ...found.map((each) => h('article', { class: 'card' }, concept(each), h('p', { class: 'hint' }, `aus: ${each.room}`))),
    learned.length > 0 && h('h2', {}, 'Gelernt, nach Räumen'),
    ...learned.map((entry) => h('article', { class: 'card' }, h('header', {}, h('h3', {}, entry.room), h('span', { class: 'hint' }, dayName(entry.date))), h('p', { class: 'learned' }, entry.note))),
  ];
}

function render() {
  if (!loaded || !$('content')) return; // (another window has taken over)
  const active = document.activeElement;
  const content = $('content');
  content.replaceChildren(...{ days: drawDays, commands: drawCommands, knowledge: drawKnowledge }[tab]().flat().filter(Boolean));
  content.querySelectorAll('textarea').forEach(grow);
  if (active && active !== document.activeElement && content.contains(active)) active.focus({ preventScroll: true });
  if (document.activeElement !== $('room')) $('room').value = book.room;
  $('rooms').replaceChildren(...books.rooms(book).map((room) => h('option', { value: room })));
  for (const each of document.querySelectorAll('nav button')) each.setAttribute('aria-current', String(each.dataset.tab === tab));
}

function drawStatus() {
  const line = $('status');
  if (!line) return;
  const folders = status.folders.filter((folder) => folder.exists);
  let message;
  if (trouble) message = trouble;
  else if (busy) message = `Lese Bild ${Math.min(busy.done + 1, busy.total)} von ${busy.total} …`;
  else if (folders.length) message = `Wartet auf neue Screenshots (Windows + Druck)`;
  else if (status.folders.length) message = 'Bereit. Der Bildschirmfoto-Ordner entsteht mit deinem ersten Screenshot.';
  else message = 'Starte …';
  const phone = status.phone;
  if (phone?.paired && !trouble) message += phone.last ? ` · Handy abgeglichen ${synced(phone.last)}` : ' · Handy noch nicht abgeglichen';
  line.className = trouble ? 'bad' : busy ? 'busy' : '';
  line.textContent = message;
  const link = $('phone');
  if (link) link.textContent = phone?.paired || phone?.code ? 'Handy' : 'Handy verbinden';
  line.title = status.folders.map((folder) => folder.path).join('\n');
}

// ------------------------------------------------------------------ dialogs

function dialog(title, fill) {
  document.querySelectorAll('dialog').forEach((old) => old.remove());
  const el = h('dialog', { 'aria-label': title }, h('h2', {}, title));
  el.addEventListener('close', () => el.remove());
  el.append(...[fill(() => el.close())].flat(3).filter(Boolean));
  document.body.append(el);
  el.showModal();
  return el;
}

function confirm(title, message, yes, run) {
  dialog(title, (close) => [h('p', {}, message), h('div', { class: 'row end' }, button('Abbrechen', close), button(yes, () => { close(); run(); }, 'primary destroy'))]);
}

function ask(title, value, run) {
  dialog(title, (close) => {
    const input = h('input', { 'aria-label': title, list: 'rooms', maxlength: '60' });
    input.value = value;
    return h('form', { onsubmit: (event) => { event.preventDefault(); close(); run(input.value.trim()); } },
      input, h('div', { class: 'row end' }, button('Abbrechen', close), h('button', { type: 'submit', class: 'primary' }, 'Speichern')));
  });
}

function download(name, content, type) {
  const link = h('a', { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

async function settings() {
  status = await api('status').catch(() => status);
  dialog('Einstellungen', (close) => {
    const folder = async (run) => {
      try {
        status = await run();
        drawStatus();
        settings();
      } catch (error) {
        notice(error.message);
        close();
      }
    };
    const path = h('input', { 'aria-label': 'Pfad des Ordners', placeholder: 'Pfad einfügen, z. B. C:\\Users\\…\\Pictures\\Screenshots' });
    const load = h('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'load' });
    load.addEventListener('change', async () => {
      const [file] = load.files;
      if (!file) return;
      try {
        const added = books.addBackup(book, JSON.parse(await file.text()));
        await save();
        render();
        notice(added ? `Sicherung geladen: ${count(added, 'Teil', 'Teile')} dazugekommen.` : 'Alles aus der Sicherung war schon da.');
      } catch (error) {
        notice(error instanceof SyntaxError ? 'Das ist keine Sicherung vom Logbuch.' : error.message);
      }
      close();
    });
    const auto = h('input', { type: 'checkbox', id: 'autostart' });
    auto.checked = Boolean(status.autostart);
    auto.addEventListener('change', async () => {
      try {
        status = await api('autostart', { on: auto.checked });
      } catch (error) {
        auto.checked = !auto.checked;
        notice(error.message);
        close();
      }
    });
    const today = books.dayOf(Date.now());
    return [
      h('h3', {}, 'Deine Screenshots'),
      h('ul', { class: 'paths' }, status.folders.map((each) => h('li', {}, h('code', {}, each.path), !each.exists && h('span', { class: 'hint' }, ' (noch nicht da)')))),
      h('p', { class: 'hint' }, status.auto ? 'Selbst gefunden.' : 'Von dir ausgewählt.'),
      h('div', { class: 'row' },
        status.windows && button('Anderen Ordner wählen …', () => folder(() => api('choose', {}))),
        !status.auto && button('Wieder selbst suchen', () => folder(() => api('folder', { folder: '' })))),
      fold('path', 'Ordner als Pfad eingeben', h('form', { class: 'row', onsubmit: (event) => { event.preventDefault(); if (path.value.trim()) folder(() => api('folder', { folder: path.value.trim().replace(/^"|"$/g, '') })); } },
        path, h('button', { type: 'submit' }, 'Nehmen'))),
      h('label', { class: 'check' }, auto, ' Mit Windows starten'),
      h('h3', {}, 'Dein Logbuch'),
      h('div', { class: 'row' },
        button('Als Text speichern (Markdown)', () => download(`Logbuch-${today}.md`, books.toMarkdown(book), 'text/markdown'), '', { id: 'export' }),
        button('Sicherung speichern', () => download(`Logbuch-Sicherung-${today}.json`, JSON.stringify(book, null, 1), 'application/json'), '', { id: 'backup' }),
        button('Sicherung laden …', () => load.click()), load),
      h('p', { class: 'hint' }, paired() ? `PC und Handy tauschen die Einträge direkt im WLAN. ${SENDS} ` : 'Alles bleibt auf diesem PC. ', h('a', { href: 'LIZENZEN.txt', target: '_blank' }, 'Lizenzen')),
      h('div', { class: 'row between' },
        button('Alles löschen …', () => confirm('Alles löschen?', `Das ganze Logbuch wird gelöscht${paired() ? ', beim nächsten Abgleich auch am Handy' : ''}. Mach vorher eine Sicherung, wenn du etwas behalten willst.`, 'Alles löschen', () => change(() => { book = { ...books.emptyBook(), sync: book.sync }; })), 'link danger'),
        button('Fertig', close, 'primary')),
    ];
  });
}

// ------------------------------------------------------------------ start

function build() {
  const room = $('room');
  room.addEventListener('change', () => change(() => {
    const name = room.value.trim();
    book.room = name ? books.roomName(book, name) : '';
  }));
  room.addEventListener('keydown', (event) => { if (event.key === 'Enter') room.blur(); });
  $('search').addEventListener('input', (event) => {
    query = event.target.value;
    render();
  });
  for (const each of document.querySelectorAll('nav button')) {
    each.addEventListener('click', () => {
      tab = each.dataset.tab;
      render();
      window.scrollTo(0, 0);
    });
    each.textContent = TABS[each.dataset.tab];
  }
  $('settings').addEventListener('click', () => settings());
  $('phone').addEventListener('click', () => showPhone());
  document.addEventListener('dragover', (event) => event.preventDefault());
  document.addEventListener('drop', (event) => {
    event.preventDefault();
    take(event.dataTransfer?.files ?? []).catch(console.error);
  });
  document.addEventListener('paste', (event) => {
    const files = event.clipboardData?.files ?? [];
    if (!files.length) return;
    event.preventDefault();
    take(files).catch(console.error);
  });
  // Keeps the browser from putting a minimised window to sleep.
  navigator.locks?.request('logbuch-wach', () => new Promise(() => {}));
  drawStatus();
  connect();
}

build();
