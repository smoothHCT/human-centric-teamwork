// The sheet „Was jetzt?“ (chatbot/now.js) on a small page of its own.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.NOW_PORT || 8787);
const APP = process.env.APP || path.join(__dirname, '../../chatbot');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html' };

// The page: the app's colours, something behind the sheet, the pill it grows out
// of, and the same strict policy as the app.
const PAGE = `<!doctype html>
<html lang="de"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:">
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="theme.css">
  <link rel="stylesheet" href="now.css">
  <link rel="stylesheet" href="now-test.css">
</head><body data-place="talk">
  <main><button id="plus" type="button">+</button><textarea id="pill" aria-label="Nachricht"></textarea></main>
  <aside inert>Schon vorher nicht erreichbar</aside>
  <script type="module" src="now-test.js"></script>
</body></html>`;

const STYLE = `
body { margin: 0; height: 100vh; background: var(--bg); color: var(--label); }
#plus { position: absolute; left: 24px; bottom: 24px; width: 48px; height: 48px; }
#pill { position: absolute; left: 90px; right: 16px; bottom: 16px; height: 56px; }
`;

const SCRIPT = `
import { createNow } from './now.js';
window.__ran = [];
window.__opened = [];
window.__friend = false;
window.__empty = false;
window.__violations = [];
document.addEventListener('securitypolicyviolation', (event) => window.__violations.push(event.violatedDirective));
window.now = createNow({
  items: () => window.__empty ? {} : {
    photo: true,
    tiles: [
      { id: 'learn', tone: 'learn', title: 'Lernen', hint: 'Englisch, Physik, Mathe' },
      { id: 'translate', tone: 'translate', title: 'Übersetzen', hint: 'Sprechen, Fotos, Texte' },
      { id: 'research', tone: 'research', title: 'Recherche', hint: 'Gründlich, mit Quellen' },
      { id: 'notebook', tone: 'notebook', title: 'Notizbücher', hint: 'Deine Quellen befragen' },
    ],
    rows: [
      { id: 'fresh', title: 'Neuer Chat', icon: 'fresh' },
      { id: 'chats', title: 'Frühere Gespräche', icon: 'chats' },
      { id: 'friend', title: 'Freund-Modus', hint: 'Fragt später nach deinen Plänen', icon: 'friend', on: window.__friend },
      { id: 'keys', title: 'Einstellungen', icon: 'settings' },
      { id: 'age', title: 'Altersgruppe', hint: '18 oder älter', icon: 'age' },
    ],
  },
  run: (id) => {
    window.__ran.push({ id, gone: document.querySelector('.now-root').hidden });
    if (id === 'friend') window.__friend = !window.__friend;
  },
  from: () => document.getElementById('pill'),
  opened: () => window.__opened.push(true),
  closed: () => window.__opened.push(false),
});
document.getElementById('plus').addEventListener('click', () => window.now.open());
`;

const VIRTUAL = { '/now-test.html': [PAGE, '.html'], '/now-test.css': [STYLE, '.css'], '/now-test.js': [SCRIPT, '.js'] };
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
    await page.goto(`http://127.0.0.1:${PORT}/now-test.html`);
    await page.waitForFunction(() => window.now);
    await page.evaluate(() => document.fonts.ready);
    return page;
  };
  const wait = (page, ms = 800) => page.waitForTimeout(ms);
  const state = (page) => page.evaluate(() => {
    const panel = document.querySelector('.now-panel');
    const box = panel.getBoundingClientRect();
    return {
      hidden: document.querySelector('.now-root').hidden,
      active: window.now.active(),
      focus: document.activeElement.id || document.activeElement.className,
      inside: panel.contains(document.activeElement),
      main: document.querySelector('main').inert,
      aside: document.querySelector('aside').inert,
      left: box.left, top: box.top, right: box.right, bottom: box.bottom,
      ran: window.__ran,
    };
  });
  const tap = async (page) => { await page.tap('#plus'); await wait(page); };
  // (What was inert before stays so.)
  const isClosed = (s) => s.hidden && !s.active && !s.main && s.aside;

  const page = await load();
  let now = await state(page);
  check('closed at the start', isClosed(now), now);

  await tap(page);
  now = await state(page);
  check('the plus opens it', !now.hidden && now.active && await page.textContent('#now-title') === 'Was jetzt?', now);
  check('it stays on the screen', now.left >= 0 && now.top >= 0 && now.right <= 390 && now.bottom <= 844, now);
  check('focus moves in, the page is inert', now.inside && now.main, now);
  check('it says that it is open', await page.evaluate(() => window.__opened.join()) === 'true');
  const tiles = await page.$$eval('.now-tile', (all) => all.map((t) => [t.querySelector('.now-tile-name').textContent, !!t.querySelector('svg path'), t.getBoundingClientRect().height]));
  check('the four places as large fields', tiles.map((t) => t[0]).join() === 'Lernen,Übersetzen,Recherche,Notizbücher' && tiles.every((t) => t[1] && t[2] >= 88), tiles);
  const rows = await page.$$eval('.now-list .now-item', (all) => all.map((row) => ({
    name: row.querySelector('.now-name').textContent,
    role: row.getAttribute('role'), checked: row.getAttribute('aria-checked'),
    state: row.querySelector('.now-state')?.textContent ?? '',
    icon: !!row.querySelector('.now-icon svg path'),
  })));
  check('the other entries with their icons', rows.map((r) => r.name).join() === 'Neuer Chat,Frühere Gespräche,Freund-Modus,Einstellungen,Altersgruppe' && rows.every((r) => r.icon), rows);
  check('a mode shows its state, plain entries none', rows[2].role === 'switch' && rows[2].checked === 'false' && rows[2].state === 'Aus' && rows[0].role === null && rows[0].state === '', rows);
  const small = await page.$$eval('.now-root button', (all) => all.map((b) => [b.className, b.offsetWidth, b.offsetHeight]).filter((b) => b[1] < 48 || b[2] < 48));
  check('every target is at least 48 px', small.length === 0, small);
  for (let i = 0; i < 14; i++) await page.keyboard.press('Tab');
  check('Tab does not reach the page behind', await page.evaluate(() => !document.querySelector('main').contains(document.activeElement)));
  await page.screenshot({ path: path.join(out, 'now.png') });

  await page.tap('.now-root [data-id="learn"]');
  await wait(page);
  now = await state(page);
  check('an entry closes it and then runs', isClosed(now) && now.ran.length === 1 && now.ran[0].id === 'learn' && now.ran[0].gone, now);
  check('and it says that it is gone', await page.evaluate(() => window.__opened.join()) === 'true,false');

  // Impatient: more taps while the sheet still shrinks into the pill.
  await page.evaluate(() => { window.__ran.length = 0; });
  await tap(page);
  const caught = await page.evaluate(() => {
    document.querySelector('.now-root [data-id="learn"]').click();
    return Boolean(document.elementFromPoint(48, innerHeight - 48)?.closest('.now-root'));
  });
  await wait(page);
  check('a second tap after a choice does not reach the page', caught);
  await tap(page);
  const taken = await page.evaluate(() => {
    window.__ran.length = 0;
    document.querySelector('.now-root [data-id="learn"]').click();
    return window.now.back();
  });
  await wait(page);
  now = await state(page);
  check('back right after a choice takes it back', taken && isClosed(now) && !now.ran.length, { taken, now });
  await page.evaluate(() => { window.__ran.length = 0; });

  await tap(page);
  await page.tap('.now-root [data-id="photo"]');
  check('a photo is asked for at once, within the tap', await page.evaluate(() => window.__ran.at(-1).id === 'photo' && document.querySelector('.now-root').hidden));
  await page.evaluate(() => { window.__ran.length = 0; });

  await tap(page);
  await page.tap('.now-root [data-id="friend"]');
  await wait(page);
  await tap(page);
  check('a mode that is on says "An"', await page.$eval('.now-root [data-id="friend"]', (row) => row.getAttribute('aria-checked') === 'true' && row.querySelector('.now-state').textContent === 'An'));
  await page.evaluate(() => { window.__friend = false; window.now.update(); });
  check('update() redraws it while open', await page.$eval('.now-root [data-id="friend"]', (row) => row.getAttribute('aria-checked') === 'false'));
  await page.evaluate(() => { window.__ran.length = 0; });

  await page.keyboard.press('Escape');
  await wait(page);
  now = await state(page);
  check('Escape closes it, focus returns', isClosed(now) && now.focus === 'plus' && !now.ran.length, now);

  await tap(page);
  await page.tap('.now-close');
  await wait(page);
  check('the close button closes it', isClosed(await state(page)));

  await tap(page);
  // (The strip above the sheet, if any, is the way out beside it.)
  await page.$eval('.now-scrim', (s) => s.click());
  await wait(page);
  check('a tap beside it closes it', isClosed(await state(page)));

  const before = await page.evaluate(() => window.now.back());
  await page.evaluate(() => window.now.open());
  await wait(page);
  const during = await page.evaluate(() => window.now.back());
  await wait(page);
  check('back() says whether it closed something', before === false && during === true && isClosed(await state(page)), { before, during });

  // Pulled down at its head.
  await tap(page);
  const head = await page.locator('#now-title').boundingBox();
  const pull = async (far) => {
    await page.mouse.move(head.x + 10, head.y + 10);
    await page.mouse.down();
    await page.mouse.move(head.x + 10, head.y + 10 + far, { steps: 6 });
    await page.mouse.up();
    await wait(page);
  };
  await pull(40);
  check('a short pull springs back', (await state(page)).active);
  await pull(200);
  check('a long pull closes it', isClosed(await state(page)));

  await page.evaluate(() => { window.now.open(); window.now.close(); window.now.open(); });
  await wait(page);
  now = await state(page);
  check('opened again while closing, it stays', !now.hidden && now.active && now.main, now);
  await page.evaluate(() => window.now.close());
  await wait(page);

  await page.evaluate(() => { window.__empty = true; window.now.open(); });
  await wait(page);
  check('with nothing to offer it stays away', isClosed(await state(page)));
  await page.evaluate(() => { window.__empty = false; });

  await page.setViewportSize({ width: 320, height: 420 });
  await tap(page);
  const low = await page.$eval('.now-body', (list) => ({ scrolls: list.scrollHeight > list.clientHeight, fits: list.getBoundingClientRect().bottom <= innerHeight, wide: list.scrollWidth <= list.clientWidth }));
  check('on a low screen the entries scroll inside', low.scrolls && low.fits && low.wide, low);
  const last = page.locator('.now-root [data-id="age"]');
  await last.scrollIntoViewIfNeeded();
  const reach = await last.boundingBox();
  check('the last one can be reached', reach.y >= 0 && reach.y + reach.height <= 420, reach);
  check('nothing against the content policy', !(await page.evaluate(() => window.__violations.length)));
  await page.context().close();

  const calm = await load({ reducedMotion: 'reduce' });
  await calm.tap('#plus');
  await wait(calm, 50);
  check('reduced motion: there at once, nothing morphing', (await state(calm)).active && await calm.locator('.now-root animate, .now-root animateTransform').count() === 0);
  await calm.tap('.now-root [data-id="translate"]');
  await wait(calm, 60);
  now = await state(calm);
  check('reduced motion: gone at once, and run', isClosed(now) && now.ran[0]?.id === 'translate', now);
  await calm.context().close();

  check('no errors on the page', !errors.length, errors);
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
})();
