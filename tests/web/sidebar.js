// The sidebar (chatbot/sidebar.js) on a small page of its own, over colours.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.SIDE_PORT || 8787);
const APP = process.env.APP || path.join(__dirname, '../../chatbot');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html' };

// The page: the app's sky and head, colours and words behind the glass, and the
// same strict policy as the app.
const PAGE = `<!doctype html>
<html lang="de"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:">
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="sidebar.css">
  <link rel="stylesheet" href="side-test.css">
</head><body class="glass">
  <main>
    <div id="sky" aria-hidden="true"><i class="violet"></i><i class="ember"></i></div>
    <header>
      <div class="tools">
        <button id="side-button" class="round" type="button" aria-label="Seitenleiste" title="Seitenleiste">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.500h9a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-7a4 4 0 0 1 4-4zM9.500 4.500v15"/></svg>
        </button>
      </div>
      <button class="contact" type="button"><span id="persona-title">Warmherzig</span></button>
      <button id="menu-button" class="round" type="button" aria-label="Menü"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="dots" d="M5 12h.01M12 12h.01M19 12h.01"/></svg></button>
    </header>
    <div class="scene" aria-hidden="true">
      <i class="sun"></i><i class="rose"></i><i class="leaf"></i><i class="sea"></i>
      <h1>Hallo! 👋</h1>
      <p>Ich erzähl dir von meinem Tag</p>
      <p>Erzähl mir etwas Schönes</p>
    </div>
    <textarea class="ask" placeholder="Schreib etwas …" aria-label="Nachricht"></textarea>
  </main>
  <aside inert>Schon vorher nicht erreichbar</aside>
  <script type="module" src="side-test.js"></script>
</body></html>`;

const STYLE = `
.scene i { position: absolute; border-radius: 50%; }
.scene .sun { left: -50px; top: 150px; width: 230px; height: 230px; background: radial-gradient(circle at 35% 35%, #ffe57a, #ff8a1f); }
.scene .rose { left: 150px; top: 290px; width: 250px; height: 250px; background: radial-gradient(circle at 40% 40%, #ff8ec6, #d6217a); }
.scene .leaf { left: -30px; top: 500px; width: 190px; height: 190px; background: radial-gradient(circle at 40% 40%, #a8f0a0, #13998a); }
.scene .sea { left: 90px; top: 640px; width: 280px; height: 280px; background: radial-gradient(circle at 40% 30%, #7fd8ff, #3650d8); }
.scene h1 { position: absolute; left: 28px; top: 540px; margin: 0; font-size: 46px; font-weight: 300; }
.scene p { position: absolute; left: 20px; right: 20px; top: 610px; margin: 0; padding: 14px 20px; border-radius: 26px; background: #fff; }
.scene p + p { top: 672px; }
.ask { position: absolute; left: 12px; right: 12px; bottom: 16px; height: 48px; border-radius: 24px; }
aside { position: absolute; width: 1px; height: 1px; overflow: hidden; }
`;

const SCRIPT = `
import { createSidebar } from './sidebar.js';
window.__ran = [];
window.__friend = false;
window.__empty = false;
window.__violations = [];
document.addEventListener('securitypolicyviolation', (event) => window.__violations.push(event.violatedDirective));
window.sidebar = createSidebar({
  button: document.getElementById('side-button'),
  items: () => window.__empty ? [] : [
    { id: 'friend', title: 'Freund-Modus', hint: 'Merkt sich, was dir wichtig ist', icon: 'friend', on: window.__friend },
    { id: 'learn', title: 'Lernen', hint: 'Englisch, Physik, Mathe', icon: 'learn', on: false },
    { id: 'translate', title: 'Übersetzen', hint: 'Sprechen, Fotos, Texte', icon: 'translate' },
    { id: 'notebook', title: 'Notizbücher', hint: 'Quellen, Fragen, Netz', icon: 'notebook' },
  ],
  run: (id) => {
    window.__ran.push({ id, gone: document.querySelector('.side-root').hidden });
    if (id === 'friend') window.__friend = !window.__friend;
  },
});
`;

const VIRTUAL = { '/side-test.html': [PAGE, '.html'], '/side-test.css': [STYLE, '.css'], '/side-test.js': [SCRIPT, '.js'] };
// A server of its own: it must not be answered by anyone else's old files.
const serve = () => new Promise((resolve, reject) => {
  const server = http.createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const send = (error, data, type) => {
      response.writeHead(error ? 404 : 200, { 'Content-Type': `${TYPES[type] || 'application/octet-stream'}; charset=utf-8` });
      response.end(error ? '' : data);
    };
    if (VIRTUAL[name]) return send(null, ...VIRTUAL[name]);
    fs.readFile(path.join(APP, path.posix.normalize(name)), (error, data) => send(error, data, path.extname(name)));
  });
  server.on('error', reject);
  server.listen(PORT, '127.0.0.1', () => resolve(server));
});

const out = path.join(__dirname, '../out');
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const errors = [];
  const load = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...options });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.goto(`http://127.0.0.1:${PORT}/side-test.html`);
    await page.waitForFunction(() => window.sidebar);
    await page.evaluate(() => document.fonts.ready);
    return page;
  };
  const wait = (page, ms = 700) => page.waitForTimeout(ms);
  const state = (page) => page.evaluate(() => {
    const panel = document.querySelector('.side-panel');
    const box = panel.getBoundingClientRect();
    return {
      hidden: document.querySelector('.side-root').hidden,
      active: window.sidebar.active(),
      expanded: document.getElementById('side-button').getAttribute('aria-expanded'),
      focus: document.activeElement.id || document.activeElement.className,
      inside: panel.contains(document.activeElement),
      main: document.querySelector('main').inert,
      aside: document.querySelector('aside').inert,
      left: box.left, top: box.top, right: box.right, bottom: box.bottom,
      ran: window.__ran,
    };
  });
  const tap = async (page) => { await page.tap('#side-button'); await wait(page); };
  const isClosed = (s) => s.hidden && !s.active && s.expanded === 'false' && !s.main && s.aside;

  const page = await load();
  let now = await state(page);
  check('closed at the start, with its button', isClosed(now) && await page.isVisible('#side-button'), now);

  await tap(page);
  now = await state(page);
  check('the button opens it', !now.hidden && now.active && now.expanded === 'true', now);
  check('it floats a little inside the left edge', Math.abs(now.left - 8) < 1 && Math.abs(now.top - 8) < 1 && Math.abs(now.bottom - 836) < 1 && now.right < 340, now);
  check('focus moves in, the page is inert', now.inside && now.main, now);
  const rows = await page.$$eval('.side-item', (all) => all.map((row) => ({
    name: row.querySelector('.side-name').textContent,
    role: row.getAttribute('role'), checked: row.getAttribute('aria-checked'),
    state: row.querySelector('.side-state')?.textContent ?? '',
    icon: !!row.querySelector('.side-icon svg path'), height: row.getBoundingClientRect().height,
  })));
  check('the four entries with their icons', rows.map((r) => r.name).join() === 'Freund-Modus,Lernen,Übersetzen,Notizbücher' && rows.every((r) => r.icon), rows);
  check('modes show their state, plain entries none', rows[0].role === 'switch' && rows[0].checked === 'false' && rows[0].state === 'Aus' && rows[2].role === null && rows[2].state === '', rows);
  const small = await page.$$eval('.side-root button', (all) => all.map((b) => b.getBoundingClientRect()).filter((b) => b.width < 48 || b.height < 48).length);
  check('every target is at least 48 px', small === 0, small);
  const look = await page.$eval('.side-glass', (glass) => getComputedStyle(glass).backdropFilter);
  check('it is glass', /blur\(28px\)/.test(look), look);
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
  check('Tab does not reach the page behind', await page.evaluate(() => !document.querySelector('main').contains(document.activeElement)));
  await page.evaluate(() => document.activeElement.blur());
  await page.screenshot({ path: path.join(out, 'sidebar.png') });

  await page.tap('.side-item[data-id="learn"]');
  await wait(page);
  now = await state(page);
  check('an entry closes it and then runs', isClosed(now) && now.ran.length === 1 && now.ran[0].id === 'learn' && now.ran[0].gone, now);
  check('focus returns to the button', now.focus === 'side-button', now);

  await tap(page);
  await page.tap('.side-item[data-id="friend"]');
  await wait(page);
  await tap(page);
  check('a mode that is on says "An"', await page.$eval('.side-item[data-id="friend"]', (row) => row.getAttribute('aria-checked') === 'true' && row.querySelector('.side-state').textContent === 'An'));
  await page.screenshot({ path: path.join(out, 'sidebar-an.png') });
  await page.evaluate(() => { window.__friend = false; window.sidebar.update(); });
  check('update() redraws it while open', await page.$eval('.side-item[data-id="friend"]', (row) => row.getAttribute('aria-checked') === 'false'));
  await page.evaluate(() => { window.__ran.length = 0; });

  await page.touchscreen.tap(370, 420);
  await wait(page);
  now = await state(page);
  check('a tap beside it closes it', isClosed(now) && now.focus === 'side-button' && !now.ran.length, now);

  await tap(page);
  await page.keyboard.press('Escape');
  await wait(page);
  now = await state(page);
  check('Escape closes it', isClosed(now) && now.focus === 'side-button', now);

  await tap(page);
  await page.tap('.side-close');
  await wait(page);
  check('the close button closes it', isClosed(await state(page)));

  const before = await page.evaluate(() => window.sidebar.back());
  await page.evaluate(() => window.sidebar.open());
  await wait(page);
  const during = await page.evaluate(() => window.sidebar.back());
  await wait(page);
  check('back() says whether it closed something', before === false && during === true && isClosed(await state(page)), { before, during });

  // Real fingers, so that touch-action counts too.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (from, to, { hold = 0, during = null, steps = 8 } = {}) => {
    await touch('touchStart', ...from);
    for (let i = 1; i <= steps; i++) {
      await touch('touchMove', from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps);
      await page.waitForTimeout(16);
    }
    if (hold) await page.waitForTimeout(hold);
    const seen = during ? await during() : null;
    await touch('touchEnd');
    await wait(page);
    return seen;
  };
  const row = await page.evaluate(async () => {
    window.sidebar.open();
    await new Promise((done) => setTimeout(done, 700));
    const box = document.querySelector('.side-item[data-id="translate"]').getBoundingClientRect();
    return { y: box.top + box.height / 2 };
  });
  const midway = await swipe([250, row.y], [170, row.y + 6], { hold: 150, during: async () => ({ ...(await state(page)), scrim: await page.$eval('.side-scrim', (s) => Number(s.style.opacity)) }) });
  now = await state(page);
  check('the panel follows the finger', midway.left < -55 && midway.left > -85 && midway.scrim > 0.6 && midway.scrim < 0.9, midway);
  check('a short swipe springs back and taps nothing', now.active && Math.abs(now.left - 8) < 1 && !now.ran.length, now);
  await swipe([200, row.y], [204, row.y - 160]);
  check('moving up and down does not close it', (await state(page)).active);
  await swipe([270, row.y], [60, row.y + 10], { hold: 150 });
  now = await state(page);
  check('a swipe to the left closes it', isClosed(now) && !now.ran.length, now);
  await tap(page);
  await swipe([220, 700], [160, 700], { steps: 3 });
  check('a quick flick closes it too', isClosed(await state(page)));

  await tap(page);
  await page.tap('.side-item[data-id="notebook"]');
  await wait(page);
  now = await state(page);
  check('after a swipe a tap works as before', now.ran.length === 1 && now.ran[0].id === 'notebook', now);

  await page.evaluate(() => { window.sidebar.open(); window.sidebar.close(); window.sidebar.open(); });
  await wait(page);
  now = await state(page);
  check('opened again while closing, it stays', !now.hidden && now.active && Math.abs(now.left - 8) < 1, now);
  await page.evaluate(() => window.sidebar.close());
  await wait(page);

  await page.evaluate(() => { window.__empty = true; window.sidebar.update(); window.sidebar.open(); });
  await wait(page);
  check('with nothing to offer the button is gone', !(await page.isVisible('#side-button')) && isClosed(await state(page)));
  await page.evaluate(() => { window.__empty = false; window.sidebar.update(); });
  check('and comes back', await page.isVisible('#side-button'));

  // Without glass it is solid; on a low screen the entries scroll.
  await page.evaluate(() => document.body.classList.remove('glass'));
  await tap(page);
  const solid = await page.$eval('.side-panel', (p) => [getComputedStyle(p.querySelector('.side-glass')).display, getComputedStyle(p).backgroundColor]);
  check('without glass it is solid', solid[0] === 'none' && solid[1] === 'rgb(248, 246, 251)', solid);
  await page.screenshot({ path: path.join(out, 'sidebar-solid.png') });
  await page.setViewportSize({ width: 320, height: 420 });
  await wait(page, 300);
  const low = await page.$eval('.side-list', (list) => ({ scrolls: list.scrollHeight > list.clientHeight, fits: list.getBoundingClientRect().bottom <= innerHeight - 8, wide: list.scrollWidth <= list.clientWidth }));
  check('on a low screen the entries scroll inside', low.scrolls && low.fits && low.wide, low);
  check('nothing against the content policy', !(await page.evaluate(() => window.__violations.length)));
  await page.context().close();

  const calm = await load({ reducedMotion: 'reduce' });
  await calm.tap('#side-button');
  await wait(calm, 50);
  now = await state(calm);
  check('reduced motion: there at once', Math.abs(now.left - 8) < 1, now);
  await calm.tap('.side-item[data-id="translate"]');
  await wait(calm, 60);
  now = await state(calm);
  check('reduced motion: gone at once, and run', isClosed(now) && now.ran[0]?.id === 'translate', now);
  await calm.context().close();

  check('no errors on the page', !errors.length, errors);
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
})();
