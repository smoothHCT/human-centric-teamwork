// The window: the logbook by Path, Module and Room, as on the phone. It waits for the
// program to say there is a new screenshot, reads it here in the page (text
// recognition on this PC) and files it. It also answers
// when the paired phone brings its logbook. Everything taken from a picture, a
// file or the phone is put on the screen as text, never as HTML.

import { GROUPS } from '../../chatbot/logbook/dictionary.js';
import { commandsOf, dayName, explained } from '../../chatbot/logbook/store.js';
import { writer } from '../../chatbot/logbook/summary.js';
import { datesOf, knowledgeOf, roomId, roomsOf } from '../../chatbot/logbook/rooms.js';
import { aiMark, commandFold, guessed, headline, knowledgeParts, morph, roomItem, section, treeParts, wayOf } from '../../chatbot/logbook/view.js';
import { roomRecordKey } from '../../chatbot/logbook/sync.js';
import { sameRoom } from '../../chatbot/logbook/summary.js';
import { enter, icon } from '../../chatbot/translate/ui.js';
import { prepare } from './prep.js';
import { read, roomKey } from './read.js';
import { findHeading, findOverview, isOverview, placeKey, segmentsOf, treeOf } from '../../chatbot/logbook/thm.js';
import * as books from './book.js';

const TABS = { rooms: 'Paths', commands: 'Befehle', knowledge: 'Wissen' };
const SLOW = 90_000; // ms one picture may take

let book = books.emptyBook();
let status = { folders: [], pending: [], auto: true };
let client = 0;
let tab = 'rooms';
let opened = ''; // the room on the screen, by its key
let listTop = 0; // where the list of rooms was left
let query = '';
let loaded = false;
let busy = null; // {done, total}
let trouble = ''; // what stands in the way, in words
const folded = new Map(); // which parts are open: they stay so
const fields = new Map(); // textareas, kept so that typing is never torn apart
const thumbs = new Map(); // small pictures of what just arrived, only while the window is there
let shownOpen = 0; // the open entry on the screen (when it began)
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
// What happens is shown by the light (licht.js); the page works without it.
const shine = (detail) => document.dispatchEvent(new CustomEvent('logbuch:licht', { detail }));
const wide = matchMedia('(min-width: 1180px)');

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
  lapse();
  if (status.phone?.ask && status.phone.ask !== answering) answerPhone().catch(console.error);
  if (tab === 'rooms' && !book.shots.length) render();
  for (const shot of status.pending) {
    if (!queued.has(shot.id)) enqueue({ id: shot.id, name: shot.name, date: shot.mtime, hash: shot.hash });
  }
}

// ------------------------------------------------------------------ the phone

// Which summaries there are, to notice a new one.
const summaries = () => Object.values(book.rooms).map((room) => room.sum?.time ?? '').sort().join();

// The program passes on what the paired phone asks; the logbook is here.
async function answerPhone() {
  answering = status.phone.ask;
  const question = await api(`phone/ask?client=${client}`);
  if (!question) return;
  let answer;
  try {
    if (question.body.t === 'sum') answer = { same: books.sameAs(book, question.body.sum) };
    else {
      const before = summaries();
      const result = books.syncWith(book, question.body.records, Date.now(), question.body.want);
      if (result.changed) {
        await save();
        if (dirty) throw new Error('Am PC ging das Speichern nicht.');
        fromPhone = true;
        render();
        fromPhone = false;
        if (summaries() !== before) shine({ kind: 'done' });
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
let learned = null; // the path overview just read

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
  drawStatus();
  shine({ kind: 'read', on: true });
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
  shine({ kind: 'read', on: false });
  lapse();
}

// The recognition's lines, with their places on the picture.
const linesOf = (data) => (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((part) => part.lines))
  .map((each) => ({ text: each.text, ...each.bbox, words: each.words.map((word) => ({ text: word.text, confidence: word.confidence, x0: word.bbox.x0, x1: word.bbox.x1 })) }));
// (Handed over as a data URL, made at once: handing over the canvas would wait
// for a moment of idle, which a minimised window may not get.)
const recognize = async (worker, picture) => (await within(worker.recognize(picture.toDataURL('image/png'), {}, { text: true, blocks: true }), SLOW)).data;

// The small labels on a path's map are found when single words are looked for.
async function readOverview(worker, picture) {
  await worker.setParameters({ tessedit_pageseg_mode: '11' });
  try {
    const data = await recognize(worker, picture);
    return findOverview(data.text, segmentsOf(data.text, linesOf(data)), true);
  } finally {
    await worker.setParameters({ tessedit_pageseg_mode: '3' });
  }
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
    const data = await recognize(worker, picture);
    const lines = linesOf(data);
    const found = read(data.text, lines);
    if (isOverview(data.text)) found.thm.overview = (await readOverview(worker, picture)) ?? found.thm.overview;
    const { shot, moved, entry, map } = books.file(book, { found, heading: findHeading(data.text, segmentsOf(data.text, lines)), hash: job.hash, name: job.name, date: job.date });
    if (entry && !map) thumbs.set(shot.id, await thumbnail(blob).catch(() => ''));
    if (shot.status === 'filed') batch.push({ id: shot.id, moved, entry: Boolean(entry) });
    else if (map) learned = map;
    else if (job.blob) notice('Auf dem Bild habe ich keine Befehle und keinen Room gefunden.');
  }
  await save();
  // Only what is on the disk is ticked off; else the program offers it again.
  if (!dirty) await done();
  render();
  tell();
  if (learned) {
    notice(`Path gelernt: ${learned.path || 'Module'} · ${count(learned.modules.length, 'Module', 'Modules')}`);
    learned = null;
  }
}

async function thumbnail(blob) {
  const bitmap = await createImageBitmap(blob, { resizeWidth: 192, resizeQuality: 'medium' });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.7);
}

// A word about what was just filed, with the way back.
function tell() {
  const mine = batch.map((each) => book.shots.find((shot) => shot.id === each.id)).filter(Boolean);
  if (!mine.length) return;
  const names = [...new Set(mine.flatMap((shot) => shot.commands.map((command) => command.name)))];
  const name = shownNames();
  const where = [...new Set(mine.map((shot) => name(shot.room)))].join(', ');
  const found = names.length ? count(names.length, 'Befehl', 'Befehle') : '';
  const many = mine.length > 1 ? `${mine.length} Bilder · ` : '';
  const taken = batch;
  shine({ kind: 'filed' });
  notice(taken.every((each) => each.entry) ? `Eingetragen in „${where}“: ${many}${found || 'Bild mit Text'}` : `Eingetragen: ${many}${where} · ${found || 'Room erkannt'}`, {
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

const fold = (key, label, ...body) => {
  const summary = h('summary', {}, label);
  const el = h('details', { class: 'fold', 'data-key': key, open: folded.get(key) ?? false }, summary, h('div', { class: 'fold-body' }, body));
  summary.addEventListener('click', () => folded.set(key, !el.open));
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

// Said wherever the phone's summaries are spoken of.
const SENDS = 'Die Zusammenfassungen schreibt die KI, die am Handy eingestellt ist. Ist das eine Online-KI, geht dafür der gelesene Text deiner Screenshots (nie die Bilder) an diesen Dienst.';

// An entry for a day there is nothing on yet.
const blank = (room) => ({ id: `${books.dayOf(Date.now())}|${roomKey(room)}`, day: books.dayOf(Date.now()), room, date: Date.now(), note: '', ai: [], shots: [], commands: [], learned: [], concepts: [], raw: '' });
const current = (room) => Boolean(book.room) && roomKey(book.room) === roomKey(room);

// All rooms; the one chosen at the top is there even with nothing in it.
function roomList() {
  const all = books.entries(book);
  if (book.room && !all.some((entry) => roomKey(entry.room) === roomKey(book.room))) all.unshift(blank(book.room));
  return roomsOf(all, { finished: Object.values(book.rooms), places: book.places });
}
function shownNames() {
  const names = new Map(roomList().map((room) => [room.key, room.name]));
  return (name) => names.get(roomId(name)) ?? name;
}
const sizeOf = (know) => know.own.length + know.ai.length + know.concepts.length + know.aiConcepts.length;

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
    h('div', { class: 'shot' }, h('span', {}, `${dayName(shot.date) === 'Heute' ? '' : `${dayName(shot.date)}, `}${clock(shot.date)} · ${shot.file}`, shot.status === 'unread' && ' · nicht lesbar'), ...buttons),
    shot.text && fold(`text|${shot.id}`, 'Gelesener Text', h('pre', {}, shot.text)));
}

async function change(fn) {
  fn();
  await save();
  render();
}

const heading = (name, about) => h('div', { class: 'head' }, headline(name), about && h('p', {}, about));

function openRoom(key, tapped) {
  const box = tapped?.getBoundingClientRect();
  if (tab === 'rooms' && !opened) listTop = window.scrollY;
  tab = 'rooms';
  opened = key;
  query = '';
  $('search').value = '';
  render(true);
  morph(box, $('content').querySelector('.lb-sec'), document.body);
}

function closeRoom() {
  opened = '';
  render(true);
  window.scrollTo(0, listTop);
}

// „Room abgeschlossen“, with a little light where it was pressed.
function finish(room, over, event) {
  change(() => {
    books.finishRoom(book, room, over);
    const open = books.openEntry(book);
    if (over && open && sameRoom(roomOf(open), room)) books.endEntry(book);
  });
  if (over) shine({ kind: 'done', x: event?.clientX || undefined, y: event?.clientY || undefined });
}

// ------------------------------------------------------------ „Neuer Eintrag“

const roomOf = (entry) => entry.room || books.NO_ROOM;

// One click, and every screenshot from now on goes into it.
function begin(room = '', typed = false) {
  books.startEntry(book, room, Date.now(), typed);
  tab = 'rooms';
  opened = '';
  query = '';
  $('search').value = '';
  render(true);
  drawStatus();
  save();
}

// The entry is over; what is in it is shown.
function showRoom(name) {
  drawStatus();
  if (roomList().some((room) => room.key === roomId(name))) openRoom(roomId(name));
  else render(true);
}

function endOpen(entry) {
  const name = roomOf(entry);
  const some = books.shotsIn(book, entry).length;
  books.endEntry(book);
  save();
  showRoom(name);
  notice(some ? `Gespeichert in „${shownNames()(name)}“.` : 'Eintrag ohne Bild beendet.');
}

function finishOpen(entry, event) {
  const close = () => {
    books.endEntry(book);
    finish(roomOf(entry), true, event);
    showRoom(roomOf(entry));
  };
  if (entry.room) close();
  else if (!books.shotsIn(book, entry).length) endOpen(entry);
  // (A summary needs a room to belong to.)
  else ask('Wie heißt der Room?', '', (value) => {
    if (!value) return;
    books.nameEntry(book, entry, value);
    close();
  });
}

const renameOpen = (entry) => ask(entry.room ? 'Room umbenennen' : 'Room benennen', entry.room ? shownNames()(entry.room) : '', (value) => {
  if (!value || (entry.room && value === shownNames()(entry.room))) return;
  change(() => {
    books.nameEntry(book, entry, value);
    entry.typed = true;
  });
});

function arrived(shot) {
  const names = shot.commands.map((command) => command.name);
  // The first line that reads like a sentence: the browser's bars say nothing.
  const lines = shot.text.split('\n').map((each) => each.trim());
  const first = lines.find((each) => /^\p{Lu}[\p{L}\p{N}'’(),.:?!„“ -]+$/u.test(each) && each.split(' ').length >= 4 && !/^Dashboard/.test(each))
    ?? (shot.text ? 'Text gelesen' : 'Kein Text auf dem Bild');
  return h('li', {},
    thumbs.get(shot.id) ? h('img', { src: thumbs.get(shot.id), alt: '' }) : h('i', { 'aria-hidden': 'true' }),
    h('span', {}, h('b', {}, `${clock(shot.date)} Uhr${names.length ? ` · ${names.slice(0, 5).join(', ')}` : ''}`), h('small', {}, first)),
    button('Herausnehmen', () => change(() => {
      books.removeShot(book, shot.id);
      drawStatus();
    }), 'link danger', { 'aria-label': `Bild von ${clock(shot.date)} Uhr herausnehmen` }));
}

const counted = (entry) => {
  const n = books.shotsIn(book, entry).length;
  return `${n ? count(n, 'Bild', 'Bilder') : 'Noch kein Bild'}${busy ? ' · eines wird gelesen …' : ''}`;
};

// What says, on every view, that an entry is open.
function openPanel(entry) {
  const shots = books.shotsIn(book, entry).reverse();
  const name = entry.room ? shownNames()(entry.room) : 'Ohne Room';
  return h('section', { class: 'card offen', 'aria-label': 'Offener Eintrag' },
    h('h2', {}, h('i', { 'aria-hidden': 'true' }), h('span', {}, 'Eintrag offen: ', h('em', {}, name))),
    h('p', { class: 'press' }, 'Drück ', h('kbd', {}, 'Windows'), ' + ', h('kbd', {}, 'Druck'), '. Jedes Bild kommt hier hinein.'),
    !entry.typed && h('p', { class: 'hint' }, entry.room ? 'Gehst du in einen anderen Room, merkt das Logbuch es selbst.' : 'Den Room erkennt das Logbuch selbst, sobald er auf einem Bild zu sehen ist.'),
    h('p', { id: 'offen-count', role: 'status' }, counted(entry)),
    shots.length > 0 && h('ul', { class: 'arrived' }, shots.slice(0, 3).map(arrived)),
    shots.length > 3 && fold('offen-more', `${shots.length - 3} ältere`, h('ul', { class: 'arrived' }, shots.slice(3).map(arrived))),
    h('div', { class: 'row between' },
      button(entry.room ? 'Umbenennen' : 'Room benennen', () => renameOpen(entry), 'link', { 'data-do': 'name' }),
      h('div', { class: 'row' },
        button('Fertig', () => endOpen(entry), '', { 'data-do': 'end' }),
        button('Room abgeschlossen', (event) => finishOpen(entry, event), 'primary', { 'data-do': 'finish-entry' }))),
    h('p', { class: 'hint' }, 'Endet von selbst nach 3 Stunden ohne neues Bild, spätestens um Mitternacht.'));
}

// The button, and a name for the room if one likes.
function startRow() {
  let input = fields.get('start');
  if (!input) {
    input = h('input', { 'data-key': 'start', 'aria-label': 'Room, kann leer bleiben', placeholder: 'Room (kann leer bleiben)', list: 'rooms', maxlength: '60', autocomplete: 'off' });
    fields.set('start', input);
  }
  return h('form', { class: 'row start', onsubmit: (event) => {
    event.preventDefault();
    const name = input.value.trim();
    input.value = '';
    begin(name, true);
  } }, h('button', { type: 'submit', class: 'primary', 'data-do': 'new' }, 'Neuer Eintrag'), input);
}

// The entry ends by itself; the screen follows, whenever that is noticed.
function lapse() {
  if (shownOpen && (books.openEntry(book)?.since ?? 0) !== shownOpen && !working) {
    render();
    drawStatus();
  }
}

// „Inhalt“: what the room was about, and the pictures it comes from.
function contentPart(room, part) {
  const name = room.stored;
  const record = books.roomState(book, name);
  const sum = record?.sum;
  const done = Boolean(record?.done);
  const due = books.summaryDue(book, name);
  const some = Boolean(sum && (sum.about || sum.learned.length));
  const shots = room.entries.flatMap((entry) => entry.shots).sort((a, b) => a.date - b.date);
  // (Nothing to finish while nothing is in it.)
  const real = name !== books.NO_ROOM && room.entries.some((entry) => entry.shots.length > 0 || entry.note.trim() || entry.commands.length > 0 || entry.raw);
  const waiting = !paired() ? 'Die Zusammenfassung schreibt die KI am Handy. Verbinde dazu dein Handy.'
    : sum ? 'Es gibt Neues. Dein Handy schreibt sie neu, sobald beide sich getroffen haben.'
      : 'Die Zusammenfassung schreibt dein Handy. Sie kommt, sobald beide sich getroffen haben.';
  return part('content', 'Inhalt', { cls: `lb-sum${due && paired() ? ' lb-working' : ''}` },
    due && h('p', { class: 'hint', role: 'status' }, waiting),
    sum?.about && h('p', { class: 'lb-about' }, sum.about),
    some && !sum.about && h('p', { class: 'hint' }, 'Das Gelernte steht unter „Wissen“.'),
    sum && !some && !due && h('p', { class: 'hint' }, 'Dafür steht noch zu wenig da.'),
    !sum && !done && h('p', { class: 'hint' }, name === books.NO_ROOM ? 'Gib dem Room oben rechts unter „⋯“ einen Namen.'
      : real ? 'Noch keine Zusammenfassung. Sie entsteht, wenn du den Room abschließt.'
        : 'Noch nichts festgehalten. Klick oben auf „Weiter aufnehmen“ und mach einen Screenshot, oder schreib unter „Wissen“.'),
    some && aiMark(`Geschrieben ${writer(sum.by)}.`),
    some && sum.left > 0 && h('p', { class: 'hint' }, `Der Room ist lang: Etwa ${sum.left} % des Textes wurden nicht gelesen.`),
    real && !done && button('Room abgeschlossen', (event) => finish(name, true, event), 'primary', { 'data-do': 'finish' }),
    done && !due && button('Neu schreiben', (event) => finish(name, true, event), 'link', { 'data-do': 'rewrite' }),
    shots.length > 0 && fold(`shots|${room.key}`, count(shots.length, 'Bild', 'Bilder'),
      h('ul', {}, shots.map((shot) => shotRow(shot, [
        button('Entfernen', () => change(() => books.removeShot(book, shot.id)), 'link danger'),
      ])))));
}

// „Wissen“: one's own words first, to write in, then the cards and the rest.
function knowledgePart(room, part) {
  const sum = books.roomState(book, room.stored)?.sum;
  const days = [...room.entries];
  // (The room worked on can be written into today.)
  if (current(room.stored) && !days.some((entry) => entry.day === books.dayOf(Date.now()))) days.unshift(blank(book.room));
  const written = days.filter((entry, i) => i === 0 || entry.note.trim());
  const know = knowledgeOf(room.entries, sum);
  const mine = new Set(written.flatMap((entry) => entry.learned.map((each) => each.text)));
  const ai = know.ai.filter((text) => !mine.has(text));
  const rest = { own: [], ai, concepts: know.concepts, aiConcepts: know.aiConcepts };
  const waiting = paired() && !sum?.learned.length && room.entries.some((entry) => entry.of && entry.auto?.of !== entry.of);
  const raws = days.filter((entry) => entry.raw).map((entry) => fold(`raw|${entry.id}`, days.length > 1 ? `Notizen vom Handy · ${dayName(entry.date)}` : 'Notizen vom Handy', h('pre', {}, entry.raw)));
  return part('know', 'Wissen', { count: mine.size + sizeOf(rest) },
    written.map((entry, i) => h('div', { class: 'mine' },
      h('label', {}, written.length > 1 || entry.day !== books.dayOf(Date.now()) ? `Was ich gelernt habe · ${dayName(entry.date)}` : 'Was ich gelernt habe'),
      area(`note|${entry.id}`, entry.note, (value) => {
        books.setNote(book, entry.day, entry.room, value);
        save();
      }, i === 0 ? `Was ich gelernt habe: ${room.name}` : `Was ich gelernt habe: ${room.name}, ${dayName(entry.date)}`, 'Schreib es in deinen Worten auf …'))),
    knowledgeParts(rest, raws),
    // (A line the phone's model wrote may stand in the note itself.)
    !ai.length && !know.aiConcepts.length && written.some((entry) => entry.learned.some((each) => each.ai)) && aiMark('Zeilen in deiner Notiz'),
    waiting && h('p', { class: 'hint' }, 'Die Zusammenfassung kommt vom Handy, sobald beide sich getroffen haben.'));
}

// Renaming and deleting, quietly behind „⋯“; a day of its own where there are several.
function roomMenu(room) {
  const name = room.stored;
  const done = Boolean(books.roomState(book, name)?.done);
  const rename = (entries, shown) => ask(name === books.NO_ROOM ? 'Room benennen' : 'Room umbenennen', name === books.NO_ROOM ? '' : shown, (value) => {
    if (!value || value === shown) return;
    // (All days of a room: it stays on the screen under its new name.)
    if (entries.length === room.entries.length) opened = roomId(value);
    change(() => {
      for (const entry of entries) books.rename(book, entry.day, entry.room, value);
      if (!books.entries(book).length && current(name)) book.room = value;
    });
  });
  const drop = (entry) => confirm('Room löschen?', `„${room.name}“ vom ${dayName(entry.date)} wird gelöscht${paired() ? ', beim nächsten Abgleich auch am Handy' : ''}.`, 'Löschen', () => change(() => {
    const open = books.openEntry(book);
    if (open && sameRoom(roomOf(open), entry.room) && books.dayOf(open.since) === entry.day) books.endEntry(book);
    books.removeEntry(book, entry.day, entry.room);
    if (current(entry.room)) book.room = '';
  }));
  const real = name !== books.NO_ROOM;
  const only = room.entries.length === 1 && room.entries[0];
  dialog(room.name, (close) => {
    const act = (label, run, cls = '', more = {}) => button(label, (event) => { close(); run(event); }, cls, more);
    return h('div', { class: 'menu' },
      real && act(done ? 'Wieder öffnen' : 'Room abgeschlossen', (event) => finish(name, !done, event)),
      act(real ? 'Umbenennen' : 'Room benennen', () => rename(room.entries, room.name)),
      only && act('Löschen', () => drop(only), 'danger', { 'aria-label': `${room.name} löschen` }),
      !only && [h('h3', {}, 'Einzelne Tage'), room.entries.map((entry) => h('div', { class: 'day' },
        h('span', {}, dayName(entry.date)),
        act('Umbenennen', () => rename([entry], room.name), 'link', { 'aria-label': `${room.name} vom ${dayName(entry.date)} umbenennen` }),
        act('Löschen', () => drop(entry), 'link danger', { 'aria-label': `${room.name} vom ${dayName(entry.date)} löschen` })))],
      h('div', { class: 'row end' }, button('Fertig', close, 'primary')));
  });
}

function drawRoom(room) {
  const record = books.roomState(book, room.stored);
  const commands = commandsOf(room.entries);
  const part = (id, name, more, ...body) => section({ state: folded, key: `${room.key}|${id}`, id, title: name, open: wide.matches || id === 'content', ...more }, ...body);
  const back = button('Paths', closeRoom, 'back');
  back.prepend(icon('back', 18));
  const more = button('', () => roomMenu(room), 'more', { 'aria-label': 'Mehr', title: 'Mehr' });
  more.append(icon('dots', 20));
  const open = books.openEntry(book);
  const going = room.stored !== books.NO_ROOM && !(open && sameRoom(roomOf(open), room.stored));
  return [h('article', { class: 'lb-view', 'data-room': room.stored },
    h('header', {},
      h('div', { class: 'row between' }, back, more),
      h('div', { class: 'head' }, wayOf(book.places[placeKey(room.stored)], book.places), headline(room.name),
        h('p', {}, h('span', {}, datesOf(room)), record?.done && h('span', { class: 'lb-done' }, 'Abgeschlossen'))),
      going && button('Weiter aufnehmen', () => begin(room.stored), 'primary', { 'data-do': 'continue' })),
    h('div', { class: 'col' }, contentPart(room, part), knowledgePart(room, part)),
    commands.length > 0 && h('div', { class: 'col' }, part('commands', 'Befehle', { count: commands.length },
      h('div', { class: 'lb-cmds' }, commands.map((command) => commandFold({ state: folded, key: `${room.key}|${command.name}`, command, copy }))),
      guessed(commands))))];
}

function drawRooms() {
  const all = roomList();
  const room = opened && all.find((each) => each.key === opened);
  if (room) return drawRoom(room);
  opened = '';
  const found = all.filter((each) => matches(each.name, each.stored, book.places[placeKey(each.stored)]?.path, book.places[placeKey(each.stored)]?.module, books.roomState(book, each.stored)?.sum?.about, books.roomState(book, each.stored)?.sum?.learned,
    each.entries.map((entry) => [entry.note, entry.commands.map((command) => [command.name, explained(command).what, command.examples]), entry.shots.map((shot) => shot.text), entry.raw, entry.auto?.points, entry.concepts.map((card) => [card.title, card.text]), entry.auto?.concepts.map((card) => [card.title, card.text])])));
  const commands = commandsOf(books.entries(book)).length;
  const out = [heading('Deine Paths', all.length ? `${count(all.length, 'Room', 'Rooms')}, ${count(commands, 'Befehl', 'Befehle')}` : 'Was du in welchem Room gelernt hast.')];
  if (!books.openEntry(book) && !query) {
    if (all.length) out.push(startRow());
    else {
      out.push(h('div', { class: 'card empty' },
        h('p', {}, 'Klick auf „Neuer Eintrag“, geh auf TryHackMe und drück ', h('kbd', {}, 'Windows'), ' + ', h('kbd', {}, 'Druck'), '.'),
        h('p', { class: 'hint' }, 'Jedes Bild landet im Eintrag, auch wenn dieses Fenster minimiert ist. Tippen musst du nichts.'),
        button('Neuer Eintrag', () => begin(), 'primary', { 'data-do': 'new' })));
    }
  }
  if (found.length) {
    // Path, under it its modules, under each the rooms.
    out.push(...treeParts(treeOf(found, book.places), {
      state: folded,
      searching: Boolean(query),
      rooms: (list, flat) => h('div', { class: 'rooms' }, list.map((each, i) => roomItem(each, {
        done: Boolean(books.roomState(book, each.stored)?.done),
        hero: flat && i === 0 && !query,
        onclick: (event) => openRoom(each.key, event.currentTarget),
      }))),
    }));
  }
  if (query && !found.length) out.push(h('p', { class: 'hint' }, 'Dazu habe ich nichts.'));
  const unused = book.shots.filter((shot) => shot.status !== 'filed' && shot.status !== 'map').filter((shot) => matches(shot.file, shot.text));
  if (unused.length) {
    out.push(fold('unused', `${count(unused.length, 'Bild', 'Bilder')} ohne Fund`,
      h('p', { class: 'hint' }, 'Darauf standen weder Befehle noch ein Room.'),
      h('ul', {}, unused.slice().reverse().map((shot) => shotRow(shot, [
        shot.status !== 'unread' && button('Trotzdem eintragen', () => change(() => books.fileAnyway(book, shot.id)), 'link'),
        button('Entfernen', () => change(() => books.removeShot(book, shot.id)), 'link danger'),
      ])))));
  }
  return out;
}

function drawCommands() {
  const all = commandsOf(books.entries(book));
  const name = shownNames();
  const found = all.filter((command) => matches(command.name, command.what, command.flags.map((each) => [each.flag, each.meaning]), command.rooms.map((room) => name(room.room)), command.examples));
  const top = heading('Befehle', all.length ? `${all.length} verschiedene, aus allen Rooms.` : '');
  if (!all.length) return [top, h('div', { class: 'card empty' }, h('p', {}, 'Noch keine Befehle. Sie kommen aus deinen Screenshots.'))];
  if (!found.length) return [top, h('p', { class: 'hint' }, 'Dazu habe ich nichts.')];
  return [top, ...GROUPS.flatMap(([id, title]) => {
    const group = found.filter((command) => command.group === id);
    return group.length ? [h('h2', {}, title), h('div', { class: 'card commands' }, group.map((command) => commandFold({ state: folded, key: `all|${command.name}`, command, copy, extra: [
      (command.byAi || command.flags.some((flag) => flag.ai)) && aiMark(),
      h('p', { class: 'hint' }, `Aus: ${command.rooms.map((room) => name(room.room)).join(', ')}`),
      button('Falsch gelesen? Befehl entfernen', () => confirm(`„${command.name}“ entfernen?`, 'Er verschwindet aus allen Rooms.', 'Entfernen', () => change(() => books.removeCommand(book, command.name))), 'link danger'),
    ] })))] : [];
  })];
}

function drawKnowledge() {
  const cards = book.cards.filter((card) => matches(card.title, card.text));
  const rooms = roomList().map((room) => ({ room, know: knowledgeOf(room.entries, books.roomState(book, room.stored)?.sum) }))
    .filter(({ room, know }) => sizeOf(know) && matches(room.name, know.own, know.ai, [...know.concepts, ...know.aiConcepts].map((each) => [each.title, each.text])));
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
    heading('Wissen', 'Was du weißt, Room für Room, und deine eigenen Karten.'),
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
    rooms.length > 0 && h('h2', {}, 'Nach Rooms'),
    ...rooms.map(({ room, know }, i) => section({ state: folded, key: `know|${room.key}`, title: room.name, count: sizeOf(know), open: i === 0 || Boolean(query) },
      knowledgeParts(know),
      button('Zum Room', (event) => openRoom(room.key, event.currentTarget), 'link', { 'data-do': 'room' }))),
  ];
}

// `moved`: somewhere else was chosen. Otherwise what is being read stays put.
function render(moved = false) {
  if (!loaded || !$('content')) return; // (another window has taken over)
  const active = document.activeElement;
  const content = $('content');
  const at = window.scrollY;
  const open = books.openEntry(book);
  shownOpen = open?.since ?? 0;
  content.replaceChildren(...[open && openPanel(open), ...{ rooms: drawRooms, commands: drawCommands, knowledge: drawKnowledge }[tab]().flat()].filter(Boolean));
  content.dataset.view = tab === 'rooms' && opened ? 'room' : tab;
  content.querySelectorAll('textarea').forEach(grow);
  if (active && active !== document.activeElement && content.contains(active)) active.focus({ preventScroll: true });
  window.scrollTo(0, moved ? 0 : at);
  // What is new on the screen springs in; a redraw of the same stays quiet.
  if (moved) [...content.querySelectorAll('.lb-room, .lb-sec')].slice(0, 6).forEach((part, i) => enter(part, { y: 18, delay: i * 40, time: 300 }));
  const name = shownNames();
  if (document.activeElement !== $('room')) $('room').value = book.room ? name(book.room) : '';
  // (Nothing to type on an empty logbook, and an open entry has its own name.)
  $('room').closest('label').hidden = Boolean(open) || !roomList().length;
  $('rooms').replaceChildren(...books.rooms(book).map((room) => h('option', { value: name(room) })));
  for (const each of document.querySelectorAll('nav button')) each.setAttribute('aria-current', String(each.dataset.tab === tab));
}

function drawStatus() {
  const line = $('status');
  if (!line) return;
  const folders = status.folders.filter((folder) => folder.exists);
  let message;
  if (trouble) message = trouble;
  else if (busy) message = `Lese Bild ${Math.min(busy.done + 1, busy.total)} von ${busy.total} …`;
  else if (loaded && books.openEntry(book)) message = 'Eintrag offen · Windows + Druck';
  else if (folders.length) message = `Wartet auf neue Screenshots (Windows + Druck)`;
  else if (status.folders.length) message = 'Bereit. Der Bildschirmfoto-Ordner entsteht mit deinem ersten Screenshot.';
  else message = 'Starte …';
  const phone = status.phone;
  if (phone?.paired && !trouble) message += phone.last ? ` · Handy abgeglichen ${synced(phone.last)}` : ' · Handy noch nicht abgeglichen';
  line.className = trouble ? 'bad' : busy ? 'busy' : '';
  line.textContent = message;
  // While a picture is read there is room for the light to work in.
  $('stage').hidden = !busy;
  $('stage-count').textContent = busy?.total > 1 ? `Bild ${Math.min(busy.done + 1, busy.total)} von ${busy.total}` : '';
  $('room-halo').classList.toggle('lb-working', Boolean(busy));
  const open = loaded && books.openEntry(book);
  if (open && $('offen-count')) $('offen-count').textContent = counted(open);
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
  room.addEventListener('change', async () => {
    const name = room.value.trim();
    await change(() => { book.room = name ? books.roomName(book, name) : ''; });
    // What was chosen is what is shown.
    if (book.room) openRoom(roomId(book.room));
  });
  room.addEventListener('keydown', (event) => { if (event.key === 'Enter') room.blur(); });
  $('search').addEventListener('input', (event) => {
    query = event.target.value;
    opened = ''; // the search looks through all rooms
    render();
  });
  for (const each of document.querySelectorAll('nav button')) {
    each.addEventListener('click', () => {
      tab = each.dataset.tab;
      opened = '';
      render(true);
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
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && opened && tab === 'rooms' && !document.querySelector('dialog[open]')) closeRoom();
  });
  wide.addEventListener('change', () => render());
  // (Only for the screen: which pictures belong to an entry goes by their time.)
  setInterval(lapse, 30_000);
  // A lock that is held keeps the browser from putting a window in the
  // background to sleep: screenshots go on being read while it is minimised.
  navigator.locks?.request('logbuch-wach', { mode: 'shared' }, () => new Promise(() => {}));
  document.addEventListener('visibilitychange', lapse);
  navigator.locks?.request('logbuch-wach', () => new Promise(() => {}));
  drawStatus();
  connect();
}

build();
