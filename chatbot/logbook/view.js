// The parts that look and behave the same on the phone and on the PC: the tree
// of Paths, Modules and Rooms, the room in the list, the big headline, the collapsible sections, a command,
// and what stands under „Wissen“. Everything is put on the screen as text.

import { EASE, enter, h, icon, still } from '../translate/ui.js';
import { AI_MARK } from './store.js';
import { datesOf, roomId } from './rooms.js';
import { moduleNo } from './thm.js';

const all = (parts) => parts.flat(3).filter((part) => part !== null && part !== undefined && part !== false && part !== '');

/** Said once where something in a part comes from a model. */
export const aiMark = (more = '') => h('p', { class: 'lb-said' }, h('span', { class: 'lb-ai' }, AI_MARK), more && h('span', { class: 'lb-hint' }, more));

/** A headline with its last word in flowing colour ("Part 1" goes together). */
export function headline(name) {
  let at = name.lastIndexOf(' ') + 1;
  if (at && name.length - at < 3) at = name.lastIndexOf(' ', at - 2) + 1;
  return h('h1', {}, name.slice(0, at), h('span', { class: 'lb-grad' }, name.slice(at)));
}

// A soft shape for each room, always the same one.
const shapeOf = (key) => [...key].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 4;

/** One room in the list. */
export function roomItem(room, { done = false, hero = false, onclick }) {
  return h('button', { type: 'button', class: `lb-room${hero ? ' lb-hero' : ''}`, 'data-room': room.stored, onclick },
    h('i', { class: `lb-shape lb-s${shapeOf(roomId(room.stored))}${done ? ' lb-finished' : ''}`, 'aria-hidden': 'true' }, h('i'), icon(done ? 'check' : 'house', 22)),
    h('span', { class: 'lb-room-text' },
      h('b', {}, room.name),
      h('small', {}, h('span', {}, datesOf(room)), done ? h('span', { class: 'lb-done' }, 'Abgeschlossen') : h('span', { class: 'lb-going' }, 'Offen'))),
    icon('right', 20));
}

// A part of the tree, open until it is closed; while searching always open.
function branch({ state, key, cls, searching }, head, ...body) {
  const summary = h('summary', {}, ...head, icon('down', 20));
  const el = h('details', { class: cls, 'data-key': key, open: searching || (state.get(key) ?? true) }, summary, h('div', { class: 'lb-branch' }, ...all(body)));
  summary.addEventListener('click', () => state.set(key, !el.open));
  return el;
}

/**
 * Path → Module → Rooms (treeOf), each part to open and close. `rooms(list,
 * flat)` draws a list of rooms; `flat`: no path is known at all, and the list
 * stands as it is. Rooms whose path is not known come last, quietly.
 */
export function treeParts({ paths, other }, { state, searching = false, rooms }) {
  if (!paths.length) return other.length ? [rooms(other, true)] : [];
  return [
    ...paths.map((path) => branch({ state, key: `path|${path.path}`, cls: 'lb-path', searching }, [h('span', {}, h('small', {}, 'Path'), h('b', {}, path.path))],
      path.modules.map((each) => branch({ state, key: `module|${path.path}|${each.module}`, cls: 'lb-module', searching },
        [h('span', {}, h('small', {}, each.no ? `Module ${each.no}` : 'Module'), h('b', {}, each.module || 'Ohne Namen'))],
        rooms(each.rooms, false))))),
    other.length > 0 && branch({ state, key: 'path|', cls: 'lb-path lb-other', searching }, [h('span', {}, h('b', {}, 'Ohne Path'))], rooms(other, false)),
  ].filter(Boolean);
}

/** Above a room's headline: where it stands. */
export function wayOf(place, places) {
  if (!place?.path && !place?.module) return null;
  const no = moduleNo(places, place.path, place.module);
  return h('p', { class: 'lb-way' }, [place.path, place.module && `${no ? `Module ${no}: ` : ''}${place.module}`].filter(Boolean).join(' › '));
}

/**
 * A part that opens and closes, with a down chevron. `state` (Map key → open)
 * is the caller's: what is open stays open however often it is drawn anew.
 */
export function section({ state, key, title, count = 0, open = false, cls = '', id }, ...body) {
  const inner = h('div', { class: 'lb-sec-body' }, ...all(body));
  const summary = h('summary', {}, h('span', {}, title), count > 0 && h('small', {}, String(count)), icon('down', 22));
  const el = h('details', { class: `tr-card lb-sec ${cls}`.trim(), 'data-sec': id ?? key, open: state.get(key) ?? open }, summary, inner);
  summary.addEventListener('click', () => {
    state.set(key, !el.open);
    if (!el.open) setTimeout(() => enter(inner, { y: -8 }), 0);
  });
  return el;
}

/** A command once, with what it means; opening it shows its options and where it stood. */
export function commandFold({ state, key, command, copy, extra = [] }) {
  const head = [h('code', {}, command.name), h('span', { class: 'lb-what-it' }, command.what || 'Noch keine Erklärung.')];
  const body = all([
    command.flags.length > 0 && h('dl', {}, ...command.flags.flatMap(({ flag, meaning }) => [h('dt', {}, h('code', {}, flag)), h('dd', {}, meaning || 'Noch keine Erklärung.')])),
    command.examples.map((example) => h('button', { type: 'button', class: 'lb-example', 'aria-label': `Kopieren: ${example}`, onclick: () => copy(example) }, h('code', {}, example), icon('copy', 18))),
    extra,
  ]);
  if (!body.length) return h('div', { class: 'lb-cmd', 'data-key': key }, h('div', { class: 'lb-cmd-head' }, ...head));
  const inner = h('div', { class: 'lb-cmd-body' }, ...body);
  const summary = h('summary', { class: 'lb-cmd-head' }, ...head, icon('down', 18));
  const el = h('details', { class: 'lb-cmd', 'data-key': key, open: state.get(key) ?? false }, summary, inner);
  summary.addEventListener('click', () => {
    state.set(key, !el.open);
    if (!el.open) setTimeout(() => enter(inner, { y: -6 }), 0);
  });
  return el;
}

/** The commands of a room whose explanation a model wrote, named once below them. */
export function guessed(commands) {
  const names = commands.filter((each) => each.byAi || each.flags.some((flag) => flag.ai)).map((each) => each.name);
  return names.length > 0 && aiMark(`Erklärung zu ${names.join(', ')}`);
}

const points = (list) => list.length > 0 && h('ul', { class: 'lb-points' }, ...list.map((text) => h('li', {}, text)));
const cards = (list) => list.map((each) => h('div', { class: 'lb-know' }, h('b', {}, each.title), h('span', {}, each.text)));

/**
 * What one knows about a room (knowledgeOf): the person's own first, then what
 * a model wrote, said so once. `between` goes after the own things.
 */
export function knowledgeParts({ own, ai, concepts, aiConcepts }, between = []) {
  return all([
    points(own),
    cards(concepts),
    between,
    (ai.length > 0 || aiConcepts.length > 0) && aiMark(),
    points(ai),
    cards(aiConcepts),
  ]);
}

/**
 * A shape that grows from where it was tapped (`from`, the box of the room in
 * the list) into what opened, and fades: the pill becomes the card.
 */
export function morph(from, to, host) {
  if (!from || !to?.animate || still(host)) return;
  const end = to.getBoundingClientRect();
  if (!end.width || !end.height) return;
  const ghost = h('i', { class: 'lb-ghost', 'aria-hidden': 'true', style: `left:${end.left}px;top:${end.top}px;width:${end.width}px;height:${end.height}px` });
  host.append(ghost);
  const way = ghost.animate([
    { transform: `translate(${from.left - end.left}px, ${from.top - end.top}px) scale(${from.width / end.width}, ${from.height / end.height})`, opacity: 1 },
    { opacity: 0.9, offset: 0.55 },
    { transform: 'none', opacity: 0 },
  ], { duration: 400, easing: EASE, fill: 'forwards' });
  way.onfinish = () => ghost.remove();
  way.oncancel = () => ghost.remove();
}
