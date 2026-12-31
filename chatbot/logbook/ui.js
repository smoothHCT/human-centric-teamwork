// The Logbuch: a view over the chat with three tabs (Paths, Befehle, Wissen),
// the rooms under Path and Module, a room with all its days under Inhalt, Wissen and Befehle, and
// the way to a new entry: photos of the PC screen, or typed or pasted text, a
// preview to correct, save. Everything from a photo, a text or the model is put
// on the screen as text, never as HTML.

import { enter, h, icon, iconButton, still } from '../translate/ui.js';
import { swipeClose } from '../swipe.js';
import { helpFor, inCrisis } from '../reply.js';
import { GROUPS } from './dictionary.js';
import { findCommands } from './commands.js';
import { doubts, boxesOf, linesFrom, repair } from './ocr.js';
import { analyze } from './analyze.js';
import { createPcSync } from './pc.js';
import { materialOf, sameRoom, stale, writer as whoWrote } from './summary.js';
import { createWriter } from './writer.js';
import { AI_MARK, MAX, cleanEntry, commandsOf, createStore, dayName, explained, markdown, merge, unknownIn } from './store.js';
import { datesOf, knowledgeOf, roomId, roomsOf } from './rooms.js';
import { aiMark, commandFold, guessed, headline, knowledgeParts, morph, roomItem, section, treeParts, wayOf } from './view.js';
import { placeKey, readThm, treeOf } from './thm.js';

const PHOTO_SIDE = 2560; // px, the longest side that is read: terminal letters are small
const PATIENCE = 150_000; // ms the model gets before the entry goes on without it
const SHARE_LIMIT = 100_000; // characters; more is shared without the notes
const TABS = { rooms: 'Paths', commands: 'Befehle', knowledge: 'Wissen' };

const emptyDraft = () => ({ room: '', notes: '', photos: 0, fromPhoto: false, fixed: [], typing: false });
const mark = () => h('span', { class: 'lb-ai' }, AI_MARK);
const card = (cls, ...children) => h('div', { class: `tr-card ${cls}` }, ...children);
const action = (label, onclick, cls = 'tr-quiet', more = {}) => h('button', { type: 'button', class: cls, onclick, ...more }, label);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * `app` is what the chat lends: bridge (translate/bridge.js, for reading photos),
 * pc (backend.pc, the way to the PC, or null),
 * ask(system, text, signal) → the model's words, quiet ({ask, free()}: the same
 * for work nobody waits for, or nothing), ready(), group(), online(),
 * copy(text), share(text) or null, onOpen(), onClose(), notice(), placed() and
 * burst() (a flash of the light).
 */
export function createLogbook(app) {
  let store = null;
  let root = null;
  let screen;
  let tabs;
  let view = { name: 'rooms' };
  const folded = new Map(); // which parts are open: they stay so
  const scrolls = {}; // where each list was left
  let draft = null; // the new entry: room, notes, what the photos gave
  let running = null; // AbortController of the model sorting an entry
  let reading = null; // AbortController of the photo being read
  let prepared = null; // the last preview, kept while nothing before it changes
  let query = ''; // the search among the commands
  let pcSheet = null; // the open sheet about the PC: {el, fill}

  // One for the screen and the sync: it is there also before the first opening.
  function theStore() {
    if (!store) {
      store = createStore(globalThis.localStorage);
      store.watch(() => {
        pc.changed();
        summaries?.kick();
      });
    }
    return store;
  }
  const allowed = () => ['teen', 'adult'].includes(app.group());
  const pc = createPcSync({ link: app.pc, store: theStore, allowed, onData: fromPc, onState: pcState, onAgreed: () => summaries?.kick() });
  // The summaries of what the PC saw and of finished rooms (writer.js).
  const summaries = app.quiet ? createWriter({
    store: theStore,
    ask: (system, text, signal) => app.quiet.ask(system, text, signal),
    free: () => app.quiet.free() && !running && !reading,
    online: () => app.online(),
    allowed,
    fetch: (keys) => pc.fetch(keys),
    onState: () => fromPc(),
  }) : null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') summaries?.stop();
    else summaries?.kick(2000);
  });

  // What came from the PC is shown, but never under the fingers.
  function fromPc() {
    if (!root || root.hidden || !['rooms', 'commands', 'knowledge', 'room'].includes(view.name)) return;
    if (root.querySelector('dialog[open]') || screen.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    render();
  }

  function pcState(message) {
    if (!root || root.hidden) return;
    screen.querySelector('.lb-sync')?.replaceWith(syncLine());
    if (pcSheet?.el.open) pcSheet.fill(message);
  }

  const when = (time) => `${dayName(time) === 'Heute' ? '' : `${dayName(time)}, `}${new Date(time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;

  // Under the title, only once paired: when, or that something is in the way.
  function syncLine() {
    const { paired, last, error } = pc.state();
    if (!paired) return h('span', { class: 'lb-sync', hidden: true });
    const text = error
      ? `Kein Abgleich mit dem PC${last ? ` seit ${when(last)}` : ''} · Warum?`
      : last ? `Mit dem PC abgeglichen: ${when(last)}` : 'Mit dem PC noch nicht abgeglichen';
    return h('button', { type: 'button', class: `lb-sync${error ? ' lb-trouble' : ''}`, onclick: pairSheet }, text);
  }

  function pairSheet() {
    let code = '';
    let address = '';
    let typeAddress = false;
    sheet('Handy und PC', (body, close) => {
      const fill = () => {
        const { paired, pairing, name, last, error, busy } = pc.state();
        if (paired) {
          body.replaceChildren(...[
            h('p', { class: 'lb-what' }, `Verbunden mit ${name}.`),
            h('p', {}, last ? `Zuletzt abgeglichen: ${when(last)}` : 'Noch nicht abgeglichen.'),
            error && h('p', { class: 'lb-error', role: 'status' }, error),
            h('p', { class: 'lb-hint' }, 'Von selbst, solange beide im selben WLAN sind und das Logbuch am PC offen ist.'),
            summaries && h('p', { class: 'lb-hint' }, `Die KI fasst auch zusammen, was am PC entstanden ist.${sends()}`),
            action(busy ? 'Gleiche ab …' : 'Jetzt abgleichen', () => { pc.now(); fill(); }, 'tr-primary', { disabled: busy, 'data-do': 'sync' }),
            action('Trennen', () => {
              close();
              confirmSheet('Vom PC trennen?', 'Beide behalten ihre Einträge. Wähle auch am PC „Trennen“.', 'Trennen', () => { pc.forget(); render(); });
            }, 'tr-quiet tr-danger', { 'data-do': 'forget' }),
          ].filter(Boolean));
          return;
        }
        const codeField = h('input', { class: 'tr-field lb-code', maxlength: '20', placeholder: 'XXXX-XXXX-XXXX', 'aria-label': 'Code vom PC', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go' });
        codeField.value = code;
        codeField.addEventListener('input', () => { code = codeField.value; });
        const addressField = h('input', { class: 'tr-field', maxlength: '21', placeholder: 'Adresse vom PC, z. B. 192.168.1.20', 'aria-label': 'Adresse vom PC', autocomplete: 'off', inputmode: 'decimal', enterkeyhint: 'go' });
        addressField.value = address;
        addressField.addEventListener('input', () => { address = addressField.value.replace(/,/g, '.'); });
        const go = () => {
          if (!code.trim()) return notice('Tippe den Code vom PC ein.');
          pc.pair(code, typeAddress ? address.trim() : '');
          fill();
        };
        for (const field of [codeField, addressField]) field.addEventListener('keydown', (event) => { if (event.key === 'Enter') go(); });
        body.replaceChildren(...[
          h('p', { class: 'lb-hint' }, 'Am PC: Logbuch öffnen und „Handy verbinden“ wählen. Dann den Code hier eintippen. Beide im selben WLAN.'),
          summaries && h('p', { class: 'lb-hint' }, `Danach fasst die KI auch zusammen, was am PC entsteht.${sends()}`),
          codeField,
          typeAddress ? addressField : action('PC-Adresse eintippen', () => { typeAddress = true; fill(); }, 'lb-link', { 'data-do': 'address' }),
          error && h('p', { class: 'lb-error', role: 'status' }, error),
          action(pairing ? 'Suche den PC …' : 'Verbinden', go, 'tr-primary', { disabled: pairing, 'data-do': 'connect' }),
        ].filter(Boolean));
      };
      pcSheet = {
        el: body.closest('dialog'),
        fill(message) {
          if (message?.ok === false && message.code === 'notfound') typeAddress = true;
          // (Not anew while the code is being typed.)
          if (!message && !pc.state().paired && body.contains(document.activeElement)) return;
          fill();
        },
      };
      fill();
    });
  }

  function build() {
    theStore();
    draft = { ...emptyDraft(), ...store.draft() };
    root = h('div', { class: 'tr lb night', hidden: true, role: 'dialog', 'aria-label': 'Logbuch' });
    screen = h('div', { class: 'tr-screen lb-screen' });
    tabs = h('nav', { class: 'tr-tabs lb-tabs', 'aria-label': 'Teile des Logbuchs' },
      h('i', { 'aria-hidden': 'true' }),
      [['rooms', 'house'], ['commands', 'keys'], ['knowledge', 'cap']].map(([name, glyph]) => (
        h('button', { type: 'button', 'data-tab': name, onclick: () => go({ name }) }, icon(glyph, 24), h('span', {}, TABS[name])))));
    root.append(screen, tabs);
    document.body.append(root);
  }

  // ------------------------------------------------------- words and sheets

  let toast = null;
  let toastTimer = 0;
  function notice(text) {
    toast?.remove();
    clearTimeout(toastTimer);
    const mine = h('div', { class: 'tr-notice', role: 'status' }, text);
    toast = mine;
    const open = [...root.querySelectorAll('dialog[open]')].pop();
    if (open) open.querySelector('h2').after(mine);
    else root.append(mine);
    enter(mine, { y: 12 });
    toastTimer = setTimeout(() => mine.remove(), Math.min(9000, 2500 + text.length * 55));
  }

  /** A sheet from below (a <dialog>, so that Android's back button closes it); it can be wiped away. */
  function sheet(title, fill, { cls = '' } = {}) {
    const body = h('div', { class: 'tr-sheet-body' });
    const el = h('dialog', { class: `tr-sheet lb-sheet ${cls}`.trim(), 'aria-label': title },
      h('div', { class: 'tr-grab' }), h('h2', {}, title), body);
    el.addEventListener('click', (event) => {
      if (event.target === el && event.clientY < el.getBoundingClientRect().top) el.close();
    });
    el.addEventListener('close', () => setTimeout(() => el.remove(), still(root) ? 0 : 360));
    root.querySelectorAll('dialog:not([open])').forEach((old) => old.remove());
    swipeClose(el, () => el.close());
    root.append(el);
    fill(body, () => el.close());
    el.tabIndex = -1;
    el.showModal();
    return el;
  }
  const closeSheets = () => root.querySelectorAll('dialog[open]').forEach((el) => el.close());

  function menu(title, entries) {
    sheet(title, (body, close) => {
      body.append(...entries.filter(Boolean).map(([label, run, cls = 'tr-quiet', more]) => action(label, () => { close(); run(); }, cls, more)));
    });
  }

  function confirmSheet(title, text, yes, run) {
    sheet(title, (body, close) => {
      body.append(h('p', { class: 'lb-hint' }, text),
        action(yes, () => { close(); run(); }, 'tr-primary lb-destroy'), action('Abbrechen', close));
    });
  }

  function copy(text) {
    app.copy(text);
    notice('Kopiert. Du kannst es jetzt einfügen, zum Beispiel in eine Notiz.');
  }

  // The rooms as they are shown, and the names they go by.
  const roomList = () => roomsOf(store.entries(), { finished: store.rooms(), names: store.names(), places: store.places() });
  const shownNames = () => {
    const names = new Map(roomList().map((room) => [room.key, room.name]));
    return (name) => names.get(roomId(name)) ?? name;
  };

  // Copy and share, as Markdown.
  const exports = (entries, what, cards = []) => {
    const name = shownNames();
    const named = entries.map((entry) => ({ ...entry, room: name(entry.room) }));
    const rooms = store.rooms().filter((room) => entries.some((entry) => sameRoom(entry.room, room.room))).map((room) => ({ ...room, room: name(room.room) }));
    let text = markdown(named, { cards, rooms });
    if (text.length > SHARE_LIMIT) text = markdown(named, { notes: false, cards, rooms });
    return [
      [`${what} als Text kopieren`, () => copy(markdown(named, { cards, rooms }))],
      app.share && [`${what} teilen`, () => app.share(text)],
    ];
  };

  const header = (title, { more = null, leave = back, label = 'Zurück' } = {}) => h('header', { class: 'tr-head' },
    iconButton('back', label, () => leave()),
    h('b', {}, title),
    h('div', {}, more && iconButton('dots', 'Mehr', more)));

  const title = (name, ...about) => h('div', { class: 'tr-title' }, headline(name), about.some(Boolean) && h('p', {}, ...about.filter(Boolean)));

  // --------------------------------------------------------------- the views

  const listed = () => Object.hasOwn(TABS, view.name);

  function go(next) {
    const scroll = screen.querySelector('.tr-scroll');
    if (scroll && listed()) scrolls[view.name] = scroll.scrollTop;
    view = next;
    render(true);
  }

  // A room opens out of where it was tapped.
  function openRoom(key, from, tapped) {
    const box = tapped?.getBoundingClientRect();
    go({ name: 'room', key, from });
    morph(box, screen.querySelector('.lb-sec'), root);
  }

  function render(fresh = false) {
    if (!root || root.hidden) return;
    const scrolled = fresh ? (listed() ? scrolls[view.name] ?? 0 : 0) : screen.querySelector('.tr-scroll')?.scrollTop ?? 0;
    screen.replaceChildren(...({
      rooms: drawRooms, commands: drawCommands, knowledge: drawKnowledge,
      room: drawRoom, new: drawNew, busy: drawBusy, preview: drawPreview,
    })[view.name]().filter(Boolean));
    root.dataset.view = view.name;
    tabs.hidden = !listed();
    if (!tabs.hidden) {
      tabs.dataset.on = view.name;
      for (const button of tabs.querySelectorAll('button')) button.setAttribute('aria-current', String(button.dataset.tab === view.name));
    }
    const scroll = screen.querySelector('.tr-scroll');
    if (scroll) scroll.scrollTop = scrolled;
    // Only the first few come in: the rest is below the screen anyway.
    if (fresh && scroll) [...scroll.children].slice(0, 6).forEach((part, i) => enter(part, { y: 18, delay: i * 35, time: 300 }));
    app.placed?.();
  }

  // ------------------------------------------------------------------ rooms

  // Said before something is deleted that the PC has too.
  const alsoThere = () => (pc.state().paired ? ' Beim nächsten Abgleich auch am PC.' : '');

  function drawRooms() {
    const entries = store.entries();
    const cards = store.cards();
    const rooms = roomList();
    const places = store.places();
    const commands = commandsOf(entries).length;
    const some = entries.length + cards.length > 0;
    // (Put together when the menu opens: a pairing may have come meanwhile.)
    const items = () => [
      ...(some ? exports(entries, 'Alles', cards) : []),
      app.pc && [pc.state().paired ? 'PC-Verbindung' : 'Mit dem PC verbinden', pairSheet],
      some && ['Alle Einträge löschen', () => confirmSheet('Alles löschen?', `Das ganze Logbuch wird gelöscht. Das lässt sich nicht zurückholen.${alsoThere()}`, 'Alles löschen', () => {
        const result = store.removeAll();
        if (!result.ok) notice(result.error);
        render(true);
      }), 'tr-quiet tr-danger'],
    ].filter(Boolean);
    return [
      header('', {
        leave: close,
        label: 'Schließen',
        more: some || app.pc ? () => menu('Logbuch', items()) : null,
      }),
      title('Logbuch', rooms.length
        ? `${count(rooms.length, 'Room', 'Rooms')}, ${count(commands, 'Befehl', 'Befehle')}`
        : 'Was du in welchem Room gelernt hast.'),
      app.pc && syncLine(),
      h('div', { class: 'tr-scroll' },
        // Path, under it its modules, under each the rooms.
        treeParts(treeOf(rooms, places), {
          state: folded,
          rooms: (list, flat) => h('div', { class: 'lb-rooms' }, list.map((room, i) => roomItem(room, {
            done: Boolean(store.room(room.stored)?.done),
            hero: flat && i === 0,
            onclick: (event) => openRoom(room.key, 'rooms', event.currentTarget),
          }))),
        }),
        !entries.length && card('lb-empty',
          h('p', {}, 'Nach einem Room: Fotografiere am PC das Terminal oder die Aufgabe. Das Logbuch findet die Befehle und erklärt sie.'),
          h('p', { class: 'lb-hint' }, privacy()))),
      h('div', { class: 'lb-foot' }, h('button', { type: 'button', class: 'tr-primary', 'data-do': 'new', onclick: startNew }, icon('plus', 20), 'Neuer Eintrag')),
    ];
  }

  // Said only where it is true.
  const privacy = () => (app.online()
    ? `Gespeichert ${pc.state().paired ? 'auf deinem Handy und deinem PC' : 'nur hier'}. Zum Sortieren und Zusammenfassen geht der Text an dein Online-Modell.`
    : pc.state().paired ? 'Alles bleibt auf deinem Handy und deinem PC.' : `Alles bleibt auf dem ${app.bridge.available ? 'Handy' : 'Gerät'}.`);

  // --------------------------------------------------------------- commands

  function commandRow(command) {
    return h('button', { type: 'button', class: 'tr-row lb-command', onclick: () => commandSheet(command) },
      h('span', {},
        h('code', {}, command.name),
        h('small', {}, command.what || 'Noch keine Erklärung.'),
        command.byAi && mark()),
      icon('right', 18));
  }

  function commandSheet(command) {
    const name = shownNames();
    sheet(command.name, (body, close) => {
      body.append(...[
        h('p', { class: 'lb-what' }, command.what || 'Noch keine Erklärung.'),
        command.byAi && h('p', {}, mark()),
        command.flags.length > 0 && h('h4', {}, 'Optionen aus deinen Einträgen'),
        command.flags.length > 0 && card('lb-flags', command.flags.map(({ flag, meaning, ai }) => h('div', {},
          h('code', {}, flag), h('span', {}, meaning || 'Noch keine Erklärung.', ai && mark())))),
        command.examples.length > 0 && h('h4', {}, 'So stand es bei dir'),
        ...command.examples.map((example) => h('button', { type: 'button', class: 'lb-example', 'aria-label': `Kopieren: ${example}`, onclick: () => copy(example) },
          h('code', {}, example), icon('copy', 18))),
        command.rooms?.length > 0 && h('h4', {}, 'Aus diesen Rooms'),
        command.rooms?.length > 0 && h('div', { class: 'tr-chips' }, command.rooms.map((room) => action(name(room.room), () => {
          close();
          go({ name: 'room', key: roomId(room.room), from: 'commands' });
        }, null))),
      ].filter(Boolean));
    }, { cls: 'lb-command-sheet' });
  }

  function drawCommands() {
    const all = commandsOf(store.entries());
    const name = shownNames();
    const list = h('div', { class: 'tr-scroll' });
    const search = h('input', { class: 'tr-field lb-search', type: 'search', placeholder: 'Suchen: nmap, Ports, Rechte …', 'aria-label': 'Befehle durchsuchen', autocomplete: 'off', enterkeyhint: 'search' });
    search.value = query;
    const fill = () => {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const found = all.filter((command) => {
        const hay = [command.name, command.what, ...command.flags.flatMap((each) => [each.flag, each.meaning]), ...command.rooms.map((room) => name(room.room))]
          .join(' ').toLowerCase();
        return words.every((word) => hay.includes(word));
      });
      list.replaceChildren(...GROUPS.flatMap(([id, name]) => {
        const group = found.filter((command) => command.group === id);
        return group.length ? [h('h4', {}, name), card('lb-group', group.map(commandRow))] : [];
      }));
      if (!found.length) {
        list.append(card('lb-empty', h('p', {}, all.length ? 'Dazu habe ich nichts.' : 'Noch keine Befehle. Sie kommen aus deinen Einträgen.')));
      }
    };
    search.addEventListener('input', () => {
      query = search.value;
      fill();
      list.scrollTop = 0;
    });
    fill();
    return [
      header('', { leave: back }),
      title('Befehle', all.length ? `${all.length} verschiedene. Tippe einen an.` : ''),
      all.length > 0 && h('div', { class: 'lb-searchbar' }, search),
      list,
    ];
  }

  // -------------------------------------------------------------- knowledge

  const conceptCard = (concept, onclick) => h('button', { class: 'tr-card lb-concept', type: 'button', onclick },
    h('b', {}, concept.title),
    h('span', {}, concept.text));

  // A card written on the PC can be changed here too.
  function cardSheet(one) {
    sheet('Karte', (body, close) => {
      const name = h('input', { class: 'tr-field', maxlength: '80', 'aria-label': 'Begriff', autocomplete: 'off' });
      name.value = one.title;
      const words = h('textarea', { class: 'tr-field lb-learned-field', maxlength: '20000', 'aria-label': 'Erklärung' });
      words.value = one.text;
      body.append(name, words,
        action('Speichern', () => {
          const result = store.updateCard(one.id, { title: name.value, text: words.value });
          if (!result.ok) return notice(result.error);
          close();
          render();
        }, 'tr-primary'),
        action('Karte löschen', () => {
          close();
          confirmSheet('Karte löschen?', `${one.title || 'Diese Karte'} wird gelöscht.${alsoThere()}`, 'Löschen', () => {
            const result = store.removeCard(one.id);
            if (!result.ok) notice(result.error);
            render();
          });
        }, 'tr-quiet tr-danger'));
    });
  }

  // Looked up across all rooms, room by room.
  function drawKnowledge() {
    const cards = store.cards();
    const rooms = roomList().map((room) => ({ room, know: knowledgeOf(room.entries, store.room(room.stored)?.sum) }))
      .map((each) => ({ ...each, size: sizeOf(each.know) })).filter((each) => each.size);
    return [
      header('', { leave: back }),
      title('Wissen', 'Was du weißt, Room für Room.'),
      h('div', { class: 'tr-scroll' },
        cards.length > 0 && section({ state: folded, key: 'know|cards', title: 'Eigene Karten', count: cards.length, open: true },
          cards.map((one) => conceptCard({ title: one.title || 'Ohne Titel', text: one.text }, () => cardSheet(one)))),
        rooms.map(({ room, know, size }, i) => section({ state: folded, key: `know|${room.key}`, title: room.name, count: size, open: i === 0 },
          knowledgeParts(know),
          action('Zum Room', (event) => openRoom(room.key, 'knowledge', event.currentTarget), 'lb-link', { 'data-do': 'room' }))),
        !rooms.length && !cards.length && card('lb-empty', h('p', {}, 'Noch keine Karten. Die KI schreibt sie aus dem Text deiner Einträge.'))),
    ];
  }

  const sizeOf = (know) => know.own.length + know.ai.length + know.concepts.length + know.aiConcepts.length;

  // ------------------------------------------------------------------- a room

  // A closed part for something long: one's notes. It stays as it was left.
  function rawNotes(room, entry) {
    const key = `${room.key}|notes|${entry.id}`;
    const summary = h('summary', {}, room.entries.length > 1 ? `Meine Notizen · ${dayName(entry.date)}` : 'Meine Notizen');
    const el = h('details', { class: 'lb-raw', open: folded.get(key) ?? false }, summary, h('pre', {}, entry.raw));
    summary.addEventListener('click', () => folded.set(key, !el.open));
    return el;
  }

  function dropEntry(entry, name) {
    confirmSheet('Eintrag löschen?', `„${name}“ vom ${dayName(entry.date)} wird gelöscht.${alsoThere()}`, 'Löschen', () => {
      const result = store.remove(entry.id);
      if (!result.ok) return notice(result.error);
      render(); // (with its last entry the room goes, and the list is shown)
    });
  }

  // Editing and deleting is by day; the days are no structure of their own.
  function daysSheet(room) {
    sheet('Einträge nach Tagen', (body, close) => {
      body.append(...room.entries.map((entry) => h('div', { class: 'lb-day' },
        h('h4', {}, dayName(entry.date)),
        h('div', {},
          action('Bearbeiten', () => { close(); edit(entry, room.name); }, 'tr-quiet', { 'data-do': 'edit' }),
          action('Löschen', () => { close(); dropEntry(entry, room.name); }, 'tr-quiet tr-danger', { 'data-do': 'drop' })))));
    });
  }

  function roomMenu(room) {
    const done = Boolean(store.room(room.stored)?.done);
    const only = room.entries.length === 1 && room.entries[0];
    menu(room.name, [
      [done ? 'Room wieder öffnen' : 'Room abgeschlossen', () => finish(room.stored, !done), 'tr-quiet', { 'data-do': 'finish' }],
      only ? ['Bearbeiten', () => edit(only, room.name), 'tr-quiet', { 'data-do': 'edit' }] : ['Einträge nach Tagen', () => daysSheet(room), 'tr-quiet', { 'data-do': 'days' }],
      ...exports(room.entries, 'Room'),
      only && ['Eintrag löschen', () => dropEntry(only, room.name), 'tr-quiet tr-danger'],
    ]);
  }

  function drawRoom() {
    const room = roomList().find((each) => each.key === view.key);
    if (!room) {
      view = { name: 'rooms' };
      return drawRooms();
    }
    const record = store.room(room.stored);
    const know = knowledgeOf(room.entries, record?.sum);
    const size = sizeOf(know);
    const notes = [...room.entries].reverse().filter((entry) => entry.raw).map((entry) => rawNotes(room, entry));
    const commands = commandsOf(room.entries);
    const waiting = summaries && !know.ai.length && room.entries.some((entry) => entry.of && !entry.auto);
    const part = (id, name, more, ...body) => section({ state: folded, key: `${room.key}|${id}`, id, title: name, ...more }, ...body);
    return [
      header('', { more: () => roomMenu(room) }),
      title(room.name, h('span', {}, datesOf(room)), record?.done && h('span', { class: 'lb-done' }, icon('check', 14), 'Abgeschlossen')),
      h('div', { class: 'tr-scroll' },
        wayOf(store.places()[placeKey(room.stored)], store.places()),
        contentPart(room, record, part),
        part('know', 'Wissen', { count: size },
          knowledgeParts(know, notes),
          !size && !notes.length && h('p', { class: 'lb-hint' }, 'Noch nichts notiert.'),
          waiting && h('p', { class: 'lb-hint' }, `Den Text vom PC fasst die KI zusammen, sobald sie frei ist.${sends()}`),
          action('Notiz schreiben', () => edit(room.entries[0], room.name, true), 'lb-link', { 'data-do': 'note' })),
        commands.length > 0 && part('commands', 'Befehle', { count: commands.length },
          h('div', { class: 'lb-cmds' }, commands.map((command) => commandFold({ state: folded, key: `${room.key}|${command.name}`, command, copy }))),
          guessed(commands))),
    ];
  }

  // ------------------------------------------------------------ finished rooms

  // Said wherever a summary is asked for or shown.
  const sends = () => (app.online() ? ' Dafür geht der gelesene Text (nie die Bilder) an dein Online-Modell.' : '');

  function finish(name, over) {
    const result = store.finish(name, over);
    if (!result.ok) return notice(result.error);
    if (over) summaries?.retry(name);
    render();
    if (over) {
      app.burst?.();
      notice(`Abgeschlossen. Die KI fasst den Room zusammen.${sends()}`);
    }
  }

  // „Inhalt“: what the room was about, or honestly that nothing says so yet.
  function contentPart(room, record, part) {
    const name = room.stored;
    const values = store.outgoing().records.filter((each) => !each.d && each.k.startsWith('e|') && sameRoom(each.v.room, name)).map((each) => each.v);
    const due = stale(record, materialOf(values));
    const sum = record?.sum;
    const done = Boolean(record?.done);
    const state = summaries?.state(name);
    // (Text that only the PC has must come from there first.)
    const away = values.some((each) => each.of) && (!pc.state().paired || pc.state().error);
    const status = !due ? ''
      : state === 'writing' ? 'Die KI schreibt gerade …'
        : state === 'failed' ? 'Die KI hat nicht geantwortet. Ich versuche es später noch einmal.'
          : away ? 'Wird geschrieben, sobald der PC erreichbar ist: Dort liegt ein Teil des Textes.'
            : `Wird geschrieben, sobald die KI frei ist. Die App muss dafür offen sein.`;
    const some = Boolean(sum && (sum.about || sum.learned.length));
    return part('content', 'Inhalt', { open: true, cls: `lb-sum${due && state === 'writing' ? ' lb-working' : ''}` },
      status && h('p', { class: 'lb-hint', role: 'status' }, status),
      sum?.about && h('p', { class: 'lb-about' }, sum.about),
      some && !sum.about && h('p', { class: 'lb-hint' }, 'Das Gelernte steht unter „Wissen“.'),
      sum && !some && !due && h('p', { class: 'lb-hint' }, 'Dafür steht noch zu wenig da.'),
      !sum && !done && h('p', { class: 'lb-hint' }, 'Noch keine Zusammenfassung. Sie entsteht, wenn du den Room abschließt.'),
      some && aiMark(whoWrote(sum.by)),
      some && sum.left > 0 && h('p', { class: 'lb-hint' }, `Der Room ist lang: Etwa ${sum.left} % des Textes wurden nicht gelesen.`),
      summaries && sends() && h('p', { class: 'lb-hint' }, sends().trim()),
      !done && action('Room abgeschlossen', () => finish(name, true), 'tr-primary', { 'data-do': 'finish' }),
      summaries && done && !due && action('Neu schreiben', () => finish(name, true), 'lb-link', { 'data-do': 'rewrite' }));
  }

  // ------------------------------------------------------------- new entry

  function keepDraft() {
    store.keepDraft(draft.room || draft.notes ? { ...draft, notes: draft.notes.slice(0, MAX.raw) } : null);
  }

  function startNew() {
    prepared = null;
    go({ name: 'new' });
  }

  function discard() {
    reading?.abort();
    draft = emptyDraft();
    prepared = null;
    store.keepDraft(null);
  }

  function drawNew() {
    const camera = app.bridge.available;
    const foot = h('div', { class: 'lb-foot' });
    const file = h('input', { type: 'file', accept: 'image/*', class: 'tr-file', hidden: true, 'data-pick': 'logbook' });
    file.addEventListener('change', () => {
      const [chosen] = file.files;
      file.value = '';
      if (chosen) readPhoto(chosen);
    });
    const shoot = (label, cls) => h('button', { type: 'button', class: cls, 'data-do': 'photo', disabled: Boolean(reading), onclick: () => file.click() }, icon('cam', 20), label);
    const next = () => h('button', { type: 'button', class: 'tr-primary', 'data-do': 'next', disabled: Boolean(reading), onclick: proceed }, 'Weiter');
    const fillFoot = () => {
      const some = Boolean(draft.notes.trim());
      foot.classList.toggle('lb-pair', camera && some);
      foot.replaceChildren(...(!camera ? [next()] : some ? [shoot('Noch ein Foto', 'tr-quiet'), next()] : [shoot('Foto vom Bildschirm', 'tr-primary')]));
    };

    const room = h('input', { class: 'tr-field lb-roomname', maxlength: String(MAX.room), placeholder: 'Name des Rooms (vom Foto erkannt)', 'aria-label': 'Name des Rooms', autocomplete: 'off', enterkeyhint: 'done' });
    room.value = draft.room;
    room.addEventListener('input', () => { draft.room = room.value; keepDraft(); });
    const notes = h('textarea', { class: 'tr-field lb-notes', maxlength: String(MAX.raw), 'aria-label': 'Text, Befehle oder Stichworte', placeholder: 'Text, Befehle oder ein paar Worte', spellcheck: 'false', autocapitalize: 'off' });
    notes.value = draft.notes;
    notes.addEventListener('input', () => {
      const had = Boolean(draft.notes.trim());
      draft.notes = notes.value;
      if (!draft.notes.trim()) Object.assign(draft, { photos: 0, fromPhoto: false, fixed: [] });
      keepDraft();
      if (had !== Boolean(draft.notes.trim())) fillFoot();
    });
    fillFoot();
    const written = !camera || draft.typing || draft.notes;
    return [
      header('', { leave: back }),
      title('Neuer Eintrag', camera ? 'Fotografiere Terminal oder Aufgabe am PC. Mehrere Fotos gehen nacheinander.' : 'Füge Text ein oder schreib ein paar Worte.'),
      h('div', { class: 'tr-scroll' },
        room,
        reading && card('lb-note', h('p', { role: 'status' }, 'Lese den Text …')),
        draft.photos > 0 && card('lb-note', h('b', {}, `${count(draft.photos, 'Foto', 'Fotos')} gelesen`), h('p', { class: 'lb-hint' }, 'Vergleich den Text kurz mit dem Bildschirm.'), repaired(draft.fixed)),
        written ? notes : action('Lieber tippen oder einfügen', () => {
          draft.typing = true;
          render();
          screen.querySelector('.lb-notes').focus();
        }, 'lb-link', { 'data-do': 'type' }),
        camera && !draft.photos && !written && h('p', { class: 'lb-hint' }, 'Nah heran und gerade halten. Die Schrift liest Googles Texterkennung auf dem Handy; das Foto wird nicht hochgeladen und nicht gespeichert, Google bekommt aber Nutzungsdaten.'),
        camera && file,
        (draft.room || draft.notes) && action('Verwerfen', () => confirmSheet('Entwurf verwerfen?', 'Der angefangene Eintrag wird gelöscht.', 'Verwerfen', () => {
          discard();
          go({ name: 'rooms' });
        }), 'lb-link lb-drop')),
      foot,
    ];
  }

  // What was repaired in the photos' text, so that nothing changes unseen.
  const repaired = (fixed) => fixed.length > 0 && h('div', { class: 'lb-fixed' },
    h('span', {}, 'Lesefehler verbessert:'),
    fixed.map(({ from, to }) => h('span', { class: 'lb-fix' }, h('code', {}, from), ' → ', h('code', {}, to))));

  async function jpegOf(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  // The phone's own text recognition reads it; the picture itself is not kept.
  async function readPhoto(file) {
    const control = new AbortController();
    reading = control;
    render();
    const timer = setTimeout(() => control.abort('slow'), 40_000);
    try {
      const image = await jpegOf(file);
      const scanned = await app.bridge.scan(image, { signal: control.signal });
      const found = linesFrom(scanned);
      if (!found.trim()) throw new Error('Auf dem Foto habe ich keinen Text gefunden. Geh näher heran und halte das Handy gerade.');
      // Path, Module and Room, where the screen shows them.
      const seen = readThm(found, boxesOf(scanned));
      if (seen.overview) {
        // The overview of a path is learned from; it is no entry.
        const { overview } = seen;
        const learned = store.learn({ overview });
        reading = null;
        if (view.name === 'new') render();
        return notice(learned.ok ? `Path gelernt: ${overview.path || 'Module'} · ${count(overview.modules.length, 'Module', 'Modules')}` : learned.error);
      }
      const shown = seen.crumbs[0]?.room || (seen.address && (store.places()[placeKey(seen.address)]?.room || seen.address)) || seen.header;
      if (shown && !draft.room.trim()) draft.room = shown;
      else if (shown && roomId(shown) !== roomId(draft.room)) notice(`Dieses Foto zeigt den Room „${shown}“.`);
      draft.seen = [...(draft.seen ?? []), ...seen.crumbs].slice(-10);
      const { text, fixed } = repair(found);
      const room = MAX.raw - draft.notes.length - 2;
      if (room <= 0) throw new Error('Der Eintrag ist voll. Speichere ihn und fang einen neuen an.');
      draft.notes = [draft.notes.trimEnd(), text.slice(0, room)].filter(Boolean).join('\n\n');
      draft.photos += 1;
      draft.fromPhoto = true;
      draft.fixed = [...draft.fixed, ...fixed.filter((each) => !draft.fixed.some((old) => old.from === each.from && old.to === each.to))].slice(-20);
      keepDraft();
      reading = null;
      if (view.name === 'new') render();
      const lines = text.split('\n').length;
      notice(`Foto ${draft.photos}: ${count(lines, 'Zeile', 'Zeilen')} gelesen.`);
    } catch (error) {
      if (reading !== control) return;
      reading = null;
      if (view.name === 'new') render();
      if (control.signal.aborted && control.signal.reason !== 'slow') return;
      notice(control.signal.aborted ? 'Das Lesen dauert zu lange. Versuche es noch einmal.' : error.message || 'Das Foto ließ sich nicht lesen.');
    }
  }

  // ------------------------------------------------------- sort and preview

  // The preview's parts from a text, the commands found without any model.
  const previewOf = (more) => ({
    learned: '', own: new Set(), aiPoints: new Set(), commands: [], concepts: [], removed: new Set(), note: '', editing: '', ...more,
  });

  async function proceed() {
    if (!draft.room.trim()) {
      notice('Wie heißt der Room?');
      screen.querySelector('.lb-roomname')?.focus();
      return;
    }
    const notes = draft.notes.trim();
    if (!notes) return notice('Da ist noch kein Text.');
    if (inCrisis(notes)) sheet('Für dich', (body, close) => body.append(h('p', { class: 'lb-help' }, helpFor(app.group(), notes)), action('Schließen', close, 'tr-primary')));
    const key = `${draft.room}\n${notes}`;
    if (prepared?.key === key) return go({ name: 'preview', result: prepared.result });
    const commands = findCommands(notes);
    const result = previewOf({ room: draft.room.trim(), raw: notes, commands, fromPhoto: draft.fromPhoto, fixed: draft.fixed, seen: draft.seen ?? [] });
    // (Only an answered preview is kept: after a failure "Weiter" tries again.)
    const show = (note, answered = false) => {
      result.note = note;
      prepared = answered ? { key, result } : null;
      go({ name: 'preview', result });
    };
    const without = 'Room, Text und Befehle kannst du trotzdem speichern.';
    if (!app.ready()) return show(`Die KI ist gerade nicht bereit. ${without}`);
    const control = new AbortController();
    running = control;
    const skip = () => {
      running = null;
      control.abort();
      show(`Ohne KI sortiert. ${without}`);
    };
    go({ name: 'busy', found: commands.length, skip });
    const timer = setTimeout(() => {
      if (running !== control) return;
      running = null;
      control.abort();
      show(`Die KI braucht zu lange. ${without}`);
    }, PATIENCE);
    try {
      const answer = await analyze(app.ask, { room: result.room, notes, unknown: unknownIn(commands), signal: control.signal });
      if (running !== control) return;
      running = null;
      for (const command of commands) {
        command.ai = answer.explained[command.name] ?? '';
        command.aiFlags = Object.fromEntries(command.flags.map((flag) => [flag, answer.explained[`${command.name} ${flag}`]]).filter(([, meaning]) => meaning));
      }
      result.learned = answer.learned.join('\n');
      result.aiPoints = new Set(answer.learned);
      result.concepts = answer.concepts.map((each) => ({ ...each, ai: true, was: `${each.title}\n${each.text}` }));
      show(!answer.learned.length && !answer.concepts.length
        ? `Die KI hat nichts Brauchbares geschrieben. ${without}`
        : answer.cut ? 'Der Text ist lang: Die KI hat nur den Anfang gelesen. Die Befehle stammen aus allem.' : '', true);
    } catch (error) {
      if (running !== control) return;
      running = null;
      console.error(error);
      show(`Die KI hat gerade nicht geantwortet. ${without}`);
    } finally {
      clearTimeout(timer);
    }
  }

  function drawBusy() {
    return [
      header('', { leave: back }),
      title('Ich sortiere …', `${count(view.found, 'Befehl', 'Befehle')} gefunden.`),
      h('div', { class: 'tr-scroll' }, card('lb-note', h('p', { role: 'status' }, 'Die KI fasst jetzt zusammen. Auf dem Handy kann das eine Minute dauern.'))),
      h('div', { class: 'lb-foot' }, action('Ohne KI weiter', view.skip, 'tr-quiet', { 'data-do': 'skip' })),
    ];
  }

  // `shown`: the name the room goes by. The kept spelling stays unless it is
  // changed here. `note`: straight to what was learned.
  function edit(entry, shown, note = false) {
    go({
      name: 'preview',
      result: previewOf({
        editing: entry.id,
        before: own(entry),
        room: shown,
        shown,
        stored: entry.room,
        from: view.from,
        raw: entry.raw,
        learned: entry.learned.map((each) => each.text).join('\n'),
        aiPoints: new Set(entry.learned.filter((each) => each.ai).map((each) => each.text)),
        commands: entry.commands.map((command) => ({ ...command })),
        concepts: entry.concepts.map((each) => ({ ...each, was: `${each.title}\n${each.text}` })),
      }),
    });
    if (note) screen.querySelector('.lb-learned-field')?.focus();
  }

  // The commands again, after the text they come from was corrected.
  function findAgain(result) {
    const before = new Map(result.commands.map((command) => [command.name, command]));
    result.commands = findCommands(result.raw).filter((command) => !result.removed.has(command.name)).map((command) => {
      const old = before.get(command.name);
      return old ? { ...command, ai: old.ai, own: old.own, aiFlags: old.aiFlags } : command;
    });
  }

  function commandEditor(result, command, redraw) {
    const shown = explained({ aiFlags: {}, ...command });
    const known = shown.group !== 'other';
    const input = !known && h('textarea', { class: 'tr-field lb-explain', rows: '2', maxlength: String(MAX.explanation), 'aria-label': `Was macht ${command.name}?`, placeholder: 'Was macht dieser Befehl?' });
    if (input) {
      input.value = command.ai ?? '';
      input.addEventListener('input', () => { command.ai = input.value; command.own = true; });
    }
    return h('div', { class: 'lb-item', 'data-command': command.name },
      h('div', { class: 'lb-item-head' }, h('code', {}, command.name),
        iconButton('x', `${command.name} entfernen`, () => {
          result.removed.add(command.name);
          result.commands = result.commands.filter((each) => each !== command);
          redraw();
        }, 'lb-remove')),
      known ? h('p', {}, shown.what) : input,
      !known && command.ai && !command.own && mark(),
      shown.flags.map(({ flag, meaning, ai }) => h('p', { class: 'lb-flag' }, h('code', {}, flag), ' ', meaning || 'keine Erklärung', ai && mark())),
      (command.examples ?? []).slice(0, 2).map((example) => h('code', { class: 'lb-line' }, example)));
  }

  function drawPreview() {
    const { result } = view;
    const commands = h('div', { class: 'lb-commands' });
    const open = h('div', { class: 'lb-doubts' });
    const fill = () => {
      const unsure = result.fromPhoto ? doubts(result.raw) : [];
      open.hidden = !unsure.length;
      open.replaceChildren(...(unsure.length ? [h('b', {}, 'Bitte vergleichen'), ...unsure.map(({ line, why }) => h('p', {}, why, h('code', { class: 'lb-line' }, line)))] : []));
      commands.replaceChildren(
        h('h4', {}, `Befehle (${result.commands.length})`),
        result.commands.length
          ? card('lb-items', result.commands.map((command) => commandEditor(result, command, fill)))
          : h('p', { class: 'lb-hint' }, 'Keine Befehle gefunden. Du kannst sie oben in den Text schreiben, jeden auf eine eigene Zeile.'));
    };
    fill();

    const field = (cls, value, label, max, set) => {
      const el = h(cls === 'lb-title' ? 'input' : 'textarea', { class: `tr-field ${cls}`, maxlength: String(max), 'aria-label': label, autocomplete: 'off' });
      el.value = value;
      el.addEventListener('input', () => set(el.value));
      return el;
    };
    const roomname = h('input', { class: 'tr-field lb-roomname', maxlength: String(MAX.room), 'aria-label': 'Name des Rooms', autocomplete: 'off' });
    roomname.value = result.room;
    roomname.addEventListener('input', () => { result.room = roomname.value; });
    const raw = field('lb-notes', result.raw, 'Text der Notizen', MAX.raw, (value) => { result.raw = value; });
    raw.setAttribute('spellcheck', 'false');
    raw.setAttribute('autocapitalize', 'off');
    raw.addEventListener('change', () => { findAgain(result); fill(); });
    const concepts = h('div', { class: 'lb-concepts' });
    const fillConcepts = () => concepts.replaceChildren(...(result.concepts.length ? [
      h('h4', {}, 'Wissen'),
      ...result.concepts.map((concept) => card('lb-item',
        h('div', { class: 'lb-item-head' }, field('lb-title', concept.title, 'Begriff', MAX.title, (value) => { concept.title = value; }),
          iconButton('x', `${concept.title} entfernen`, () => {
            result.concepts = result.concepts.filter((each) => each !== concept);
            fillConcepts();
          }, 'lb-remove')),
        field('lb-card', concept.text, 'Erklärung', MAX.card, (value) => { concept.text = value; }),
        concept.ai && mark())),
    ] : []));
    fillConcepts();

    return [
      header('', { leave: back }),
      title('Prüfen', 'Ändere, was nicht stimmt. Dann speichern.'),
      h('div', { class: 'tr-scroll' },
        result.note && card('lb-note', h('p', { role: 'status' }, result.note)),
        roomname,
        result.fromPhoto && result.fixed?.length > 0 && repaired(result.fixed),
        open,
        commands,
        h('h4', {}, 'Gelernt'),
        field('lb-learned-field', result.learned, 'Gelernt, ein Punkt pro Zeile', 2000, (value) => { result.learned = value; }),
        result.aiPoints.size > 0 ? h('p', {}, mark()) : h('p', { class: 'lb-hint' }, 'Ein Punkt pro Zeile.'),
        concepts,
        h('details', { class: 'tr-card lb-raw' }, h('summary', {}, result.fromPhoto ? 'Gelesener Text' : 'Mein Text'), raw)),
      h('div', { class: 'lb-foot' }, h('button', { type: 'button', class: 'tr-primary', 'data-do': 'save', onclick: () => save(result) }, icon('check', 20), 'Speichern')),
    ];
  }

  function save(result) {
    const active = document.activeElement;
    if (active && root.contains(active)) active.blur(); // (a changed text is read again)
    const entry = {
      room: result.editing && result.room.trim() === result.shown ? result.stored : result.room,
      raw: result.raw,
      learned: result.learned.split('\n').map((line) => line.replace(/^\s*[-*•]\s+/, '').trim()).filter(Boolean)
        .map((text) => ({ text, ai: result.aiPoints.has(text) })),
      commands: result.commands,
      concepts: result.concepts.map((each) => ({ title: each.title, text: each.text, ai: each.ai && `${each.title}\n${each.text}` === each.was })),
    };
    if (!entry.room.trim()) return notice('Wie heißt der Room?');
    // While it was being edited the PC may have changed or deleted it.
    const now = result.editing ? store.get(result.editing) : null;
    const changed = now && own(now) !== result.before;
    let saved;
    if (!result.editing || !now) saved = store.add(entry);
    else saved = store.update(result.editing, changed ? bothOf(now, entry) : { ...entry, commands: keepAdded(entry.commands, now) });
    if (!saved.ok) return notice(saved.error);
    // What the photos or the text showed of Path and Module.
    const seen = readThm(result.raw);
    store.learn({ crumbs: result.seen?.length ? result.seen : seen.crumbs }, entry.room.trim());
    if (!result.editing) discard();
    go(result.editing ? { name: 'room', key: roomId(entry.room), from: result.from } : { name: 'rooms' });
    app.burst?.();
    notice(changed ? 'Gespeichert. Am PC gab es inzwischen Änderungen: Beides steht drin.' : 'Gespeichert.');
  }

  // An entry without what a model may add while it is being edited.
  const own = ({ auto, ...entry }) => JSON.stringify({ ...entry, commands: entry.commands.map(({ ai, aiFlags, ...command }) => command) });

  const keepAdded = (commands, old) => commands.map((command) => {
    const there = old.commands.find((each) => each.name === command.name);
    return there ? { ...command, ai: command.ai || there.ai, aiFlags: { ...there.aiFlags, ...command.aiFlags } } : command;
  });

  function bothOf(theirs, mine) {
    const written = cleanEntry({ ...mine, id: theirs.id });
    const raw = theirs.raw.includes(written.raw) ? theirs.raw : written.raw.includes(theirs.raw) ? written.raw : `${theirs.raw}\n\n${written.raw}`;
    return { ...merge(theirs, { ...written, raw: '' }), room: written.room, raw };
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
    document.body.classList.add('lb-shown');
    render(true);
    pc.shown(true);
  }

  function close() {
    if (!root || root.hidden) return;
    running = null;
    reading?.abort();
    reading = null;
    closeSheets();
    if (view.name === 'busy') view = { name: 'new' };
    root.hidden = true;
    pc.shown(false);
    document.body.classList.remove('lb-shown');
    app.onClose?.();
  }

  /** Android's back button and the arrow: true if something in here went back. */
  function back() {
    if (!root || root.hidden) return false;
    const sheetOpen = root.querySelector('dialog[open]');
    if (sheetOpen) sheetOpen.close();
    else if (view.name === 'rooms') close();
    else if (view.name === 'room') go({ name: view.from ?? 'rooms' });
    else if (view.name === 'preview') {
      go(view.result.editing ? { name: 'room', key: roomId(view.result.stored), from: view.result.from } : { name: 'new' });
    } else if (view.name === 'busy') {
      running?.abort();
      running = null;
      go({ name: 'new' });
    } else {
      reading?.abort();
      go({ name: 'rooms' });
    }
    return true;
  }

  pc.start(); // at the start of the app
  summaries?.kick(3000);

  return { open, close, back, active: () => Boolean(root) && !root.hidden };
}
