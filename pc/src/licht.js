// The app's look that a style sheet cannot give: the living light behind the
// page (the phone's own light.js), which works while a screenshot is read,
// flashes when something was filed or a room finished, and rests while the
// window is hidden, scrolled or typed in; the symbols of the three tabs; and
// two short movements. Knows nothing of the logbook: app.js only says what
// happens, and runs without it.

import { createLight } from '../../chatbot/light.js';
import { icon } from '../../chatbot/translate/ui.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Beside the body, so that the light stays when the page is covered.
const [sky, dust] = ['light', 'dust'].map((id) => {
  const canvas = document.createElement('canvas');
  canvas.id = id;
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
});
document.documentElement.prepend(sky, dust);
// Where the drops merge while a picture is read.
const orb = document.querySelector('#stage .orb');
const anchor = () => {
  const box = orb.getBoundingClientRect();
  return box.width ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
};
// A monitor shows the edges of half-sized drops as steps: drawn finer here.
const light = createLight(sky, { dust, anchor, calm: () => calm.matches, finest: 0.8, pixels: 700_000 });
light.set({ place: 'logbook' });

const SYMBOLS = { rooms: 'house', commands: 'keys', knowledge: 'cap' };
for (const tab of document.querySelectorAll('nav button')) {
  tab.prepend(icon(SYMBOLS[tab.dataset.tab]));
  // (After app.js has drawn the view: it listens first.)
  tab.addEventListener('click', () => {
    if (!calm.matches) document.getElementById('content').animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: 220, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  });
}

// What the page says has happened.
document.addEventListener('logbuch:licht', ({ detail }) => {
  const { kind, x = innerWidth * 0.6, y = innerHeight * 0.24 } = detail;
  // (Gentle: what is being read stays easy to read.)
  if (kind === 'read') light.set({ state: detail.on ? 'working' : 'idle' });
  if (kind === 'filed') light.burst(innerWidth * 0.62, innerHeight * 0.14, 260);
  if (kind === 'done') light.burst(x, y, 220);
});

// Calm while one reads or writes: the light holds its picture and the flowing
// colour stands still, also while the window is hidden.
const root = document.documentElement;
let resting = 0;
const rest = (ms) => {
  root.classList.add('rest');
  clearTimeout(resting);
  resting = setTimeout(() => root.classList.remove('rest'), ms);
};
addEventListener('scroll', () => rest(300), { capture: true, passive: true });
addEventListener('wheel', () => rest(300), { passive: true });
document.addEventListener('input', () => {
  light.hold(600);
  rest(700);
}, true);
document.addEventListener('visibilitychange', () => root.classList.toggle('away', document.hidden));
