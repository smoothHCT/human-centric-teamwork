// Wiping a sheet away (chatbot/swipe.js) with real touches, on a page of its own.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.SWIPE_PORT || 8790);
const APP = process.env.APP || path.join(__dirname, '../../chatbot');

const PAGE = `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,">
<link rel="stylesheet" href="t.css"></head><body>
<dialog id="sheet"><h2 id="head">Kopf</h2><div id="list"></div><input id="range" type="range"></dialog>
<script type="module" src="t.js"></script></body></html>`;
const STYLE = `
dialog { margin: auto auto 0; width: 100%; max-width: 100%; height: 500px; border: 0; padding: 0; }
#head { height: 60px; margin: 0; touch-action: none; }
#list { height: 360px; overflow-y: auto; overscroll-behavior: contain; }
#list button { display: block; width: 100%; height: 60px; }
`;
const SCRIPT = `
import { swipeClose } from './swipe.js';
const sheet = document.getElementById('sheet');
window.__closed = 0;
window.__clicked = 0;
for (let i = 0; i < 30; i++) {
  const b = document.createElement('button');
  b.textContent = 'Zeile ' + i;
  b.addEventListener('click', () => window.__clicked++);
  document.getElementById('list').append(b);
}
swipeClose(sheet, () => { window.__closed++; sheet.close(); });
window.show = () => { document.getElementById('list').scrollTop = 0; sheet.showModal(); };
`;
const VIRTUAL = { '/t.html': [PAGE, 'text/html'], '/t.css': [STYLE, 'text/css'], '/t.js': [SCRIPT, 'text/javascript'] };

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };

(async () => {
  const server = http.createServer((request, response) => {
    const url = request.url.split('?')[0];
    const [body, type] = VIRTUAL[url] ?? (url === '/swipe.js' ? [fs.readFileSync(path.join(APP, 'swipe.js')), 'text/javascript'] : [null, '']);
    if (body === null) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { 'content-type': `${type}; charset=utf-8` });
    response.end(body);
  }).listen(PORT, '127.0.0.1');
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${PORT}/t.html`);
  const touch = await context.newCDPSession(page);
  const send = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  // A finger from (x, y) by (dx, dy), in steps of `pause` ms.
  const wipe = async (x, y, dx, dy, pause = 30, steps = 10) => {
    await send('touchStart', x, y);
    for (let i = 1; i <= steps; i++) {
      await send('touchMove', x + dx * i / steps, y + dy * i / steps);
      await page.waitForTimeout(pause);
    }
    await send('touchEnd');
    await page.waitForTimeout(700);
  };
  const state = () => page.evaluate(() => ({
    open: document.getElementById('sheet').open,
    closed: window.__closed,
    clicked: window.__clicked,
    scrolled: document.getElementById('list').scrollTop,
    left: document.getElementById('sheet').style.translate,
  }));
  const fresh = async () => {
    await page.evaluate(() => { document.getElementById('sheet').close(); window.__closed = 0; window.__clicked = 0; window.show(); });
    await page.waitForTimeout(100);
    return page.locator('#list').boundingBox();
  };

  let list = await fresh();
  await wipe(195, list.y + 80, 0, 260);
  let now = await state();
  check('wiped down on its content, the sheet closes', !now.open && now.closed === 1, now);
  check('nothing is pressed by the wipe', now.clicked === 0, now);

  list = await fresh();
  now = await state();
  check('opened again it stands where it belongs', now.open && !now.left, now);

  await wipe(195, list.y + 80, 0, 50, 60);
  now = await state();
  check('a short slow pull springs back', now.open && !now.closed && !now.left, now);

  await wipe(195, list.y + 80, 0, 100, 1, 2); // (two quick steps, well short of the distance)
  now = await state();
  check('a quick flick closes it even from a short way', !now.open && now.closed === 1, now);

  list = await fresh();
  await wipe(195, list.y + 300, 0, -220);
  now = await state();
  check('upwards it scrolls as before', now.open && now.scrolled > 50 && !now.closed, now);

  await wipe(195, list.y + 60, 0, 200);
  now = await state();
  check('further down in the list a pull scrolls back and does not close', now.open && !now.closed, now);

  list = await fresh();
  await wipe(100, list.y + 80, 230, 60);
  now = await state();
  check('sideways is not a wipe away', now.open && !now.closed && !now.left, now);

  const range = await page.locator('#range').boundingBox();
  await wipe(range.x + 20, range.y + range.height / 2, 0, 200);
  now = await state();
  check('a slider keeps the finger', now.open && !now.closed, now);

  list = await fresh();
  await page.touchscreen.tap(195, list.y + 30);
  await page.waitForTimeout(200);
  now = await state();
  check('a tap still presses', now.clicked === 1 && now.open, now);

  const head = await page.locator('#head').boundingBox();
  await wipe(195, head.y + 20, 0, 260);
  now = await state();
  check('at its head it closes too', !now.open && now.closed === 1, now);

  check('no errors', !errors.length, errors);
  await browser.close();
  server.close();
  if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
  console.log('all passed');
})();
