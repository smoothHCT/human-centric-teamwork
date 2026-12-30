// The sidebar: what used to be typed after "/" stands here as large entries on a
// pane of Liquid Glass that comes in from the left. It is built anew from items()
// each time it opens, and only reports which entry was chosen.

const SVG = 'http://www.w3.org/2000/svg';
const CLOSING = 340; // ms, as long as the way out in sidebar.css
const SLOP = 10; // px a finger may wander before it counts as a swipe
const FLICK = 0.45; // px per ms: this fast to the left closes at once

// Line icons on a 24 × 24 field.
const ICONS = {
  friend: [
    'M12 3.8c4.9 0 8.700 3.200 8.700 7.400s-3.800 7.400-8.700 7.400c-1 0-2-.14-2.900-.42L4.200 20.400l1.400-3.900C4.200 15.100 3.300 13.300 3.300 11.200c0-4.200 3.800-7.400 8.700-7.400z',
    'M12 14.700c-2.300-1.400-3.400-2.600-3.400-3.900a1.750 1.750 0 0 1 3.4-.6 1.750 1.750 0 0 1 3.4.6c0 1.300-1.100 2.500-3.400 3.900z',
  ],
  learn: [
    'M2.500 9.300 12 4.900l9.500 4.400L12 13.700z',
    'M6.400 11.400v4.700c1.400 1.400 3.400 2.200 5.600 2.200s4.200-.8 5.600-2.200v-4.700',
    'M21.500 9.300v5.200',
  ],
  translate: [
    'M3.500 6.200h9M8 4v2.200',
    'M11 6.200C10.200 9.900 7.600 12.600 4 14',
    'M5.6 9.200c1.300 2.200 3.200 3.700 5.600 4.500',
    'M11.600 20.200 16 10.400l4.400 9.800M13.200 16.800h5.6',
  ],
  notebook: [
    'M8 3.500h9a2.500 2.500 0 0 1 2.500 2.500v12a2.500 2.500 0 0 1-2.500 2.500H8A2.500 2.500 0 0 1 5.500 18V6A2.500 2.500 0 0 1 8 3.500z',
    'M9.300 3.500v17M3.800 8h3.200M3.800 12h3.200M3.800 16h3.200',
    'M12.500 8h4M12.500 11.500h4',
  ],
  close: ['M7 7l10 10M17 7 7 17'],
};

let count = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const d of ICONS[name] ?? []) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

export function createSidebar({ button, items, run, host = document.body }) {
  const id = `side-${++count}`;
  const root = element('div', 'side-root');
  root.hidden = true;
  const scrim = element('div', 'side-scrim');
  scrim.setAttribute('aria-hidden', 'true');
  const panel = element('div', 'side-panel');
  panel.id = id;
  panel.tabIndex = -1;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', `${id}-title`);
  const pane = element('div', 'side-glass'); // what lies behind, seen through (sidebar.css)
  pane.setAttribute('aria-hidden', 'true');
  const head = element('div', 'side-head');
  const title = element('h2', 'side-title', 'Entdecken');
  title.id = `${id}-title`;
  const closer = element('button', 'side-close');
  closer.type = 'button';
  closer.setAttribute('aria-label', 'Seitenleiste schließen');
  closer.append(icon('close'));
  head.append(title, closer);
  const list = element('ul', 'side-list');
  panel.append(pane, head, list);
  root.append(scrim, panel);
  host.append(root);

  button.classList.add('side-toggle');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', id);
  button.setAttribute('aria-expanded', 'false');

  let shown = false;
  let chosen = null; // waits for the panel to be gone
  let timer = 0;
  let inerted = [];
  let drag = null;
  let swiped = false;

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Everything beside the sidebar, up to the body, is out of reach while it is
  // open. Only what was reachable before is given back.
  function holdPage(hold) {
    if (!hold) {
      for (const node of inerted) node.inert = false;
      inerted = [];
      return;
    }
    for (let node = root; node !== document.body && node.parentElement; node = node.parentElement) {
      for (const other of node.parentElement.children) {
        if (other === node || other.inert || /^(SCRIPT|STYLE|TEMPLATE)$/.test(other.tagName)) continue;
        other.inert = true;
        inerted.push(other);
      }
    }
  }

  function row(entry, enter) {
    const item = element('li', enter ? 'side-enter' : '');
    const choice = element('button', 'side-item');
    choice.type = 'button';
    choice.dataset.id = entry.id;
    const mark = element('span', `side-icon side-icon-${entry.icon}`);
    mark.append(icon(entry.icon));
    const words = element('span', 'side-words');
    words.append(element('span', 'side-name', entry.title));
    if (entry.hint) words.append(element('span', 'side-hint', entry.hint));
    choice.append(mark, words);
    if (typeof entry.on === 'boolean') {
      choice.setAttribute('role', 'switch');
      choice.setAttribute('aria-checked', String(entry.on));
      const state = element('span', 'side-state', entry.on ? 'An' : 'Aus');
      state.setAttribute('aria-hidden', 'true'); // said by the switch itself
      choice.append(state);
    }
    choice.addEventListener('click', () => {
      if (!shown) return;
      chosen = { id: entry.id };
      close();
    });
    item.append(choice);
    return item;
  }

  const render = (entries, enter) => list.replaceChildren(...entries.map((entry) => row(entry, enter)));

  function onKey(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }

  function open() {
    if (shown || chosen) return;
    const entries = items();
    button.hidden = !entries.length;
    if (!entries.length) return;
    clearTimeout(timer);
    shown = true;
    render(entries, true);
    root.hidden = false;
    root.classList.remove('side-out');
    void panel.offsetWidth; // so that it starts from outside
    root.classList.add('side-on');
    document.body.classList.add('side-open');
    button.setAttribute('aria-expanded', 'true');
    addEventListener('keydown', onKey, true);
    holdPage(true);
    list.scrollTop = 0;
    panel.focus({ preventScroll: true });
  }

  function gone() {
    root.hidden = true;
    const entry = chosen;
    chosen = null;
    if (entry) run(entry.id);
  }

  function close() {
    if (!shown) return;
    shown = false;
    release();
    root.classList.remove('side-on');
    root.classList.add('side-out');
    document.body.classList.remove('side-open');
    button.setAttribute('aria-expanded', 'false');
    removeEventListener('keydown', onKey, true);
    holdPage(false);
    if (!button.hidden) button.focus({ preventScroll: true });
    timer = setTimeout(gone, still() ? 0 : CLOSING);
  }

  function back() {
    if (!shown) return false;
    close();
    return true;
  }

  function update() {
    const entries = items();
    button.hidden = !entries.length;
    if (!shown) return;
    if (!entries.length) return close();
    const focused = list.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    render(entries, false);
    if (focused !== null) {
      const same = [...list.querySelectorAll('.side-item')].find((choice) => choice.dataset.id === focused);
      (same ?? panel).focus({ preventScroll: true });
    }
  }

  button.addEventListener('click', () => (shown ? close() : open()));
  scrim.addEventListener('click', close);
  closer.addEventListener('click', close);

  // Swiped to the left, the panel goes with the finger.
  function release() {
    drag = null;
    root.classList.remove('side-drag');
    panel.style.transform = '';
    scrim.style.opacity = '';
  }

  panel.addEventListener('pointerdown', (event) => {
    swiped = false;
    if (!shown || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.clientX, time: event.timeStamp, speed: 0, moving: false };
  });

  panel.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moving) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      if (dx > 0 || Math.abs(dy) >= Math.abs(dx)) { drag = null; return; } // scrolling, not swiping
      drag.moving = swiped = true;
      panel.setPointerCapture(event.pointerId);
      root.classList.add('side-drag');
    }
    const elapsed = event.timeStamp - drag.time;
    if (elapsed > 0) {
      drag.speed = (event.clientX - drag.at) / elapsed;
      drag.at = event.clientX;
      drag.time = event.timeStamp;
    }
    // (To the right it only gives a little, like a rubber band.)
    panel.style.transform = `translateX(${dx < 0 ? dx : dx * 0.08}px)`;
    scrim.style.opacity = String(Math.max(0, 1 + Math.min(0, dx) / panel.offsetWidth));
  });

  function lift(event) {
    if (drag?.id !== event.pointerId) return;
    const { moving, x, time, speed } = drag;
    const dx = event.clientX - x;
    const flicked = speed < -FLICK && event.timeStamp - time < 80;
    const away = event.type === 'pointerup' && (dx < -panel.offsetWidth * 0.35 || (flicked && dx < -24));
    if (!moving) { drag = null; return; }
    release();
    if (away) close();
  }
  panel.addEventListener('pointerup', lift);
  panel.addEventListener('pointercancel', lift);
  // The end of a swipe is not a tap on whatever lies under the finger.
  panel.addEventListener('click', (event) => {
    if (!swiped || !event.detail) return;
    swiped = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  update();
  return { open, close, back, active: () => shown, update };
}
