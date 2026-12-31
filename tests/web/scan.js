// Reading the text on a photo (chatbot/scan.js): the animation, the lines, the
// sheet and its buttons, with a stand-in for the text recognition. The page is
// made up here and served next to the app's own style.css.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.SCAN_PORT || 8786);
const APP = process.env.APP || path.join(__dirname, '../../chatbot');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html' };
const CSP = "default-src 'self'; img-src 'self' data:";

const PAGE = `<!doctype html>
<html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="scan.css">
<title>scan</title></head>
<body class="glass"><button id="opener" type="button">Foto</button>
<script type="module" src="scan-test.js"></script></body></html>`;

// A menu card on a table, drawn here: the lines and where they really are.
function testPage() {
  const W = 768;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  const table = c.createLinearGradient(0, 0, W, H);
  table.addColorStop(0, '#8a5a36');
  table.addColorStop(1, '#3d2517');
  c.fillStyle = table;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(30,14,6,${0.05 + (i % 5) * 0.02})`;
    c.fillRect(0, (i * 47) % H, W, 2 + (i % 4));
  }
  for (const [x, y, r, color] of [[60, 930, 130, '#2f5d3a'], [730, 70, 120, '#d9c7a3']]) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  // The card lies a little askew.
  const angle = -0.045;
  c.translate(W / 2, H / 2);
  c.rotate(angle);
  c.shadowColor = 'rgba(0,0,0,.5)';
  c.shadowBlur = 40;
  c.shadowOffsetY = 20;
  c.fillStyle = '#f6f0e2';
  c.fillRect(-290, -420, 580, 840);
  c.shadowColor = 'transparent';
  c.strokeStyle = '#b08d57';
  c.lineWidth = 3;
  c.strokeRect(-266, -396, 532, 792);
  const lines = [];
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  const turn = (x, y) => [
    Math.round(W / 2 + x * Math.cos(angle) - y * Math.sin(angle)),
    Math.round(H / 2 + x * Math.sin(angle) + y * Math.cos(angle)),
  ];
  for (const [text, y, font, color] of [
    ['Trattoria Sole', -310, 'italic 700 62px Georgia, serif', '#7a2e1d'],
    ['Tagliatelle al Limone 12,50', -175, '500 32px Georgia, serif', '#2b2118'],
    ['Risotto ai Funghi 14,00', -90, '500 32px Georgia, serif', '#2b2118'],
    ['Pizza Margherita 9,50', -5, '500 32px Georgia, serif', '#2b2118'],
    ['Insalata Mista 7,00', 80, '500 32px Georgia, serif', '#2b2118'],
    ['Tiramisù della Casa 6,50', 165, '500 32px Georgia, serif', '#2b2118'],
    ['Heute: frischer Fisch', 300, 'italic 30px Georgia, serif', '#7a2e1d'],
  ]) {
    c.font = font;
    c.fillStyle = color;
    c.fillText(text, 0, y);
    const half = c.measureText(text).width / 2;
    const tall = parseInt(font.match(/(\d+)px/)[1], 10) * 0.55;
    lines.push({ text, quad: [turn(-half, y - tall), turn(half, y - tall), turn(half, y + tall), turn(-half, y + tall)] });
  }
  c.fillStyle = '#b08d57';
  for (const y of [-240, 232]) c.fillRect(-70, y, 140, 2);

  window.photo = canvas.toDataURL('image/jpeg', 0.92);
  window.truth = { width: W, height: H, lines };
  window.calls = [];
  window.mode = { delay: 1800 };
  const find = (url, signal) => new Promise((resolve, reject) => {
    window.calls.push(['find', url === window.photo]);
    signal.addEventListener('abort', () => {
      window.calls.push(['abort']);
      reject(new DOMException('aborted', 'AbortError'));
    });
    setTimeout(() => {
      if (window.mode.error) return reject(new Error(window.mode.error));
      resolve(window.mode.empty ? { width: W, height: H, lines: [] } : { width: W, height: H, lines: window.mode.lines ?? lines });
    }, window.mode.delay);
  });
  window.options = {
    find,
    ask: (text) => window.calls.push(['ask', text, document.querySelector('.scan-root:not(.scan-leaving)') === null]),
    copy: (text) => window.calls.push(['copy', text]),
    translate: (url) => window.calls.push(['translate', url === window.photo, document.querySelector('.scan-root:not(.scan-leaving)') === null]),
  };
  window.frames = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (task) => raf((now) => { window.frames++; task(now); });
}

const SCRIPT = `import { createScan } from './scan.js';
(${testPage})();
window.createScan = createScan;
window.scan = createScan(window.options);
`;

const serve = () => new Promise((resolve, reject) => {
  const server = http.createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const made = { '/scan-test.html': [PAGE, 'text/html'], '/scan-test.js': [SCRIPT, 'text/javascript'] }[name];
    const send = (status, type, data) => {
      response.writeHead(status, { 'Content-Type': type, 'Content-Security-Policy': CSP });
      response.end(data);
    };
    if (made) return send(200, `${made[1]}; charset=utf-8`, made[0]);
    const file = path.join(APP, path.posix.normalize(name));
    fs.readFile(file, (error, data) => send(error ? 404 : 200, TYPES[path.extname(file)] || 'application/octet-stream', error ? '' : data));
  });
  server.on('error', reject);
  server.listen(PORT, '127.0.0.1', () => resolve(server));
});

const out = __dirname + '/../out';
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const errors = [];
  async function open(options = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, ...options });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Kein Netz|kaputt|AbortError/.test(m.text())) errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${PORT}/scan-test.html`);
    await page.waitForFunction(() => window.scan);
    return page;
  }
  const wait = (page, ms) => page.waitForTimeout(ms);
  const show = (page, mode = {}) => page.evaluate((m) => {
    window.mode = { delay: 1800, ...m };
    window.calls = [];
    document.getElementById('opener').focus();
    window.scan.show(window.photo);
  }, mode);
  const state = (page) => page.evaluate(() => document.querySelector('.scan-root:not(.scan-leaving)')?.dataset.state ?? null);
  const until = (page, wanted) => page.waitForFunction((s) => document.querySelector('.scan-root:not(.scan-leaving)')?.dataset.state === s, wanted, { timeout: 15000 });
  const calls = (page) => page.evaluate(() => window.calls);
  const shot = (page, name) => page.screenshot({ path: `${out}/scan-${name}.png` });
  const text = (page, selector) => page.evaluate((s) => document.querySelector(s)?.textContent ?? null, selector);
  const whole = (page) => page.evaluate(() => window.truth.lines.map((l) => l.text).join('\n'));

  // How far each line's button is from where its quad lies on the card (px).
  const misplaced = (page) => page.evaluate(() => {
    const card = document.querySelector('.scan-card').getBoundingClientRect();
    return Math.max(...[...document.querySelectorAll('.scan-line')].map((mark, i) => {
      const { quad } = window.truth.lines[i];
      const xs = quad.map((p) => card.left + p[0] * card.width / window.truth.width);
      const ys = quad.map((p) => card.top + p[1] * card.height / window.truth.height);
      const box = mark.getBoundingClientRect();
      return Math.max(Math.abs(box.left - Math.min(...xs)), Math.abs(box.top - Math.min(...ys)), Math.abs(box.right - Math.max(...xs)), Math.abs(box.bottom - Math.max(...ys)));
    }));
  });
  // Where the middle of a line lies on the screen.
  const spot = (page, i, shift = 0) => page.evaluate(([n, dy]) => {
    const card = document.querySelector('.scan-card').getBoundingClientRect();
    const { quad } = window.truth.lines[n];
    const x = quad.reduce((s, p) => s + p[0], 0) / 4;
    const y = quad.reduce((s, p) => s + p[1], 0) / 4;
    return { x: card.left + x * card.width / window.truth.width, y: card.top + y * card.height / window.truth.height + dy };
  }, [i, shift]);
  const tap = async (page, i, shift) => {
    const { x, y } = await spot(page, i, shift);
    await page.touchscreen.tap(x, y);
    await wait(page, 350);
  };

  // --------------------------------------------------------- the whole course
  let page = await open();
  check('closed at first', !(await page.evaluate(() => window.scan.active() || window.scan.back() || document.querySelector('.scan-root'))));
  await show(page);
  await wait(page, 260);
  await shot(page, 'bloom');
  await wait(page, 700);
  await shot(page, 'sweep');
  check('it is a dialog with a name', await page.locator('[role=dialog][aria-modal=true][aria-label="Text auf dem Foto"]').count() === 1);
  check('while reading: scanning, said aloud', await state(page) === 'scanning' && /wird gelesen/.test(await text(page, '.scan-status[role=status]')));
  check('find gets the photo', (await calls(page)).some((c) => c[0] === 'find' && c[1]));
  check('the sheet is not there yet', !(await page.locator('.scan-sheet').isVisible()));
  check('the app behind is out of reach', await page.evaluate(() => document.getElementById('opener').inert && window.scan.active()));
  const before = await page.evaluate(() => window.frames);
  await wait(page, 300);
  check('the light moves', await page.evaluate(() => window.frames) > before + 4);
  await shot(page, 'sweep2');
  await until(page, 'lighting');
  await wait(page, 420);
  await shot(page, 'lighting');
  await until(page, 'found');
  await wait(page, 260);
  await shot(page, 'rising');
  await wait(page, 1100);
  await shot(page, 'sheet');
  check('every line is lit', await page.locator('.scan-line.scan-lit').count() === 7);
  check('lines lie where their quads are', await misplaced(page) < 2, await misplaced(page));
  check('lines are named for screen readers', (await page.locator('.scan-line').nth(3).getAttribute('aria-label')) === 'Pizza Margherita 9,50');
  check('the sheet shows all the text', await text(page, '.scan-text') === await whole(page) && /7 Zeilen/.test(await text(page, '.scan-hint')));
  check('the sheet has the focus', await page.evaluate(() => document.activeElement?.className === 'scan-title'));
  check('the buttons, in order', (await page.locator('.scan-actions button').allTextContents()).join() === 'Frag dazu,Kopieren,Übersetzen,Fertig');
  const clear = await page.evaluate(() => {
    const card = document.querySelector('.scan-card').getBoundingClientRect();
    const sheet = document.querySelector('.scan-sheet').getBoundingClientRect();
    const close = document.querySelector('.scan-close').getBoundingClientRect();
    return { card: [card.top, card.bottom], sheet: [sheet.top, sheet.bottom], close: close.bottom };
  });
  check('the photo stays in sight above the sheet', clear.card[1] <= clear.sheet[0] && clear.card[0] >= clear.close && clear.sheet[1] <= 844, clear);
  check('the light has stopped drawing', await page.evaluate(async () => {
    const start = window.frames;
    await new Promise((resolve) => setTimeout(resolve, 250));
    return window.frames === start;
  }));
  // (No blur: it would be worked out anew at every picture, and stutter.)
  check('the glass is not blurred', await page.evaluate(() => getComputedStyle(document.querySelector('.scan-sheet')).backdropFilter === 'none'));

  await page.click('.scan-copy');
  check('copy gets all the text and stays open', JSON.stringify((await calls(page)).at(-1)) === JSON.stringify(['copy', await whole(page)]) && await state(page) === 'found');
  check('and says so', await text(page, '.scan-copy') === 'Kopiert');

  const height = await page.evaluate(() => document.querySelector('.scan-sheet').offsetHeight);
  await tap(page, 2);
  check('a tapped line is chosen', await text(page, '.scan-text') === 'Risotto ai Funghi 14,00' && await page.locator('.scan-line[aria-pressed=true]').count() === 1 && /Eine Zeile/.test(await text(page, '.scan-hint')));
  check('the sheet does not jump', await page.evaluate(() => document.querySelector('.scan-sheet').offsetHeight) === height);
  await shot(page, 'picked');
  await page.click('.scan-copy');
  check('copy takes that line only', (await calls(page)).at(-1)[1] === 'Risotto ai Funghi 14,00');
  await tap(page, 2);
  check('tapped again: all', await text(page, '.scan-text') === await whole(page) && !(await page.locator('.scan-line[aria-pressed=true]').count()));
  await tap(page, 6, 14);
  check('a tap close to a line finds it', await text(page, '.scan-text') === 'Heute: frischer Fisch', await text(page, '.scan-text'));
  await tap(page, 6);
  await page.locator('.scan-line').nth(4).focus();
  await page.keyboard.press('Enter');
  check('keys choose a line too', await text(page, '.scan-text') === 'Insalata Mista 7,00');
  await page.click('.scan-ask');
  const asked = (await calls(page)).at(-1);
  check('"Frag dazu": closed first, then the chosen line', asked[0] === 'ask' && asked[1] === 'Insalata Mista 7,00' && asked[2] === true, asked);
  await wait(page, 500);
  check('all gone, the app is back', await page.evaluate(() => !document.querySelector('.scan-root') && !document.getElementById('opener').inert && !window.scan.active() && document.activeElement.id === 'opener'));

  await show(page, { delay: 100 });
  await until(page, 'found');
  await wait(page, 900);
  await page.click('.scan-ask');
  check('without a chosen line "Frag dazu" takes all', (await calls(page)).at(-1)[1] === await whole(page));

  await show(page, { delay: 100 });
  await until(page, 'found');
  await wait(page, 900);
  await page.click('.scan-translate');
  const sentOn = (await calls(page)).at(-1);
  check('"Übersetzen": closed first, with the photo', sentOn[0] === 'translate' && sentOn[1] && sentOn[2], sentOn);

  await show(page, { delay: 100, lines: [{ text: '<img src=x onerror=alert(1)>', quad: [[100, 100], [600, 100], [600, 160], [100, 160]] }] });
  await until(page, 'found');
  await wait(page, 800);
  check('text from the photo stays text', await text(page, '.scan-text') === '<img src=x onerror=alert(1)>' && await page.locator('.scan-root img').count() === 1);
  check('one line is said in the singular', /Eine Zeile erkannt/.test(await text(page, '.scan-status')));
  await page.click('.scan-done');
  await wait(page, 400);
  check('"Fertig" closes', await state(page) === null);

  // A long text scrolls inside the sheet.
  await show(page, {
    delay: 100,
    lines: Array.from({ length: 40 }, (_, i) => ({ text: `Zeile ${i + 1} mit etwas längerem Text darin`, quad: [[60, 30 + i * 24], [700, 30 + i * 24], [700, 48 + i * 24], [60, 48 + i * 24]] })),
  });
  await until(page, 'found');
  await wait(page, 900);
  check('a long text scrolls and the buttons stay', await page.evaluate(() => {
    const box = document.querySelector('.scan-text');
    return box.scrollHeight > box.clientHeight && document.querySelector('.scan-done').getBoundingClientRect().bottom <= innerHeight;
  }));
  await shot(page, 'long');
  await page.setViewportSize({ width: 844, height: 390 });
  await wait(page, 900);
  await shot(page, 'quer');
  check('held sideways: photo beside the sheet, lines still in place', await page.evaluate(() => {
    const card = document.querySelector('.scan-card').getBoundingClientRect();
    const sheet = document.querySelector('.scan-sheet').getBoundingClientRect();
    return card.right <= sheet.left && card.top >= 0 && card.bottom <= innerHeight && sheet.bottom <= innerHeight;
  }));
  await page.context().close();

  // ------------------------------------------------- leaving while it reads
  page = await open();
  await show(page, { delay: 60000 });
  await wait(page, 500);
  await page.click('.scan-close');
  check('close while reading aborts the search', (await calls(page)).some((c) => c[0] === 'abort') && !(await page.evaluate(() => window.scan.active())));
  await wait(page, 400);
  const still = await page.evaluate(() => window.frames);
  await wait(page, 300);
  check('and every loop stops', await page.evaluate(() => window.frames) === still && await state(page) === null);

  await show(page, { delay: 60000 });
  await wait(page, 300);
  check('back() closes it once', await page.evaluate(() => window.scan.back() === true && window.scan.back() === false));
  check('and aborts', (await calls(page)).some((c) => c[0] === 'abort'));
  await show(page, { delay: 60000 });
  await wait(page, 300);
  await page.keyboard.press('Escape');
  check('Escape closes too', !(await page.evaluate(() => window.scan.active())));

  await show(page, { delay: 200 });
  await wait(page, 100);
  await show(page, { delay: 60000 });
  await wait(page, 1900);
  check('a second photo replaces the first', await page.locator('.scan-root').count() === 1 && await state(page) === 'scanning' && await page.evaluate(() => document.getElementById('opener').inert));
  await page.evaluate(() => window.scan.close());
  check('and the app is free afterwards', await page.evaluate(() => !document.getElementById('opener').inert));

  await show(page, { delay: 100 });
  await until(page, 'lighting');
  await page.evaluate(() => window.scan.close());
  await wait(page, 2000);
  check('closed while the lines light up: nothing comes back', await page.locator('.scan-root').count() === 0);

  // ------------------------------------------------------ nothing, or wrong
  await show(page, { delay: 300, empty: true });
  await until(page, 'empty');
  await wait(page, 700);
  await shot(page, 'leer');
  check('no text is said', await text(page, '.scan-note[role=alert]') === 'Auf dem Foto ist kein Text.' && !(await page.locator('.scan-sheet').isVisible()));
  await wait(page, 2800);
  check('and it closes by itself', await page.locator('.scan-root').count() === 0 && !(await page.evaluate(() => window.scan.active())));

  await show(page, { delay: 300, error: 'Kein Netz zum Lesen.' });
  await until(page, 'error');
  await wait(page, 700);
  await shot(page, 'fehler');
  check('an error is said with its message', await text(page, '.scan-note') === 'Kein Netz zum Lesen.');
  await wait(page, 2800);
  check('and it closes by itself too', await page.locator('.scan-root').count() === 0);

  await page.evaluate(() => { window.scan.show('data:image/jpeg;base64,kaputt'); });
  await until(page, 'error');
  check('a broken picture is said', /nicht öffnen/.test(await text(page, '.scan-note')));
  await page.evaluate(() => window.scan.close());

  await page.evaluate(() => {
    window.scan = window.createScan({ ...window.options, translate: undefined });
  });
  await show(page, { delay: 100 });
  await until(page, 'found');
  await wait(page, 900);
  check('without a translator there is no button for it', await page.locator('.scan-translate').count() === 0 && await page.locator('.scan-actions button').count() === 3);
  await shot(page, 'ohne-uebersetzen');
  await page.context().close();

  // ---------------------------------------------------------- calmer wishes
  page = await open({ reducedMotion: 'reduce' });
  await show(page, { delay: 1500 });
  await wait(page, 500);
  await shot(page, 'ruhig-lesen');
  check('reduced motion: no sweep, nothing drifts, only the orb breathes', await page.evaluate(() => window.frames === 0 && document.getAnimations().every((each) => each.animationName === 'scan-calm')));
  await until(page, 'found');
  await wait(page, 100);
  check('the result is simply there', await page.locator('.scan-line.scan-lit').count() === 7 && await page.locator('.scan-sheet').isVisible() && await misplaced(page) < 2);
  await shot(page, 'ruhig');
  await page.click('.scan-close');
  check('and goes at once', await page.locator('.scan-root').count() === 0);
  await page.context().close();

  page = await open();
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  await show(page, { delay: 100 });
  await until(page, 'found');
  await wait(page, 1500);
  check('reduced transparency: solid sheet', await page.evaluate(() => getComputedStyle(document.querySelector('.scan-sheet')).backdropFilter === 'none'));
  await shot(page, 'deckend');
  await page.context().close();

  check('no errors on the pages', !errors.length, errors);
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
})();
