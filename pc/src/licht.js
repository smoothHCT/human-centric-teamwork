// The app's look that a style sheet cannot give: the living light behind the
// page (the phone's own light.js, which rests while the window is hidden), the
// symbols of the three tabs, and two short movements. Knows nothing of the
// logbook; app.js runs without it.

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
const light = createLight(sky, { dust, calm: () => calm.matches });
light.set({ place: 'logbook' });

const SYMBOLS = { days: 'clock', commands: 'keys', knowledge: 'cap' };
for (const tab of document.querySelectorAll('nav button')) {
  tab.prepend(icon(SYMBOLS[tab.dataset.tab]));
  // (After app.js has drawn the view: it listens first.)
  tab.addEventListener('click', () => {
    if (!calm.matches) document.getElementById('content').animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: 220, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  });
}

// A flash of light when a picture has been entered.
const toast = document.getElementById('toast');
new MutationObserver(() => {
  if (toast.textContent.startsWith('Eingetragen')) light.burst(innerWidth / 2, innerHeight * 0.2, 220);
}).observe(toast, { childList: true });
