// „Was jetzt?“: the sheet the pill grows into. Everything that is not the
// conversation itself is here: a photo, the places (learn, translate, research,
// notebooks) as large coloured fields, and below them chats, character, what is
// known about the person and the settings. It is built anew from items() each
// time it opens and only says which entry was chosen.

import { swipeClose } from './swipe.js';

const SVG = 'http://www.w3.org/2000/svg';
const GROW = 240; // ms
const SHRINK = 180;
const TURN = 26000; // the shapes go round once
const MORPH = 7000; // into the other one and back
const MORPH_STEP = 125; // ms between two outlines: so slow a change needs no more

// Line icons on a 24 × 24 field.
const ICONS = {
  photo: ['M4 8h3l2-2.500h6L17 8h3v11H4z', 'M12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z'],
  fresh: ['M11 5H7a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-4', 'M17.500 4.500a1.800 1.800 0 0 1 2.500 2.500L12.500 14.500 9 15.500l1-3.500z'],
  chats: ['M12 4.500c4.700 0 8.500 3 8.500 6.800s-3.800 6.800-8.500 6.800c-1 0-2-.14-2.900-.4L4.500 19.500l1.300-3.600c-1.400-1.200-2.300-2.800-2.3-4.6 0-3.800 3.8-6.800 8.5-6.800z'],
  persona: ['M4 7h9M17 7h3M4 17h3M11 17h9', 'M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  facts: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4.500 20c1.2-3.6 4-5.400 7.500-5.400s6.300 1.800 7.500 5.400'],
  friend: ['M12 20c-5-3.200-8-6.200-8-9.6A4.200 4.200 0 0 1 12 8.300a4.200 4.200 0 0 1 8 2.1c0 3.4-3 6.4-8 9.600z'],
  settings: ['M12 15.200a3.200 3.200 0 1 0 0-6.4 3.200 3.200 0 0 0 0 6.400z', 'M12 3v2.500M12 18.500V21M4.200 7.500l2.200 1.300M17.600 15.200l2.200 1.300M4.200 16.500l2.200-1.300M17.600 8.800l2.200-1.300'],
  pocket: ['M5 6h14v7a7 6 0 0 1-14 0z', 'M5 10h14'],
  age: ['M5 6.500h14a1.500 1.500 0 0 1 1.500 1.500v10a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 18V8A1.500 1.500 0 0 1 5 6.500z', 'M8 4v5M16 4v5M3.500 11h17'],
  close: ['M7 7l10 10M17 7 7 17'],
  quit: ['M14 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4', 'M10 8l-4 4 4 4M6 12h9'],
  // The tools.
  cam: ['M4 8h3l2-2.500h6L17 8h3v11H4z', 'M12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z'],
  circle: ['M12 4.500c4.700 0 8.500 2.800 8.500 6.300S16.700 17 12 17s-8.500-2.700-8.500-6.200S7.300 4.500 12 4.500z', 'M8.500 16.500c-1.500.8-1.2 2.6.6 3.200', 'M12 12.200a1.400 1.400 0 1 0 0-2.800 1.400 1.400 0 0 0 0 2.8z'],
  scan: ['M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3', 'M8.500 9h7M8.500 12h7M8.500 15h4'],
  record: ['M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3z', 'M6 11.500a6 6 0 0 0 12 0M12 17.500V20'],
  sha: ['M12 3.500 19 6v5.500c0 4.300-3 7.600-7 9-4-1.4-7-4.700-7-9V6z', 'M8.800 12l2.200 2.200 4.300-4.400'],
};

// The soft shape in each field keeps turning into another one.
const SHAPES = {
  learn: { lobes: [12, 4], depth: [0.075, 0.17] },
  translate: { lobes: [3, 6], depth: [0.14, 0.1] },
  research: { lobes: [4, 8], depth: [0.18, 0.08] },
  notebook: { lobes: [5, 9], depth: [0.12, 0.07] },
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function draw(tag, attributes) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function icon(name) {
  const svg = draw('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' });
  for (const d of ICONS[name] ?? []) svg.append(draw('path', { d }));
  return svg;
}

// The points of a shape with soft lobes, and the path through them.
function points(lobes, depth) {
  return Array.from({ length: 97 }, (_, i) => {
    const turn = (i / 96) * Math.PI * 2;
    const r = 40 * (1 + depth * Math.cos(lobes * turn));
    return [50 + r * Math.cos(turn), 50 + r * Math.sin(turn)];
  });
}

const outline = (from, to, share) => `${from.map(([x, y], i) => `${i ? 'L' : 'M'}${(x + (to[i][0] - x) * share).toFixed(1)} ${(y + (to[i][1] - y) * share).toFixed(1)}`).join('')}Z`;

// cubic-bezier(.45, 0, .25, 1), as the style sheet would ease.
function eased(x) {
  const at = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (at(mid, 0.45, 0.25) < x) low = mid;
    else high = mid;
  }
  return at(low, 0, 1);
}

// The shape turns on the compositor, which costs next to nothing; its outline is
// changed a few times a second (createNow), and only this small picture is
// painted then. (An SVG animation would lay out and paint at every picture.)
function shape(name, still, morphs) {
  const { lobes, depth } = SHAPES[name] ?? SHAPES.learn;
  const svg = draw('svg', { viewBox: '0 0 100 100', class: 'now-shape', 'aria-hidden': 'true', focusable: 'false' });
  const from = points(lobes[0], depth[0]);
  const to = points(lobes[1], depth[1]);
  const path = draw('path', { d: outline(from, to, 0) });
  if (!still) morphs.push({ svg, path, from, to });
  svg.append(path);
  return svg;
}

/** items() → { photo, tools: [{id, title, icon}], tiles: [{id, title, hint, tone}], rows: [{id, title, hint?, icon, on?}] } */
export function createNow({ items, run, opened = () => {}, closed = () => {}, host = document.body }) {
  const root = element('div', 'now-root');
  root.hidden = true;
  const scrim = element('div', 'now-scrim');
  scrim.setAttribute('aria-hidden', 'true');
  const panel = element('div', 'now-panel ui-rim');
  panel.tabIndex = -1;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'now-title');
  const head = element('div', 'now-head');
  const title = element('h2', 'ui-title', 'Was jetzt?');
  title.id = 'now-title';
  const closer = element('button', 'now-close');
  closer.type = 'button';
  closer.setAttribute('aria-label', 'Schließen');
  closer.append(icon('close'));
  head.append(title, closer);
  const body = element('div', 'now-body');
  panel.append(head, body);
  root.append(scrim, panel);
  host.append(root);

  let shown = false;
  let chosen = null; // waits for the sheet to be gone
  let motion = null;
  let inerted = [];
  let returnTo = null;
  let morphs = []; // the shapes of the fields
  let morphing = 0;
  let turns = []; // their animations: without an end, so ended by hand

  function morph(on) {
    clearInterval(morphing);
    morphing = 0;
    for (const turn of turns) turn.cancel();
    turns = [];
    if (!on || !morphs.length) return;
    turns = morphs.map(({ svg }) => svg.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: TURN, iterations: Infinity }));
    const began = performance.now();
    morphing = setInterval(() => {
      const at = (((performance.now() - began) / MORPH) % 1) * 2;
      const share = at < 1 ? eased(at) : 1 - eased(at - 1);
      for (const { path, from, to } of morphs) path.setAttribute('d', outline(from, to, share));
    }, MORPH_STEP);
  }

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // While it is open, nothing behind it can be reached.
  function hold(on) {
    if (!on) {
      for (const node of inerted) node.inert = false;
      inerted = [];
      return;
    }
    for (const other of host.children) {
      if (other === root || other.inert || /^(SCRIPT|STYLE|TEMPLATE|DIALOG)$/.test(other.tagName)) continue;
      other.inert = true;
      inerted.push(other);
    }
  }

  function choose(entry) {
    if (!shown) return;
    // (A photo or a file is asked for at once: a picker only opens on a tap.)
    if (entry.id === 'photo') {
      close({ quickly: true });
      return run(entry.id);
    }
    chosen = entry.id;
    close();
  }

  function control(entry, className) {
    const node = element('button', className);
    node.type = 'button';
    node.dataset.id = entry.id;
    node.addEventListener('click', () => choose(entry));
    return node;
  }

  function row(entry) {
    const node = control(entry, 'now-item');
    const mark = element('span', 'now-icon');
    mark.append(icon(entry.icon));
    const words = element('span', 'now-words');
    words.append(element('span', 'now-name', entry.title));
    if (entry.hint) words.append(element('span', 'now-hint', entry.hint));
    node.append(mark, words);
    if (typeof entry.on === 'boolean') {
      node.setAttribute('role', 'switch');
      node.setAttribute('aria-checked', String(entry.on));
      const state = element('span', 'now-state', entry.on ? 'An' : 'Aus');
      state.setAttribute('aria-hidden', 'true'); // said by the switch itself
      node.append(state);
    }
    return node;
  }

  function render() {
    const { photo = false, tools = [], tiles = [], rows = [] } = items();
    const parts = [];
    morph(false);
    morphs = [];
    if (photo) {
      const node = control({ id: 'photo' }, 'now-item now-photo');
      const mark = element('span', 'now-icon');
      mark.append(icon('photo'));
      const words = element('span', 'now-words');
      words.append(element('span', 'now-name', 'Foto hinzufügen'), element('span', 'now-hint', 'Aufnehmen oder auswählen'));
      node.append(mark, words);
      parts.push(node);
    }
    if (tools.length) {
      // One row of round ones: what one does with the camera, the microphone, a file.
      const strip = element('div', 'now-tools');
      strip.append(...tools.map((tool) => {
        const node = control(tool, 'now-tool');
        const mark = element('span', 'now-icon');
        mark.append(icon(tool.icon));
        node.append(mark, element('span', 'now-tool-name', tool.title));
        return node;
      }));
      parts.push(strip);
    }
    if (tiles.length) {
      const grid = element('div', 'now-tiles');
      grid.append(...tiles.map((tile) => {
        const node = control(tile, `now-tile now-${tile.tone}`);
        node.append(shape(tile.tone, still(), morphs), element('span', 'now-tile-name', tile.title), element('span', 'now-tile-hint', tile.hint));
        return node;
      }));
      parts.push(grid);
    }
    if (rows.length) {
      const list = element('div', 'now-list');
      list.append(...rows.map(row));
      parts.push(list);
    }
    body.replaceChildren(...parts);
    return parts.length;
  }

  // Low and a little small, where the pill is: it comes up from there and goes
  // back. (Only place, size and opacity move, which the phone does without
  // painting anything anew. It once grew by being cut out, and stuttered.)
  const low = { opacity: 0, transform: 'translateY(64px) scale(0.92)' };
  const up = { opacity: 1, transform: 'none' };

  function open() {
    if (shown || chosen) return;
    if (!render()) return;
    motion?.cancel();
    shown = true;
    returnTo = document.activeElement;
    root.hidden = false;
    root.classList.remove('now-out');
    opened();
    hold(true);
    addEventListener('keydown', onKey, true);
    body.scrollTop = 0;
    if (!still()) {
      motion = panel.animate([low, up], { duration: GROW, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
      [...body.querySelectorAll('.now-photo, .now-tool, .now-tile, .now-item:not(.now-photo)')].forEach((part, i) => {
        part.animate([{ opacity: 0, translate: '0 16px' }, { opacity: 1, translate: '0 0' }], { duration: 180, delay: Math.min(i, 8) * 12, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' });
      });
    }
    root.classList.add('now-on');
    morph(true);
    panel.focus({ preventScroll: true });
  }

  function gone() {
    if (shown) return;
    morph(false);
    root.hidden = true;
    closed();
    const id = chosen;
    chosen = null;
    if (id) run(id);
  }

  function close({ quickly = false } = {}) {
    if (!shown) return;
    shown = false;
    root.classList.remove('now-on');
    // Dismissed, taps go through at once. With something chosen the sheet still
    // takes them: the second of a double tap would press what lies behind.
    root.classList.toggle('now-out', !chosen);
    removeEventListener('keydown', onKey, true);
    hold(false);
    if (!chosen) returnTo?.focus?.({ preventScroll: true });
    if (quickly || still()) return gone();
    motion?.cancel();
    motion = panel.animate([up, low], { duration: SHRINK, easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)', fill: 'forwards' });
    motion.onfinish = () => {
      gone();
      motion?.cancel();
      motion = null;
    };
  }

  function onKey(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }

  scrim.addEventListener('click', () => close());
  closer.addEventListener('click', () => close());

  // Pulled down at its head, or wiped down on its content, it goes back into the pill.
  swipeClose(panel, () => close(), { skip: '.now-head' });
  let grabbed = null;
  head.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;
    grabbed = event.clientY;
    head.setPointerCapture(event.pointerId);
  });
  head.addEventListener('pointermove', (event) => {
    if (grabbed !== null) panel.style.translate = `0 ${Math.max(0, event.clientY - grabbed)}px`;
  });
  const release = (event) => {
    if (grabbed === null) return;
    const far = event.type === 'pointerup' && event.clientY - grabbed > 80;
    grabbed = null;
    panel.style.translate = '';
    if (far) close();
  };
  head.addEventListener('pointerup', release);
  head.addEventListener('pointercancel', release);

  return {
    open,
    close: () => close(),
    back() {
      // Chosen, and the sheet still shrinking: back takes the choice back.
      if (chosen) {
        chosen = null;
        return true;
      }
      if (!shown) return false;
      close();
      return true;
    },
    active: () => shown,
    update() {
      if (!shown) return;
      if (!render()) close();
      else morph(true);
    },
  };
}
