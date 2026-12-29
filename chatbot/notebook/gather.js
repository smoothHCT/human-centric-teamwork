// Three ways to more sources that take a while: from the school years of
// /Lernen, from the web, and from a PDF. Each shows where it really is, can be
// stopped, and adds only what the learner has seen and said yes to.
import { h, icon } from '../translate/ui.js';
import { inCrisis } from '../reply.js';
import { byWords, candidates, choosePrompt, CHOOSE, files, readChoice, stationsOf, SUBJECTS } from './learn.js';
import { hostOf, proposal, QUERIES, readQueries } from './web.js';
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
    ctx.sheet('Quellen im Web suchen', (body, close) => {
      if (!web.possible || !web.key) {
        body.append(h('p', { class: 'nb-hint' }, !web.possible
          ? 'Die Websuche gibt es nur in der App auf dem Handy.'
          : 'Dafür braucht die App deinen eigenen Schlüssel der Websuche Tavily. Trag ihn im Menü ein, unter „Stimme und Suche im Internet“.'),
        action('Verstanden', close, 'tr-primary'));
        return;
      }
      body.append(h('p', { class: 'nb-hint' }, 'Dein Thema geht an die Websuche Tavily, mit deinem Schlüssel. Was Quelle wird, entscheidest du danach.'),
        topicForm(close, 'Wonach soll ich suchen?', (topic) => gatherWeb(bookId, topic)));
    }, { keep: true });
  }

  async function gatherWeb(bookId, topic) {
    const bar = progress('Im Web suchen');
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
      title: 'Gefunden im Web',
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

  return { learnSheet, webSheet, readPdf };
}
