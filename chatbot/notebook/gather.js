// Three ways to more sources that take a while: from the school years of
// /Lernen, from the web, and from a PDF. Each shows where it really is, can be
// stopped, and adds only what the learner has seen and said yes to.
import { h, icon } from '../translate/ui.js';
import { inCrisis } from '../reply.js';
import { byWords, candidates, choosePrompt, CHOOSE, files, readChoice, stationsOf, SUBJECTS } from './learn.js';
import { cleanPage, hostOf, PAGE, proposal, QUERIES, readQueries } from './web.js';
import { choosePages, pending, readStatus, reportSource, request } from '../research/research.js';
import { MAX, tidyText } from './store.js';

export const PDF_BYTES = 10 * 1024 * 1024; // as the phone's side takes it
const RESULTS = 8;
const EVERY = 5000; // ms between two looks at a research
const PATIENCE = 15 * 60 * 1000;

const action = (label, onclick, cls = 'tr-quiet', more = {}) => h('button', { type: 'button', class: cls, onclick, ...more }, label);
// Lets the bar be drawn before the next step.
const paint = () => new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve)); });

/**
 * `ctx` is what the notebooks lend: app, store(), sheet(), notice(), render(),
 * help(topic), review(bookId, found), stopAsking().
 */
export function createGather(ctx) {
  // A sheet with a bar; closing it stops the work.
  function progress(title, note = '') {
    const control = new AbortController();
    const label = h('p', { class: 'nb-step', role: 'status' });
    const bar = h('progress', { class: 'nb-progress', 'aria-label': title });
    const el = ctx.sheet(title, (body, close) => {
      body.append(label, bar, note && h('p', { class: 'nb-hint' }, note), action('Abbrechen', close));
    }, { onclose: () => control.abort(), keep: true });
    return {
      signal: control.signal,
      step(text, value, max) {
        label.textContent = text;
        if (value === undefined) bar.removeAttribute('value');
        else {
          bar.max = max;
          bar.value = value;
        }
      },
      close: () => el.close(),
    };
  }

  // The model's short answer, or null if it cannot give one.
  async function model(system, text, signal) {
    if (!ctx.app.ready()) return null;
    ctx.stopAsking();
    const own = new AbortController();
    const stop = () => own.abort();
    signal.addEventListener('abort', stop, { once: true });
    let raw = '';
    try {
      for await (const piece of ctx.app.ask(system, text, own.signal)) {
        raw += piece;
        if (raw.length > 300) { own.abort(); break; }
      }
    } catch (error) {
      console.error(error);
      if (!raw) return null;
    } finally {
      signal.removeEventListener('abort', stop);
    }
    return raw;
  }

  // Proposals with ticks; nothing becomes a source without them.
  function propose({ title, note, items, onYes }) {
    ctx.sheet(title, (body, close) => {
      const chosen = new Set(items.flatMap((item, i) => (item.on ? [i] : [])));
      const yes = action('Als Quellen übernehmen', () => {
        close();
        onYes([...chosen].sort((a, b) => a - b).map((i) => items[i].source));
      }, 'tr-primary', { disabled: !chosen.size });
      body.append(h('p', { class: 'nb-hint' }, note),
        h('div', { class: 'nb-picks' }, items.map((item, i) => h('button', {
          type: 'button', class: 'nb-pick', role: 'checkbox', 'aria-checked': String(chosen.has(i)),
          onclick: (event) => {
            if (chosen.has(i)) chosen.delete(i);
            else chosen.add(i);
            event.currentTarget.setAttribute('aria-checked', String(chosen.has(i)));
            yes.disabled = !chosen.size;
          },
        }, h('i', { 'aria-hidden': 'true' }, icon('check', 18)),
        h('span', {}, h('b', {}, item.title), item.sub && h('small', { class: 'nb-from' }, item.sub), item.peek && h('small', {}, item.peek))))),
        yes, action('Abbrechen', close));
      body.tabIndex = -1;
      body.autofocus = true;
    }, { keep: true });
  }

  async function create(bookId, sources) {
    const bar = progress('Quellen anlegen');
    let added = 0;
    let problem = '';
    for (const [i, source] of sources.entries()) {
      bar.step(`Lege Quelle ${i + 1} von ${sources.length} an …`, i, sources.length);
      await paint();
      if (bar.signal.aborted) break;
      if (ctx.store().book(bookId)?.sources.some((each) => each.text === tidyText(source.text))) continue;
      const result = ctx.store().addSource(bookId, source);
      if (!result.ok) {
        problem = result.error;
        break;
      }
      added += 1;
    }
    bar.close();
    ctx.render();
    const came = added === 1 ? 'Eine Quelle ist dazugekommen.' : `${added} Quellen sind dazugekommen.`;
    if (problem) ctx.notice(added ? `${came} ${problem}` : problem);
    else ctx.notice(added ? came : 'Diese Quellen hast du schon.');
  }

  // A form that asks for a topic; someone in danger gets the numbers instead.
  function topicForm(close, placeholder, run, ...more) {
    const topic = h('input', { class: 'tr-field', maxlength: '100', 'aria-label': 'Thema', placeholder, autocomplete: 'off', enterkeyhint: 'search' });
    return h('form', { class: 'nb-form', onsubmit: (event) => {
      event.preventDefault();
      const value = topic.value.replace(/\s+/g, ' ').trim();
      if (!value) return topic.focus();
      close();
      if (inCrisis(value)) return ctx.help(value);
      run(value);
    } }, topic, ...more, h('button', { type: 'submit', class: 'tr-primary' }, 'Suchen'), action('Abbrechen', close));
  }

  // ----------------------------------------------------------- from /Lernen

  function learnSheet(bookId) {
    const filter = { subject: '', year: 0 };
    const chips = (label, key, entries) => {
      const buttons = entries.map(([value, text]) => h('button', {
        type: 'button', 'aria-pressed': String(filter[key] === value),
        onclick: () => {
          filter[key] = value;
          buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(entries[i][0] === value)));
        },
      }, text));
      return h('div', { class: 'tr-chips', role: 'group', 'aria-label': label }, buttons);
    };
    ctx.sheet('Aus /Lernen zusammenstellen', (body, close) => {
      body.append(topicForm(close, 'z. B. Prozentrechnung', (topic) => gatherLearn(bookId, topic, { ...filter }),
        h('h3', {}, 'Fach (darf offen bleiben)'), chips('Fach', 'subject', [['', 'Alle'], ...SUBJECTS]),
        h('h3', {}, 'Jahrgang'), chips('Jahrgang', 'year', [[0, 'Alle'], ...[5, 6, 7, 8, 9, 10].map((year) => [year, String(year)])])));
      body.tabIndex = -1;
      body.autofocus = true;
    }, { keep: true });
  }

  async function gatherLearn(bookId, topic, filter) {
    const bar = progress('Lernstoff zusammenstellen');
    try {
      bar.step('Lade den Lernbereich …', 0, 3);
      const { SCHOOL } = await import('../school/index.js');
      const list = files(SCHOOL, filter);
      bar.step(`Durchsuche ${list.length === 1 ? 'einen Jahrgang' : `${list.length} Jahrgänge`} …`, 1, 3);
      await paint();
      if (bar.signal.aborted) return;
      const found = candidates(topic, list.flatMap(stationsOf));
      if (!found.length) {
        bar.close();
        return ctx.notice(`Zu „${topic}“ habe ich im Lernbereich nichts gefunden.`);
      }
      bar.step(`Die KI wählt aus ${found.length === 1 ? 'einer Station' : `${found.length} Stationen`} …`, 2, 3);
      await paint();
      const raw = await model(CHOOSE, choosePrompt(topic, found), bar.signal);
      if (bar.signal.aborted) return;
      const numbers = raw === null ? [] : readChoice(raw, found.length);
      const chosen = new Set(numbers.length ? numbers.map((n) => found[n - 1].station) : byWords(found));
      bar.close();
      propose({
        title: 'Vorschlag aus /Lernen',
        note: `${numbers.length ? 'Die KI hat mitgewählt. Du entscheidest.' : 'Nur nach Wörtern gesucht – die KI hat nicht mitgewählt. Schau genau hin.'} Die Texte hat noch keine Lehrkraft geprüft.`,
        items: found.map(({ station }) => ({
          title: station.title,
          sub: station.chapter,
          on: chosen.has(station),
          source: { title: `Lernen: ${station.title}`, kind: 'learn', text: station.text },
        })),
        onYes: (sources) => create(bookId, sources),
      });
    } catch (error) {
      if (bar.signal.aborted) return;
      console.error(error);
      bar.close();
      ctx.notice('Der Lernbereich ließ sich nicht laden.');
    }
  }

  // ------------------------------------------------------------ from the web

  function webSheet(bookId) {
    const web = ctx.app.web();
    if (!web.allowed) return;
    ctx.sheet(web.key || !web.wiki ? 'Quellen im Web suchen' : 'Quellen in Wikipedia suchen', (body, close) => {
      if (!web.possible || (!web.key && !web.wiki)) {
        body.append(h('p', { class: 'nb-hint' }, !web.possible
          ? 'Die Websuche gibt es nur in der App auf dem Handy.'
          : 'Schalte im Menü unter „Stimme und Suche im Internet“ Wikipedia ein, oder trag deinen Schlüssel der Websuche Tavily ein.'),
        action('Verstanden', close, 'tr-primary'));
        return;
      }
      const form = topicForm(close, 'Wonach soll ich suchen?', (topic) => gatherWeb(bookId, topic));
      if (web.key) {
        form.insertBefore(action('Gründlicher: Deep Research mit Bericht', () => {
          const typed = form.querySelector('input').value;
          close();
          researchSheet(bookId, typed);
        }), form.lastChild);
      }
      body.append(h('p', { class: 'nb-hint' }, web.key
        ? 'Dein Thema geht an die Websuche Tavily, mit deinem Schlüssel.'
        : 'Gesucht wird in Wikipedia (Texte unter CC BY-SA 4.0). Dein Thema geht dorthin. Für das ganze Web und Deep Research brauchst du einen Tavily-Schlüssel.'), form);
    }, { keep: true });
  }

  async function gatherWeb(bookId, topic) {
    const wikiAlone = !ctx.app.web().key;
    const bar = progress(wikiAlone ? 'In Wikipedia suchen' : 'Im Web suchen');
    bar.step('Überlege Suchanfragen …');
    await paint();
    const raw = await model(QUERIES, `Thema: ${topic}`, bar.signal);
    if (bar.signal.aborted || !ctx.app.web().allowed) return;
    const queries = readQueries(raw, topic);
    const found = new Map(); // address → proposal
    let problem = '';
    for (const [i, query] of queries.entries()) {
      bar.step(`Suche ${i + 1} von ${queries.length}: „${query}“`, i, queries.length);
      try {
        for (const result of await ctx.app.search(query, bar.signal)) {
          const each = proposal(result);
          if (each && !found.has(each.url)) found.set(each.url, each);
        }
      } catch (error) {
        if (bar.signal.aborted) return;
        console.error(error);
        problem = error.message;
      }
      if (bar.signal.aborted) return;
    }
    bar.close();
    if (!found.size) return ctx.notice(problem || `Zu „${topic}“ habe ich nichts gefunden.`);
    propose({
      title: wikiAlone ? 'Gefunden in Wikipedia' : 'Gefunden im Web',
      note: `Hake an, was eine Quelle werden soll. Nicht alles im Netz stimmt: Schau, von wem es kommt.${problem ? ' Eine Suche hat nicht geklappt.' : ''}`,
      items: [...found.values()].slice(0, RESULTS).map((each) => ({
        title: each.title,
        sub: each.url,
        peek: `${each.text.slice(0, 160)}${each.text.length > 160 ? ' …' : ''}`,
        source: { title: each.title || hostOf(each.url), kind: 'web', text: each.text, url: each.url, fetched: Date.now() },
      })),
      onYes: (sources) => create(bookId, sources),
    });
  }

  // --------------------------------------------------------- deep research

  // bookId null: the report gets a notebook of its own.
  function researchSheet(bookId, topic = '') {
    const web = ctx.app.web();
    if (!web.allowed) return ctx.notice('Deep Research gibt es erst ab 18.');
    const running = pending.get();
    if (running) return follow(running);
    ctx.sheet('Deep Research', (body, close) => {
      if (!web.possible || !web.key || !ctx.app.research()) {
        body.append(h('p', { class: 'nb-hint' }, !web.possible
          ? 'Deep Research gibt es nur in der App auf dem Handy.'
          : 'Dafür braucht die App deinen eigenen Schlüssel der Websuche Tavily. Trag ihn im Menü ein, unter „Stimme und Suche im Internet“.'),
        action('Verstanden', close, 'tr-primary'));
        return;
      }
      let deep = false;
      const depth = [[false, 'Gründlich'], [true, 'Sehr gründlich']].map(([value, text]) => h('button', {
        type: 'button', 'aria-pressed': String(value === deep),
        onclick: (event) => {
          deep = value;
          depth.forEach((button) => button.setAttribute('aria-pressed', String(button === event.currentTarget)));
        },
      }, text));
      const form = topicForm(close, 'Was soll erforscht werden?', (value) => start(bookId, value, deep),
        h('div', { class: 'tr-chips', role: 'group', 'aria-label': 'Gründlichkeit' }, depth),
        h('p', { class: 'nb-hint' }, 'Dein Thema geht an Tavily. Kosten in Punkten: gründlich 4 bis 110, sehr gründlich 15 bis 250, dazu 1 bis 2 für die Seiten. 1.000 im Monat sind gratis.'));
      form.querySelector('[type=submit]').textContent = 'Recherche starten';
      form.querySelector('input').value = topic.slice(0, 100);
      body.append(form);
    }, { keep: true });
    return undefined;
  }

  async function start(bookId, topic, deep) {
    const bar = progress('Deep Research');
    bar.step('Starte die Recherche …');
    try {
      // (Not stopped by "Abbrechen": the task may be paid for already, so its
      // number is kept.)
      const { job } = await ctx.app.research().start(request(topic), deep, new AbortController().signal);
      const task = { job, topic, book: bookId, started: Date.now() };
      pending.set(task);
      if (bar.signal.aborted) return ctx.notice('Die Recherche ist schon gestartet. In den Notizbüchern holst du sie mit „Ansehen“ ab.');
      bar.close();
      follow(task);
    } catch (error) {
      bar.close();
      ctx.notice(error.message || 'Die Recherche ließ sich nicht starten.');
    }
  }

  const sleep = (ms, signal) => new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
  });

  // Waits for a started research. The sheet may be closed: the task runs on at
  // the service and is fetched the next time.
  async function follow(task) {
    const control = new AbortController();
    const label = h('p', { class: 'nb-step', role: 'status' });
    const sheet = ctx.sheet('Deep Research', (body, close) => {
      body.append(h('p', { class: 'nb-hint' }, task.topic), label,
        h('progress', { class: 'nb-progress', 'aria-label': 'Deep Research' }),
        h('p', { class: 'nb-hint' }, 'Das dauert meist einige Minuten. Du kannst das Fenster schließen. Den Bericht holst du in den Notizbüchern mit „Ansehen“ ab.'),
        action('Im Hintergrund weiter', close, 'tr-primary'),
        action('Verwerfen (Punkte sind verbraucht)', () => { pending.clear(); close(); ctx.render(); }, 'nb-link'));
    }, { onclose: () => { control.abort(); ctx.render(); }, keep: true });
    const began = Date.now();
    let failures = 0;
    while (!control.signal.aborted) {
      const seconds = Math.round((Date.now() - task.started) / 1000);
      label.textContent = `Tavily liest und schreibt … ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      let status = { state: 'running' };
      try {
        status = readStatus(await ctx.app.research().status(task.job, control.signal));
        failures = 0;
      } catch (error) {
        if (control.signal.aborted) return;
        console.error(error);
        failures += 1;
        if (failures >= 4) {
          sheet.close();
          return ctx.notice(`${error.message || 'Keine Verbindung.'} Mit „Ansehen“ versuchst du es noch einmal.`);
        }
      }
      if (control.signal.aborted) return;
      if (status.state === 'failed') {
        pending.clear();
        sheet.close();
        return ctx.notice('Die Recherche hat nicht geklappt. Versuch es mit einem genaueren Thema.');
      }
      if (status.state === 'done') return finish(task, status, label, control, sheet);
      if (Date.now() - began > PATIENCE) {
        sheet.close();
        return ctx.notice('Das dauert ungewöhnlich lange. Mit „Ansehen“ schaust du später nach.');
      }
      await sleep(EVERY, control.signal);
    }
    return undefined;
  }

  // The report and the pages it used become sources of a notebook.
  async function finish(task, status, label, control, sheet) {
    let pages = [];
    const chosen = choosePages(status.sources);
    if (chosen.length) {
      label.textContent = `Lese ${chosen.length === 1 ? 'eine Seite' : `${chosen.length} Seiten`} aus dem Bericht …`;
      try {
        pages = await ctx.app.research().pages(chosen.map((each) => each.url), control.signal);
      } catch (error) {
        if (control.signal.aborted) return;
        console.error(error); // the report is there all the same
      }
    }
    if (control.signal.aborted) return;
    const store = ctx.store();
    let bookId = task.book && store.book(task.book) ? task.book : null;
    if (!bookId) {
      const made = store.addBook(task.topic);
      if (!made.ok) {
        sheet.close();
        return ctx.notice(`${made.error} Der Bericht bleibt abrufbar.`);
      }
      bookId = made.id;
      // (So that a second try, if the report does not fit, reuses it.)
      pending.set({ ...task, book: bookId });
    }
    const report = store.addSource(bookId, { title: `KI-Bericht: ${task.topic}`, kind: 'report', text: reportSource(status.report, status.sources, MAX.text) });
    if (!report.ok) {
      sheet.close();
      return ctx.notice(`${report.error} Der Bericht bleibt abrufbar.`);
    }
    pending.clear();
    let read = 0;
    for (const each of chosen) {
      const text = cleanPage(pages.find((page) => page.url === each.url)?.text).slice(0, PAGE);
      if (text.length < 200) continue;
      if (store.addSource(bookId, { title: each.title, kind: 'web', text, url: each.url, fetched: Date.now() }).ok) read += 1;
    }
    // Questions are answered from the pages themselves, not from the AI's report.
    if (read) store.useSource(bookId, report.id, false);
    sheet.close();
    ctx.go({ name: 'book', id: bookId, tab: 'quellen' });
    ctx.openSource(bookId, report.id);
    ctx.notice(read ? `Der Bericht ist da, dazu ${read === 1 ? 'eine Seite' : `${read} Seiten`} als Quellen.` : 'Der Bericht ist da.');
    return undefined;
  }

  // ------------------------------------------------------------------- PDF

  const base64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('Diese Datei kann ich nicht öffnen.'));
    reader.readAsDataURL(file);
  });

  async function readPdf(bookId, file) {
    if (!ctx.app.bridge.available) return ctx.notice('PDF geht nur in der App auf dem Handy.');
    if (file.size > PDF_BYTES) return ctx.notice('Die PDF ist zu groß (höchstens 10 MB). Teile sie oder fotografiere die Seiten.');
    const bar = progress('PDF lesen', 'Die Seiten liest Googles Texterkennung auf deinem Handy. Die PDF wird nicht hochgeladen und nicht gespeichert; Google bekommt aber Nutzungsdaten.');
    try {
      bar.step('Öffne die PDF …');
      const data = `data:application/pdf;base64,${await base64(file)}`;
      if (bar.signal.aborted) return;
      const answer = await ctx.app.bridge.pdf(data, {
        signal: bar.signal,
        onPage: ({ page, pages }) => bar.step(`Seite ${page} von ${pages}`, page - 1, pages),
      });
      if (bar.signal.aborted) return;
      const tidy = tidyText(answer.text);
      const notes = [];
      if (answer.read < answer.total) notes.push(`Gelesen sind die ersten ${answer.read} von ${answer.total} Seiten.`);
      if (answer.cut || tidy.length > MAX.text) notes.push('Der Text war zu lang und ist am Ende gekürzt.');
      if (!tidy) throw new Error('In dieser PDF habe ich keinen Text gefunden.');
      bar.close();
      ctx.review(bookId, { kind: 'pdf', title: file.name.replace(/\.pdf$/i, ''), text: tidy.slice(0, MAX.text), note: notes.join(' ') });
    } catch (error) {
      if (bar.signal.aborted) return;
      bar.close();
      ctx.notice(error.message || 'Diese PDF kann ich nicht lesen.');
    }
  }

  return { learnSheet, webSheet, researchSheet, readPdf };
}
