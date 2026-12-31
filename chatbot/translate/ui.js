// What every screen of /Übersetzen is made of.
import { createStore } from '../pocket.js';
import { swipeClose } from '../swipe.js';

const ICONS = {
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  menu: '<path d="M4 8.500h16M4 15.500h10"/>',
  bubble: '<path d="M6 5h12a2.500 2.500 0 012.500 2.500v7A2.500 2.500 0 0118 17h-7.500L6 20.500V17a2.500 2.500 0 01-2.500-2.500v-7A2.500 2.500 0 016 5zM8 9.500h8M8 12.800h5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  down: '<path d="M7 10l5 5 5-5"/>',
  swap: '<path d="M8 5v14M8 19l-3.500-3.500M8 19l3.500-3.500M16 19V5M16 5l-3.500 3.500M16 5l3.500 3.500"/>',
  flip: '<path d="M4 12h16M8 8l4-4 4 4M8 16l4 4 4-4"/>',
  mic: '<rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2.500"/>',
  sound: '<path d="M4 10v4h3.500L12 18V6l-4.500 4zM15.500 9.500a3.500 3.500 0 010 5M18 7a7 7 0 010 10"/>',
  copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2.500"/><path d="M15.500 5.500V5a2 2 0 00-2-2h-7A2.500 2.500 0 004 5.500v7a2 2 0 002 2h.500"/>',
  cam: '<path d="M4 8.500A1.500 1.500 0 015.500 7H8l1.500-2.500h5L16 7h2.500A1.500 1.500 0 0120 8.500v9a1.500 1.500 0 01-1.500 1.500h-13A1.500 1.500 0 014 17.500z"/><circle cx="12" cy="12.800" r="3.400"/>',
  file: '<path d="M7 3.500h7l4 4v12a1 1 0 01-1 1H7a1 1 0 01-1-1v-15a1 1 0 011-1zM14 3.500v4h4M9 12h6M9 15.500h6"/>',
  keys: '<rect x="3" y="6" width="18" height="12" rx="2.500"/><path d="M7 10h.010M10.500 10h.010M14 10h.010M17 10h.010M8 14h8"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  clock: '<path d="M3.500 12a8.500 8.500 0 102.700-6.200L3.500 8.500M3.500 4v4.500H8M12 7.500V12l3 2"/>',
  dots: '<path d="M5 12h.010M12 12h.010M19 12h.010"/>',
  cube: '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>',
  bell: '<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4"/>',
  warn: '<path d="M12 4l9 16H3zM12 10v4M12 17h.010"/>',
  share: '<path d="M12 15V4M8 7.500l4-4 4 4M5.500 12.500v7h13v-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4 4"/>',
  bank: '<path d="M4 9l8-5 8 5zM6 11v7M10 11v7M14 11v7M18 11v7M4 20h16"/>',
  med: '<path d="M7 4v5a5 5 0 0010 0V4M12 14v3a3 3 0 006 0v-2"/><circle cx="18" cy="13" r="2"/>',
  cap: '<path d="M2.500 9L12 4.500 21.500 9 12 13.500zM6.500 11v5c3 2.500 8 2.500 11 0v-5"/>',
  house: '<path d="M6 21V4h12v17M4 21h16M9 8h2M13 8h2M9 12h2M13 12h2M10 21v-4h4v4"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  flash: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  img: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/><circle cx="15.500" cy="9" r="1.300"/>',
  edit: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  lock: '<path d="M6 11h12v9H6zM9 11V8a3 3 0 016 0v3"/>',
};

/** An icon as an element. */
export function icon(name, size = 22) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const set = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true' };
  for (const [key, value] of Object.entries(set)) svg.setAttribute(key, value);
  svg.classList.add('tr-icon');
  svg.innerHTML = ICONS[name] ?? '';
  return svg;
}

/**
 * h('button', {class: 'x', onclick}, 'text', child, …). Text is always set as
 * text, never as HTML. false, null and undefined children are left out.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'style') el.style.cssText = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((child) => child !== false && child !== null && child !== undefined));
  return el;
}

/** True where nothing is to move: "Effekte reduzieren" or the phone's own setting. */
export const still = (el) => Boolean(el?.closest?.('.tr.calm')) || matchMedia('(prefers-reduced-motion: reduce)').matches;

export const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * `el` comes in: it fades while it settles from `x`, `y` and `scale`. Only for
 * something that is new on the screen; a redraw of the same view stays quiet.
 */
export function enter(el, { x = 0, y = 14, scale = 1, delay = 0, time = 240 } = {}) {
  if (!el?.animate || still(el)) return;
  // Only what moves is named: an element keeps its own squeeze or place meanwhile.
  const from = { opacity: 0 };
  const to = { opacity: 1 };
  if (x || y) Object.assign(from, { translate: `${x}px ${y}px` }), Object.assign(to, { translate: '0px 0px' });
  if (scale !== 1) Object.assign(from, { scale }), Object.assign(to, { scale: 1 });
  el.animate([from, to], { duration: time, delay, easing: EASE, fill: 'backwards' });
}

/** Runs `change`; whichever of `nodes` it moves glides to its new place. */
export function glide(nodes, change) {
  const tops = nodes.filter((node) => node.getClientRects().length).map((node) => [node, node.getBoundingClientRect().top]);
  change();
  for (const [node, top] of tops) {
    const way = top - node.getBoundingClientRect().top;
    if (Math.abs(way) > 1 && !still(node)) node.animate([{ translate: `0px ${way}px` }, { translate: '0px 0px' }], { duration: 240, easing: EASE, composite: 'add' });
  }
}

/** Runs `then` once `el`'s way out (a transition in the styles) is over. */
export function after(el, then, ms = 360) {
  if (still(el)) then();
  else setTimeout(then, ms);
}

/** A round button with only an icon. */
export const iconButton = (name, label, onclick, cls = 'tr-round') =>
  h('button', { type: 'button', class: cls, 'aria-label': label, title: label, onclick }, icon(name, 20));

/** The head of a screen: left a round button, a title, right some more. */
export function head({ left = 'x', leftLabel = 'Schließen', onleft, title = '', right = [] }) {
  return h('header', { class: 'tr-head' },
    iconButton(left, left === 'back' ? 'Zurück' : leftLabel, onleft),
    h('b', {}, title),
    h('div', {}, right));
}

/** The head of a tab's first screen: menu on the left, then language packs and history. */
export function topBar(ctx, { center = null } = {}) {
  return h('header', { class: 'tr-head tr-topbar' },
    iconButton('menu', 'Menü', () => ctx.panel('menu')),
    h('b', {}, h('span', { class: 'tr-place' }, 'Übersetzen'), center),
    h('div', {}, iconButton('cube', 'Pakete', () => ctx.panel('packs')), iconButton('clock', 'Verlauf', () => ctx.panel('history'))));
}

/**
 * „Behalten“: the translation `text()` goes into the pocket (pocket.js), where
 * it can be read, copied and deleted. The button then says that it is in.
 */
export function keeping(ctx, text, cls) {
  const button = h('button', { type: 'button', class: `${cls} tr-keep`, 'data-do': 'keep' });
  const mark = (done) => {
    button.disabled = done;
    button.replaceChildren(...(done ? [icon('check', 17), 'In der Tasche'] : ['Behalten']));
  };
  const kept = () => Boolean(text()) && createStore().has(text());
  button.refresh = () => mark(kept());
  button.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('pocket:keep', { detail: { text: text(), from: 'translate', source: still(button) ? null : button } })); // (no flight where nothing is to move)
    if (kept()) mark(true);
    else ctx.notice('Die Karte ließ sich nicht behalten: Die Tasche oder der Speicher ist voll.');
  });
  button.refresh();
  return button;
}

/** The colours behind a screen: 'blue', 'violet' or 'ember', `height` in px. */
export const sky = (colour, height = 440) => h('div', { class: `tr-sky tr-${colour}`, style: `--h:${height}px`, 'aria-hidden': 'true' });

/** A row of a list card. With `onclick` it is a button. */
export function row({ title, sub = '', iconName = '', end = null, onclick = null }) {
  return h(onclick ? 'button' : 'div', { class: 'tr-row', type: onclick ? 'button' : null, onclick },
    iconName && h('i', { class: 'tr-ico' }, icon(iconName, 21)),
    h('span', {}, h('b', {}, title), sub && h('small', {}, sub)),
    end);
}
export const card = (...children) => h('div', { class: 'tr-card' }, ...children);

/** A switch; `onchange` gets true or false. */
export function toggle(on, label, onchange) {
  const input = h('input', { type: 'checkbox', role: 'switch', class: 'tr-switch', 'aria-label': label });
  input.checked = on;
  input.addEventListener('change', () => onchange(input.checked));
  return input;
}

/**
 * A sheet from below, in a <dialog> (so that Android's back button closes it).
 * Returns {el, body, close}; `onclose` runs once, however it is closed.
 */
export function sheet({ label, onclose } = {}) {
  const body = h('div', { class: 'tr-sheet-body' });
  const el = h('dialog', { class: 'tr-sheet', 'aria-label': label }, h('div', { class: 'tr-grab' }), body);
  el.addEventListener('click', (event) => { if (event.target === el) el.close(); });
  el.addEventListener('close', () => { after(el, () => el.remove()); onclose?.(); });
  // One that is still on its way out makes room at once.
  document.querySelectorAll('dialog.tr-sheet:not([open])').forEach((old) => old.remove());
  (document.querySelector('.tr') ?? document.body).append(el);
  swipeClose(el, () => el.close());
  el.showModal();
  return { el, body, close: () => el.close() };
}

/**
 * Google asks for this next to every translation that is shown. `dark` for dark
 * ground. `open` opens the web address.
 */
export const badge = (dark, open) => h('button', { type: 'button', class: 'tr-badge', onclick: () => open?.('http://translate.google.com') },
  h('img', { src: `translate/badge/${dark ? 'white' : 'color'}.png`, alt: 'powered by Google Translate' }));
