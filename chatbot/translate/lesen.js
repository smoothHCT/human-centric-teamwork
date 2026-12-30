// The tab "Lesen": a photo (camera.js) or a file (docx.js). Its start page, the
// translating of a file part by part, and the list of what is done. Everything
// stays on the phone: the list in localStorage, the files in IndexedDB.
import { enter, glide, still, h, icon, head, topBar, sky, row, card, toggle, badge } from './ui.js';
import { german } from './languages.js';
import { numbers } from './checks.js';
import { createCamera, readingLanguages, languagePair, appear, vanish } from './camera.js';
import { openDocument, textOf, LIMITS } from './docx.js';

const DONE = 'translate.done';
const KEEP = 10; // finished files that can be opened again
const PART = 1500; // characters in one part
const LINES = 20; // strings in one part
const SHOWN = 300; // paragraphs shown on the screen
const night = () => Boolean(document.querySelector('.tr.night'));

// --------------------------------------------------------------- what is done

const list = () => {
  try { return JSON.parse(localStorage.getItem(DONE)).filter((item) => item.id && item.name); } catch { return []; }
};

function database(mode, work) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('translate', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('files');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const run = db.transaction('files', mode);
      const request = work(run.objectStore('files'));
      run.oncomplete = () => { db.close(); resolve(request.result); };
      run.onabort = run.onerror = () => { db.close(); reject(run.error); };
    };
  });
}

function keepList(items) {
  try { localStorage.setItem(DONE, JSON.stringify(items)); } catch { /* full */ }
}

async function remember(job) {
  const item = { id: job.id, name: job.name, count: job.count, at: Date.now() };
  const items = [item, ...list().filter((other) => other.id !== job.id)];
  keepList(items.slice(0, KEEP));
  try {
    await database('readwrite', (store) => store.put({ name: job.name, bytes: job.bytes, results: job.results, from: job.from, to: job.to }, job.id));
    for (const old of items.slice(KEEP)) await database('readwrite', (store) => store.delete(old.id));
  } catch { /* then it cannot be opened again */ }
}

async function forget(id) {
  keepList(list().filter((item) => item.id !== id));
  try { await database('readwrite', (store) => store.delete(id)); } catch { /* gone anyway */ }
}

function ago(at) {
  const day = (time) => new Date(time).setHours(0, 0, 0, 0);
  const days = Math.round((day(Date.now()) - day(at)) / 86400000);
  return days <= 0 ? 'heute' : days === 1 ? 'gestern' : `vor ${days} Tagen`;
}

// ------------------------------------------------------------------ the parts

// A very long string is sent sentence by sentence.
function cut(text) {
  if (text.length <= PART) return [text];
  const out = [''];
  for (const sentence of text.match(/[^.!?。！？]+(?:[.!?。！？]+\s*|$)|[.!?。！？]+\s*/g) ?? [text]) {
    for (let at = 0; at < sentence.length; at += PART) {
      const bit = sentence.slice(at, at + PART);
      if (out.at(-1).length + bit.length > PART) out.push('');
      out[out.length - 1] += bit;
    }
  }
  return out.filter((part) => part.trim()).map((part) => part.trim());
}

// → parts of [{segment, text}]
function partsOf(segments) {
  const parts = [[]];
  let size = 0;
  segments.forEach((segment, i) => {
    for (const text of cut(segment)) {
      if (parts.at(-1).length && (size + text.length > PART || parts.at(-1).length >= LINES)) { parts.push([]); size = 0; }
      parts.at(-1).push({ segment: i, text });
      size += text.length;
    }
  });
  return parts;
}

const base64 = (bytes) => {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
};

export function createReading(ctx) {
  let view = 'start'; // 'start' | 'camera' | 'doc'
  let job = null; // the file being worked on
  let saveId = 1e9; // far from the bridge's own ids
  let opening = 0;

  const camera = createCamera(ctx, { onleave: () => setView('start') });
  const start = h('div', { class: 'tr-screen tr-start' });
  const docView = h('div', { class: 'tr-screen tr-doc', hidden: true });
  const file = h('input', {
    type: 'file', hidden: true, 'data-pick': 'file',
    accept: '.docx,.txt,.md,.markdown,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  file.addEventListener('change', () => {
    const [chosen] = file.files;
    file.value = '';
    if (chosen) openFile(chosen);
  });
  const el = h('div', { class: 'tr-screen tr-reading' }, start, camera.el, docView, file);
  camera.el.hidden = true;
  let packsNote = null;
  let jobNote = null; // the running file on the start page: {job, sub, fill}

  // The camera and a file come over the start page and leave it again; what
  // lies below stays on the screen until it is covered.
  const screens = { start, camera: camera.el, doc: docView };
  let covering = 0; // the timer that clears away what is covered
  let fades = []; // the start page and the tabs, gone before what comes over them
  const tabsBar = () => el.parentElement?.querySelector(':scope > .tr-tabs');
  const unfade = () => fades.splice(0).forEach((fade) => fade.cancel());

  function setView(next) {
    const from = view;
    const changed = from !== next;
    view = next;
    clearTimeout(covering);
    if (next === 'start') {
      ctx.tabs(true);
      renderStart();
    }
    if (!changed) {
      if (next !== 'start' && !el.hidden) ctx.tabs(false);
      return;
    }
    const gone = () => {
      if (from === 'camera') camera.stop();
      screens[from].hidden = true;
    };
    unfade();
    if (next === 'start') {
      start.hidden = false;
      // The last picture stays in the camera while it sinks away. The page
      // comes once that is gone, so that the two are not read through each other.
      if (from === 'camera') camera.stop();
      enter(start, { y: 0, delay: 130, time: 240 });
      enter(tabsBar(), { y: 20, delay: 130 });
      vanish(screens[from], from === 'camera' ? { y: 70, time: 140 } : { x: 56, time: 140 }, () => { screens[from].hidden = true; });
      return;
    }
    // The camera rises over everything, a file comes from the right.
    if (from === 'start' && !still(el) && start.animate) {
      fades = [start, tabsBar()].filter(Boolean).map((part) => part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, fill: 'forwards' }));
    }
    appear(screens[next], next === 'camera' ? { y: 70, time: 400, delay: 80 } : { x: 56, y: 0, time: 360, delay: 80 });
    covering = setTimeout(() => {
      if (view !== next) return;
      if (from !== 'start') gone();
      start.hidden = true;
      if (!el.hidden) ctx.tabs(false); // another tab may be open by now
    }, still(el) ? 0 : 420);
  }

  // ------------------------------------------------------------------ start

  const packsText = () => {
    const packs = ctx.words.packs?.() ?? [];
    return packs.length ? `${packs.filter((pack) => pack.on).length} von ${packs.length} an` : '';
  };

  const jobText = (current) => (current.state === 'running'
    ? current.download || `Wird übersetzt · Teil ${Math.min(current.next + 1, current.parts.length)} von ${current.parts.length}`
    : current.state === 'ready' ? 'Noch nicht übersetzt' : 'Angehalten');

  function jobCard(current) {
    const fill = h('i');
    fill.style.scale = `${current.next / current.parts.length} 1`;
    const made = card(
      row({ title: current.name, iconName: 'file', end: icon('right', 18), onclick: () => showJob(), sub: jobText(current) }),
      h('div', { class: 'tr-progress', 'aria-hidden': 'true' }, fill));
    made.classList.add('tr-job');
    jobNote = { job: current, sub: made.querySelector('small'), fill };
    return made;
  }

  function doneRow(item) {
    const made = card(h('button', { type: 'button', class: 'tr-row', onclick: () => reopen(item) },
      h('i', { class: 'tr-type', 'aria-hidden': 'true' }, /\.docx$/i.test(item.name) ? 'DOC' : /\.(md|markdown)$/i.test(item.name) ? 'MD' : 'TXT'),
      h('span', {}, h('b', {}, item.name), h('small', {}, `${item.count} ${item.count === 1 ? 'Absatz' : 'Absätze'} · ${ago(item.at)}`)),
      icon('right', 18)));
    made.classList.add('tr-done');
    return made;
  }

  function renderStart() {
    const { layout = true, bilingual = false } = ctx.prefs.get();
    const tile = (name, title, sub, onclick) => h('button', { type: 'button', class: 'tr-tile', 'data-tile': name, onclick },
      icon(name === 'photo' ? 'cam' : 'file', 30), h('b', {}, title), h('small', {}, sub));
    const switchRow = (label, key, on) => h('div', { class: 'tr-row' }, h('span', {}, h('b', {}, label)),
      toggle(on, label, (value) => ctx.prefs.set({ [key]: value })));
    packsNote = h('em', {}, packsText());
    jobNote = null;
    const done = list();
    const options = card(
      switchRow('Layout beibehalten', 'layout', layout),
      switchRow('Zweisprachig nebeneinander', 'bilingual', bilingual),
      h('button', { type: 'button', class: 'tr-row tr-glossary', onclick: () => ctx.panel('packs') },
        h('span', {}, h('b', {}, 'Fachglossar')), h('span', { class: 'tr-end' }, packsNote, icon('down', 16))));
    options.classList.add('tr-options');
    // Drawn anew where it was left.
    const scrolled = start.querySelector('.tr-scroll')?.scrollTop ?? 0;
    start.replaceChildren(
      sky('blue', 330),
      topBar(ctx),
      h('div', { class: 'tr-scroll' },
        h('div', { class: 'tr-title' }, h('h1', {}, 'Lesen'), h('p', {}, 'Foto oder Datei, ohne Upload')),
        h('div', { class: 'tr-tiles' },
          tile('photo', 'Foto', 'Text im Bild', () => { setView('camera'); camera.open(); }),
          tile('file', 'Datei', 'Word, Text, Markdown', () => file.click())),
        options,
        job && job.state !== 'done' && jobCard(job),
        done.length > 0 && h('h4', {}, 'Fertig'),
        done.map(doneRow)),
    );
    start.querySelector('.tr-scroll').scrollTop = scrolled;
  }

  // The number of packs may change in the panel above this page.
  const watcher = new MutationObserver(() => { if (packsNote) packsNote.textContent = packsText(); });
  let watching = false;

  // ------------------------------------------------------------------- files

  async function openFile(chosen) {
    if (chosen.type.startsWith('image/')) { // a photo of a page
      setView('camera');
      return camera.openImage(chosen);
    }
    const run = ++opening;
    try {
      if (chosen.size > LIMITS.file) throw new Error('Die Datei ist zu groß (höchstens 15 MB).');
      const bytes = new Uint8Array(await chosen.arrayBuffer());
      const doc = await openDocument(chosen.name, bytes);
      if (run !== opening) return;
      newJob(chosen.name, bytes, doc);
      showJob();
    } catch (error) {
      if (run === opening) ctx.notice(error.message || 'Die Datei lässt sich nicht öffnen.');
    }
  }

  function newJob(name, bytes, doc, extra = {}) {
    job?.control?.abort();
    job = {
      id: `f${Date.now()}`, name, bytes, doc,
      count: doc.paragraphs.filter((paragraph) => textOf(paragraph, doc.segments).trim()).length,
      state: 'ready', results: [], pieces: [], parts: partsOf(doc.segments), next: 0, from: '', to: '', missed: new Set(), error: '',
      ...extra,
    };
    return job;
  }

  async function reopen(item) {
    const run = ++opening;
    try {
      const saved = await database('readonly', (store) => store.get(item.id));
      if (!saved) throw new Error();
      const doc = await openDocument(saved.name, saved.bytes);
      if (run !== opening) return;
      newJob(saved.name, saved.bytes, doc, { id: item.id, results: saved.results, from: saved.from, to: saved.to, state: 'done' });
      job.next = job.parts.length;
      showJob();
    } catch {
      if (run !== opening) return;
      forget(item.id);
      ctx.notice('Diese Datei ist nicht mehr gespeichert.');
      renderStart();
    }
  }

  // Translating goes on while another screen is open.
  async function run(current) {
    if (current.running) return;
    current.running = true;
    current.state = 'running';
    current.error = '';
    current.control = new AbortController();
    const { signal } = current.control;
    refresh(current);
    const send = (texts, from, to) => ctx.bridge.translate(texts, from, to, {
      signal,
      onDownload: (langs) => { current.download = `Lade ${langs.map(german).join(' und ')} … (nur einmal)`; refresh(current); },
    });
    try {
      while (current.next < current.parts.length && current.state === 'running') {
        const part = current.parts[current.next];
        const answer = await ctx.words.translate(part.map((piece) => piece.text), current.from, current.to, send);
        if (signal.aborted) return;
        current.from ||= answer.from;
        current.download = '';
        part.forEach((piece, i) => {
          const joiner = ['zh', 'ja', 'th'].includes(current.to) ? '' : ' ';
          const before = current.pieces[piece.segment];
          current.pieces[piece.segment] = before === undefined ? answer.texts[i] : `${before}${joiner}${answer.texts[i]}`;
          for (const use of answer.used?.[i] ?? []) if (!use.kept) current.missed.add(`${use.term} → ${use.target}`);
        });
        current.next += 1;
        // A segment counts once all its pieces are there.
        const waiting = current.parts[current.next]?.[0].segment ?? current.doc.segments.length;
        for (let i = 0; i < waiting; i += 1) current.results[i] = current.pieces[i];
        refresh(current);
      }
      if (current.next >= current.parts.length) {
        current.state = 'done';
        await remember(current);
        if (view === 'start') renderStart();
      }
    } catch (error) {
      if (error.name === 'AbortError' || signal.aborted) return;
      current.state = 'failed';
      current.error = error.message || 'Das Übersetzen hat nicht geklappt.';
    } finally {
      current.running = false;
      refresh(current);
      // "Weiter" tapped while the last part before the pause was still under way.
      if (current === job && current.state === 'running' && !signal.aborted) run(current);
    }
  }

  function begin() {
    const { from, to } = readingLanguages(ctx);
    Object.assign(job, { from, to });
    run(job);
  }

  function discard() {
    job?.control?.abort();
    job = null;
    setView('start');
  }

  // --------------------------------------------------------------- its screen

  let parts = null; // the changing elements of the file screen

  function showJob() {
    const current = job;
    const title = h('div', { class: 'tr-title' }, h('h1', {}, current.name));
    const bar = h('div', { class: 'tr-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-label': 'Fortschritt' }, h('i'));
    bar.firstElementChild.style.scale = `${current.next / current.parts.length} 1`;
    const status = h('p', { class: 'tr-status', role: 'status' });
    const setup = h('div', { class: 'tr-setup' });
    const checks = h('div', { class: 'tr-checks' });
    const pairs = h('div', { class: 'tr-card tr-pairs', hidden: true });
    const more = h('p', { class: 'tr-note', hidden: true });
    const foot = h('div', { class: 'tr-foot' });
    const actions = h('div', { class: 'tr-actions' });
    docView.replaceChildren(
      sky('violet', 360),
      head({ left: 'back', onleft: () => setView('start') }),
      h('div', { class: 'tr-scroll' }, title, bar, status, setup, checks, pairs, more, foot),
      actions,
    );
    parts = { job: current, bar, status, setup, checks, pairs, more, foot, actions, shown: 0, count: 0, state: '' };
    setView('doc');
    refresh(current);
  }

  function refresh(current) {
    if (jobNote?.job === current && current.state !== 'done') {
      jobNote.sub.textContent = jobText(current);
      jobNote.fill.style.scale = `${current.next / current.parts.length} 1`;
    }
    if (!parts || parts.job !== current) return;
    const { bar, status, setup, checks, pairs, more, foot, actions } = parts;
    const { state, next } = current;
    const total = current.parts.length;
    // What appears on a screen that is already there fades in.
    const live = parts.state !== '';
    const scroll = bar.parentElement;
    // The question how to translate goes where it was; then comes the rest.
    if (parts.state === 'ready' && state !== 'ready' && !still(docView)) {
      const old = h('div', { class: 'tr-was', 'aria-hidden': 'true' }, [...setup.children].map((child) => child.cloneNode(true)));
      for (const node of old.querySelectorAll('[data-do], [data-side], [aria-label]')) {
        for (const name of ['data-do', 'data-side', 'aria-label']) node.removeAttribute(name);
      }
      old.inert = true;
      old.style.cssText = `top:${setup.offsetTop}px;left:${setup.offsetLeft}px;width:${setup.offsetWidth}px`;
      scroll.append(old);
      old.animate([{ opacity: 1, translate: '0px 0px' }, { opacity: 0, translate: '0px -8px' }], { duration: 120, fill: 'forwards' })
        .finished.finally(() => old.remove());
      parts.clear = performance.now() + 100;
    }
    const wait = () => Math.max(0, (parts?.clear ?? 0) - performance.now());
    // The checks come in above the translation: it makes room softly.
    if (live) glide([pairs], () => paint(current, live, wait));
    else paint(current, live, wait);
  }

  function paint(current, live, wait) {
    const { bar, status, setup, checks, pairs, more, foot, actions } = parts;
    const { state, next } = current;
    const total = current.parts.length;
    if (status.hidden && state !== 'ready' && live) { enter(bar, { y: 0, delay: wait() }); enter(status, { delay: wait() }); }
    bar.hidden = status.hidden = state === 'ready';
    bar.firstElementChild.style.scale = `${next / total} 1`;
    bar.setAttribute('aria-valuemax', total);
    bar.setAttribute('aria-valuenow', next);
    const at = `Teil ${Math.min(next + 1, total)} von ${total}`;
    status.textContent = state === 'running' ? current.download || `${at} · läuft weiter, auch wenn du zurückgehst`
      : state === 'paused' ? `Angehalten · ${at}`
        : state === 'failed' ? current.error
          : `Fertig · ${german(current.from)} → ${german(current.to)}`;

    if (state === 'ready') renderSetup(setup, current);
    else setup.replaceChildren();
    let added = 0;

    // New paragraphs that are translated now.
    const { paragraphs } = current.doc;
    while (parts.shown < paragraphs.length && state !== 'ready') {
      const paragraph = paragraphs[parts.shown];
      if (paragraph.parts.some((part) => typeof part === 'number' && current.results[part] === undefined)) break;
      parts.shown += 1;
      if (!paragraph.parts.some((part) => typeof part === 'number')) continue;
      parts.count += 1;
      const source = textOf(paragraph, current.doc.segments);
      const target = textOf(paragraph, current.results);
      const check = numbers(source, target);
      if (check.has) {
        parts.numbers = true;
        if (!check.ok) parts.wrong = (parts.wrong ?? 0) + 1;
      }
      // Lines with a number that differs are shown even past the limit.
      if (parts.count <= SHOWN || (check.has && !check.ok)) {
        const made = h('div', { class: check.has && !check.ok ? 'tr-pair-row warn' : 'tr-pair-row' },
          h('small', { dir: 'auto' }, source),
          h('p', { dir: 'auto' }, target),
          check.has && !check.ok && h('span', { class: 'tr-numbers bad' }, icon('warn', 16),
            `Zahl weicht ab: ${check.missing.join(' ') || '–'} → ${check.extra.join(' ') || 'fehlt'}`));
        pairs.append(made);
        if (live) enter(made, { y: 10, delay: wait() + Math.min(added++ * 40, 400) });
      }
    }
    if (live && pairs.hidden && pairs.childElementCount) enter(pairs, { y: 0, delay: wait() });
    pairs.hidden = !pairs.childElementCount;
    more.hidden = parts.count <= SHOWN;
    more.textContent = more.hidden ? '' : `${parts.count - SHOWN} weitere Absätze stehen in der gespeicherten Datei.`;

    const unchecked = !checks.childElementCount;
    checks.replaceChildren(...[
      parts.wrong ? h('span', { class: 'tr-numbers bad' }, icon('warn', 16), `Zahlen weichen ab in ${parts.wrong} ${parts.wrong === 1 ? 'Absatz' : 'Absätzen'}`)
        : state === 'done' && parts.numbers && h('span', { class: 'tr-numbers ok' }, icon('check', 16), 'Zahlen gleich'),
      current.missed.size > 0 && h('p', { class: 'tr-note' }, `Nicht angekommen: ${[...current.missed].slice(0, 5).join(', ')}`),
    ].filter(Boolean));
    if (live && unchecked && checks.childElementCount) enter(checks, { y: 6, delay: wait() });

    if (parts.state !== state) {
      parts.state = state;
      foot.replaceChildren(...[
        state !== 'ready' && h('p', { class: 'tr-note' }, 'Maschinelle Übersetzung, ohne Gewähr.'),
        state !== 'ready' && badge(night(), ctx.open),
        state === 'done' && h('button', {
          type: 'button', class: 'tr-danger', onclick: () => { forget(current.id); discard(); },
        }, 'Aus der Liste löschen'),
        state !== 'done' && h('button', { type: 'button', class: 'tr-danger', onclick: () => discard() }, 'Abbrechen'),
      ].filter(Boolean));
      const action = (name, iconName, label, onclick) => h('button', { type: 'button', class: 'tr-quiet', 'data-do': name, onclick }, icon(iconName, 19), label);
      actions.replaceChildren(...[
        state === 'running' && action('pause', 'pause', 'Pausieren', () => { current.state = 'paused'; refresh(current); }),
        (state === 'paused' || state === 'failed') && action('resume', 'play', 'Weiter', () => { current.state = 'running'; refresh(current); run(current); }),
        state === 'done' && action('save', 'file', 'Speichern als', () => hand(current, 'tr.save')),
        state === 'done' && action('share', 'share', 'Teilen', () => hand(current, 'tr.sharefile')),
      ].filter(Boolean));
      actions.hidden = !actions.childElementCount;
      if (live) { enter(foot, { y: 8, delay: wait() }); enter(actions, { y: 8, delay: wait() }); }
    }
  }

  function renderSetup(setup, current) {
    const { from, to } = readingLanguages(ctx);
    const { layout = true, bilingual = false } = ctx.prefs.get();
    setup.replaceChildren(
      h('div', { class: 'tr-card tr-setup-card' },
        h('p', {}, `${current.count} ${current.count === 1 ? 'Absatz' : 'Absätze'}`),
        languagePair(ctx, from, to, () => refresh(current)),
        h('p', { class: 'tr-note' }, [
          layout ? 'Layout bleibt' : 'Nur Text',
          bilingual ? 'zweisprachig' : '',
        ].filter(Boolean).join(' · '))),
      h('button', { type: 'button', class: 'tr-primary', 'data-do': 'start', onclick: () => begin() }, 'Mit Google übersetzen'),
    );
  }

  // Speichern als, or the phone's share menu.
  async function hand(current, type) {
    const { layout = true, bilingual = false } = ctx.prefs.get();
    try {
      const out = await current.doc.build(current.results, { layout, bilingual, to: current.to });
      const message = { type, name: out.name, mime: out.mime, data: base64(out.bytes) };
      if (type === 'tr.sharefile') return ctx.bridge.post(message);
      const id = saveId += 1;
      const answered = (answer) => {
        if (answer.id !== id) return;
        offSaved();
        offError();
        ctx.notice(answer.type === 'tr.saved' ? 'Gespeichert.' : answer.message);
      };
      const offSaved = ctx.bridge.on('tr.saved', answered);
      const offError = ctx.bridge.on('tr.error', answered);
      ctx.bridge.post({ ...message, id });
    } catch (error) {
      ctx.notice(error.message || 'Die Datei lässt sich nicht erstellen.');
    }
  }

  // Built at once: the tab may be shown before anything else happens.
  renderStart();

  return {
    el,
    openFile, // (a photo scanned in the chat comes over)
    show() {
      if (!watching && el.parentElement) {
        watching = true;
        watcher.observe(el.parentElement, { subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
      }
      ctx.tabs(view === 'start');
      if (view === 'start') renderStart();
      if (view === 'camera') camera.resume();
    },
    hide() {
      clearTimeout(covering);
      unfade();
      for (const [name, screen] of Object.entries(screens)) if (name !== view) screen.hidden = true;
      camera.stop();
      ctx.bridge.hush();
      ctx.tabs(true);
    },
    back() {
      if (view === 'camera') {
        if (!camera.back()) setView('start');
        return true;
      }
      if (view === 'doc') { setView('start'); return true; }
      return false;
    },
  };
}
