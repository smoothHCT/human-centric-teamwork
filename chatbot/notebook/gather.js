// Three ways to more sources that take a while: from the school years of
// /Lernen, from the web, and from a PDF. Each shows where it really is, can be
// stopped, and adds only what the learner has seen and said yes to.
import { h, icon } from '../translate/ui.js';
import { inCrisis, neverSearched } from '../reply.js';
import { byWords, candidates, choosePrompt, CHOOSE, files, readChoice, stationsOf, SUBJECTS } from './learn.js';
import { cleanPage, hostOf, PAGE, proposal, QUERIES, readQueries } from './web.js';
import { MIN_WORDS, Nothing, reportSource, research, wordCount } from '../research/research.js';
import { createCounter } from '../research/live.js';
import { createPeek } from '../peek.js';
import { MAX, tidyText } from './store.js';

export const PDF_BYTES = 10 * 1024 * 1024; // as the phone's side takes it
const RESULTS = 8;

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

  // The model's answer, or null if it cannot give one. Short unless asked for more.
  async function model(system, text, signal, { max = 300, onText } = {}) {
    if (!ctx.app.ready()) return null;
    ctx.stopAsking();
    const own = new AbortController();
    const stop = () => own.abort();
    signal.addEventListener('abort', stop, { once: true });
    let raw = '';
    try {
      for await (const piece of ctx.app.ask(system, text, own.signal)) {
        raw += piece;
        onText?.(raw);
        if (raw.length > max) { own.abort(); break; }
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
    ctx.sheet('Quellen in Wikipedia suchen', (body, close) => {
      if (!web.possible || !web.wiki) {
        body.append(h('p', { class: 'nb-hint' }, !web.possible
          ? 'Die Suche gibt es nur in der App auf dem Handy.'
          : 'Schalte in den Einstellungen unter „Stimme und Nachschlagen“ Wikipedia ein.'),
        action('Verstanden', close, 'tr-primary'));
        return;
      }
      const form = topicForm(close, 'Wonach soll ich suchen?', (topic) => (neverSearched(topic)
        ? ctx.notice('Dazu schlage ich nichts nach: nicht zu Waffen, Drogen, Gewalt, Tod oder Selbstverletzung.') : gatherWeb(bookId, topic)));
      form.insertBefore(action('Gründlicher: Deep Research mit Bericht', () => {
        const typed = form.querySelector('input').value;
        close();
        researchSheet(bookId, typed);
      }), form.lastChild);
      body.append(h('p', { class: 'nb-hint' }, 'Gesucht wird in Wikipedia (Texte unter CC BY-SA 4.0). Dein Thema geht dorthin.'), form);
    }, { keep: true, cls: 'nb-violet' });
  }

  // A search or a research with the live preview of what is being read.
  // With `careful`, leaving has to be said twice: hours of reading would be gone.
  // With `topic` it fills the screen: the question on top, and below it the
  // count of what has been read.
  function watching(title, note, { more = [], careful = false, topic = '' } = {}) {
    const control = new AbortController();
    const peek = createPeek();
    let sure = 0;
    const quit = action('Abbrechen', () => leave());
    const leave = () => {
      if (!careful || sure) return el.close();
      quit.textContent = 'Wirklich abbrechen? Dann ist alles weg.';
      quit.scrollIntoView({ block: 'nearest' });
      sure = setTimeout(() => {
        sure = 0;
        quit.textContent = 'Abbrechen';
      }, 5000);
      return undefined;
    };
    let counter = null;
    const el = ctx.sheet(title, (body) => {
      if (topic) {
        counter = createCounter({ host: body.parentElement, landed: (x, y) => ctx.app.flash?.(x, y) });
        body.parentElement.classList.add('rs-live');
        body.parentElement.querySelector('h2').textContent = topic;
        body.before(h('small', { class: 'rs-place' }, title));
        body.parentElement.querySelector('h2').after(counter.el);
      }
      body.append(peek.el, ...(note ? [h('p', { class: 'nb-hint' }, note)] : []), ...more, quit);
      body.tabIndex = -1;
      body.autofocus = true;
    }, { onclose: () => control.abort(), keep: true, cls: 'nb-violet' });
    if (topic) el.querySelector('.tr-grab').after(el.querySelector('.rs-place'));
    if (careful) {
      el.holdBack = leave; // Android's back button asks here (see app.js)
      el.addEventListener('cancel', (event) => {
        event.preventDefault();
        leave();
      });
    }
    return { signal: control.signal, peek, counter, close: () => el.close() };
  }

  async function gatherWeb(bookId, topic) {
    const view = watching('In Wikipedia suchen');
    view.peek.searching(topic);
    const raw = await model(QUERIES, `Thema: ${topic}`, view.signal);
    if (view.signal.aborted || !ctx.app.web().allowed) return;
    const queries = readQueries(raw, topic).filter((each) => !neverSearched(each));
    const found = new Map(); // address → proposal
    let problem = '';
    for (const [i, query] of queries.entries()) {
      view.peek.searching(query, `${i + 1} von ${queries.length}`);
      try {
        const results = (await ctx.app.search(query, view.signal)).map((each) => proposal(each)).filter(Boolean);
        for (const each of results) if (!found.has(each.url)) found.set(each.url, each);
        if (view.signal.aborted) return;
        view.peek.found(results.map((each) => each.title));
        await rest(600, view.signal); // long enough to be seen
      } catch (error) {
        if (view.signal.aborted) return;
        console.error(error);
        problem = error.message;
      }
      if (view.signal.aborted) return;
    }
    view.close();
    if (!found.size) return ctx.notice(problem || `Zu „${topic}“ habe ich nichts gefunden.`);
    propose({
      title: 'Gefunden in Wikipedia',
      note: `Hake an, was eine Quelle werden soll. Auch in Wikipedia kann etwas falsch sein.${problem ? ' Eine Suche hat nicht geklappt.' : ''}`,
      items: [...found.values()].slice(0, RESULTS).map((each) => ({
        title: each.title,
        sub: each.url,
        peek: `${each.text.slice(0, 160)}${each.text.length > 160 ? ' …' : ''}`,
        source: { title: each.title || hostOf(each.url), kind: 'web', text: each.text, url: each.url, fetched: Date.now() },
      })),
      onYes: (sources) => create(bookId, sources),
    });
  }

  const rest = (ms, signal) => new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
  });

  // --------------------------------------------------------- deep research

  // bookId null: the report gets a notebook of its own.
  function researchSheet(bookId, topic = '') {
    const web = ctx.app.web();
    if (!web.allowed) return ctx.notice('Deep Research gibt es erst ab 18.');
    ctx.sheet('Deep Research', (body, close) => {
      if (!web.possible || !web.wiki) {
        body.append(h('p', { class: 'nb-hint' }, !web.possible
          ? 'Deep Research gibt es nur in der App auf dem Handy.'
          : 'Dafür liest die KI in Wikipedia. Schalte Wikipedia in den Einstellungen unter „Stimme und Nachschlagen“ ein.'),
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
      const form = topicForm(close, 'Was soll erforscht werden?', (value) => {
        if (neverSearched(value)) return ctx.notice('Dazu schlage ich nichts nach: nicht zu Waffen, Drogen, Gewalt, Tod oder Selbstverletzung.');
        return runResearch(bookId, value, deep);
      },
      h('div', { class: 'tr-chips', role: 'group', 'aria-label': 'Gründlichkeit' }, depth),
      h('p', { class: 'nb-hint' }, `Die KI sucht in Wikipedia und liest jeden Artikel ganz, Stück für Stück: gründlich 20 Artikel, sehr gründlich 30. Dann schreibt sie einen langen Bericht von mindestens 500 Wörtern. Findet sich wenig oder kürzt du ab, sind es weniger Artikel und Wörter. Auf dem Handy kann das eine Stunde oder länger dauern. Lass die App offen und das Handy am Strom; du kannst jederzeit früher schreiben lassen. Dein Thema geht an Wikipedia${ctx.app.online() ? ', Thema und gelesene Texte gehen auch an dein Online-Modell' : ''}.`));
      form.querySelector('[type=submit]').textContent = 'Recherche starten';
      form.querySelector('input').value = topic.slice(0, 100);
      body.append(form);
    }, { keep: true, cls: 'nb-violet rs-start' });
    return undefined;
  }

  async function runResearch(bookId, topic, deep) {
    if (!ctx.app.ready()) return ctx.notice('Das Modell ist noch nicht bereit.');
    let enough = false;
    const write = action('Jetzt Bericht schreiben', () => {
      enough = true;
      write.disabled = true;
      write.textContent = 'Sie schreibt gleich …';
    });
    write.hidden = true; // nothing to write from yet
    const view = watching('Deep Research', 'Lass die App offen. Wenn du abbrichst, ist die Recherche weg.', { more: [write], careful: true, topic });
    const { peek, signal, counter } = view;
    // The article whose last part has not been read yet (when she is told to
    // write early, it counts all the same).
    let unfinished = '';
    const counted = (name) => {
      unfinished = '';
      counter.add(name, peek.el.querySelector('.peek-title'));
    };
    const began = performance.now();
    let done = 0; // articles read, in parts of one
    let place = '';
    // What is still to do, guessed from how long it has taken so far.
    const left = (i, n) => {
      if (done < 1.5) return '';
      const minutes = Math.ceil(((performance.now() - began) / done) * (n - i) / 60_000);
      return minutes > 1 ? ` · noch etwa ${minutes} Min.` : '';
    };
    const show = (event) => {
      if (event.step === 'plan') peek.writing('', 'Überlege, wonach ich suche …');
      if (event.step === 'search') peek.searching(event.query, `Suche ${event.i + 1} von ${event.n}`);
      if (event.step === 'found') peek.found(event.titles);
      if (event.step === 'read') {
        const at = event.i + event.part / event.parts;
        place = `Artikel ${event.i + 1} von ${event.n}${event.parts > 1 ? ` · Teil ${event.part + 1}/${event.parts}` : ''}${left(at, event.n)}`;
        done = Math.max(done, at);
        peek.reading(event.title, event.text, place);
      }
      if (event.step === 'note' && event.note) write.hidden = enough;
      if (event.step === 'write') {
        if (unfinished) counted(unfinished);
        write.hidden = true;
        peek.writing('', `Schreibt Abschnitt ${event.i + 1} von ${event.n} …`);
      }
      if (event.step === 'writing') peek.writing(event.text, `Abschnitt ${event.i + 1} von ${event.n}`);
      if (event.step === 'frame') peek.writing('', 'Einleitung und offene Fragen …');
      if (event.step !== 'note') return undefined;
      peek.note(event.title, event.note);
      if (event.last) counted(event.title);
      else unfinished = event.title;
      return rest(700, signal);
    };
    ctx.app.awake(true);
    try {
      const result = await research({
        topic,
        deep,
        online: ctx.app.online(),
        signal,
        on: show,
        enough: () => enough,
        search: (query, stop, count) => ctx.app.search(query, stop, { count }),
        read: (url, stop) => ctx.app.article(url, stop),
        ask: async (system, text, options) => {
          const answer = await model(system, text, options.signal, options);
          options.signal.throwIfAborted();
          if (answer === null) throw new Error('Das Modell antwortet gerade nicht. Versuch es noch einmal.');
          return answer;
        },
      });
      view.close();
      const kept = keep(bookId, topic, result);
      // A short tick: a long report is done.
      if (kept && wordCount(result.report) >= MIN_WORDS) ctx.app.haptic?.('report');
      return kept;
    } catch (error) {
      if (signal.aborted) return undefined;
      if (!(error instanceof Nothing)) console.error(error);
      view.close();
      return ctx.notice(error.message || 'Die Recherche hat nicht geklappt.');
    } finally {
      ctx.app.awake(false);
    }
  }

  // The report and the articles it was written from become sources.
  function keep(given, topic, { report, articles, read: count, partly }) {
    const store = ctx.store();
    let bookId = given && store.book(given) ? given : null;
    if (!bookId) {
      const made = store.addBook(topic.slice(0, MAX.name));
      if (!made.ok) return ctx.notice(made.error);
      bookId = made.id;
    }
    const written = store.addSource(bookId, { title: `KI-Bericht: ${topic}`, kind: 'report', text: reportSource(report, articles, MAX.text, count, partly) });
    if (!written.ok) return ctx.notice(written.error);
    let read = 0;
    for (const each of articles) {
      // (Notebooks have little room: of many articles only the beginning stays.)
      const text = cleanPage(each.text).slice(0, Math.min(PAGE, Math.floor(100_000 / articles.length)));
      if (text.length < 200) continue;
      if (store.addSource(bookId, { title: each.title, kind: 'web', text, url: each.url, fetched: Date.now() }).ok) read += 1;
    }
    // Questions are answered from the articles themselves, not from the AI's report.
    if (read) store.useSource(bookId, written.id, false);
    ctx.go({ name: 'book', id: bookId, tab: 'quellen' });
    ctx.openSource(bookId, written.id);
    ctx.notice(`Der Bericht ist da. Gelesen: ${count} Artikel${read ? `; die Anfänge von ${read} liegen als Quellen dabei` : ''}.`);
    return true;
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
