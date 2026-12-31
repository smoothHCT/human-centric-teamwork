// The scan of a chosen photo and the sheet „Was jetzt?“, inside the app, with a
// stand-in for the phone.
const { chromium } = require('playwright');
const { sheet, menu } = require('../nav');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.SH_PORT || 8788);
const APP = process.env.APP || path.join(__dirname, '../../chatbot');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary' };
// A server of its own: it must not be answered by anyone else's old files.
const serve = () => new Promise((resolve, reject) => {
  const server = http.createServer((request, response) => {
    let name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (name.endsWith('/')) name += 'index.html';
    const file = path.join(APP, path.posix.normalize(name));
    fs.readFile(file, (error, data) => {
      response.writeHead(error ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      response.end(error ? '' : data);
    });
  });
  server.on('error', reject);
  server.listen(PORT, '127.0.0.1', () => resolve(server));
});
const out = __dirname + '/../out';
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const errors = [];
  const server = await serve();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('age', 'adult');
    window.__sent = [];
    const emit = (m) => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
    window.GemmaNative = { postMessage(raw) {
      const m = JSON.parse(raw);
      window.__sent.push(m);
      if (m.type === 'status') setTimeout(() => { emit({ type: 'status', state: 'ready', engine: 'gemma' }); emit({ type: 'keys', wikipedia: true, elevenlabs: false, provider: 'gemma' }); }, 20);
      if (m.type === 'tr.scan') setTimeout(() => emit({ type: 'tr.scanned', id: m.id, width: 800, height: 600, lines: window.__none ? [] : [
        { text: 'Trattoria Sole', quad: [[100,80],[500,80],[500,140],[100,140]] }, { text: 'Pizza 9,50', quad: [[100,200],[400,200],[400,250],[100,250]] },
      ] }), 700);
      if (m.type === 'generate') { setTimeout(() => emit({ type: 'token', id: m.id, text: '[happy] Gern.' }), 50); setTimeout(() => emit({ type: 'done', id: m.id }), 150); }
    } };
  });
  await page.goto(`http://127.0.0.1:${PORT}/`); await page.waitForTimeout(2500);
  const picture = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2250; const x = c.getContext('2d'); x.fillStyle = '#f4ecd8'; x.fillRect(0,0,3000,2250); x.fillStyle = '#512'; x.font = 'bold 200px serif'; x.fillText('Trattoria Sole', 370, 500); x.font = '150px serif'; x.fillText('Pizza 9,50', 370, 900); return c.toDataURL('image/png').split(',')[1]; });
  const pick = () => page.setInputFiles('#file', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') });
  await pick(); await page.waitForTimeout(500);
  check('the scan opens by itself', await page.isVisible('[role=dialog][class*=scan]'));
  const sent = await page.evaluate(() => window.__sent.filter((m) => m.type === 'tr.scan'));
  const size = await page.evaluate((url) => new Promise((r) => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = url; }), sent[0]?.image);
  check('a sharp copy is read on the phone', sent.length === 1 && size[0] === 2048, size);
  await page.screenshot({ path: `${out}/shell-scan.png` });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${out}/shell-scan-sheet.png` });
  check('the Android back key closes it', await page.evaluate(() => window.appBack()) === true);
  await page.waitForTimeout(900);
  check('the photo stays chosen', await page.isVisible('#photo img'));
  await pick(); await page.waitForTimeout(4200);
  await page.getByRole('button', { name: 'Frag dazu' }).click(); await page.waitForTimeout(900);
  check('„Frag dazu“ keeps the text beside the photo, the field stays free', await page.inputValue('#input') === '' && /2 Zeilen/.test(await page.textContent('#photo-text')) && await page.isVisible('#input'), await page.textContent('#photo-text'));
  await page.screenshot({ path: `${out}/shell-scan-ask.png` });
  await page.fill('#input', 'Was kostet die Pizza?'); await page.click('#send'); await page.waitForTimeout(900);
  const asked = await page.evaluate(() => window.__sent.filter((m) => m.type === 'generate').at(-1));
  check('the model gets the writing together with the question', /Auf dem Foto steht:\n„Trattoria Sole\nPizza 9,50“\n\nWas kostet die Pizza\?/.test(asked?.text) && Boolean(asked.image), asked?.text);
  check('and the chip is gone with the photo', !(await page.isVisible('#photo-text')) && !(await page.isVisible('#photo')));
  await page.waitForTimeout(600);
  await pick(); await page.waitForTimeout(4200);
  await page.getByRole('button', { name: 'Übersetzen' }).click(); await page.waitForTimeout(1500);
  check('„Übersetzen“ takes the photo to the translator', await page.evaluate(() => window.__sent.some((m) => m.type === 'tr.read')) && await page.isVisible('.translator, .tr-cam, body.translating'), await page.evaluate(() => window.__sent.map((m) => m.type).join()));
  await page.screenshot({ path: `${out}/shell-scan-translate.png` });
  await page.evaluate(() => { while (window.appBack()); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { window.__none = true; });
  await pick(); await page.waitForTimeout(6000);
  check('a photo without writing closes again by itself', !(await page.isVisible('[role=dialog][class*=scan]')) && await page.isVisible('#photo img'));
  // ------------------------------------------------------------- „Was jetzt?“
  const names = () => page.locator('.now-root :is(.now-tile-name, .now-name)').allTextContents();
  await page.click('#title'); await page.waitForTimeout(800);
  check('the sheet holds everything', (await names()).join() === 'Foto hinzufügen,Lernen,Übersetzen,Recherche,Notizbücher,Logbuch,Neuer Chat,Frühere Gespräche,Persönlichkeit,Freund-Modus,Über dich,Einstellungen,Tasche,Altersgruppe', await names());
  await page.screenshot({ path: `${out}/shell-sheet.png` });
  check('the Android back key closes it', await page.evaluate(() => window.appBack()) === true);
  await page.waitForTimeout(700);
  await sheet(page, 'friend'); await page.waitForTimeout(900);
  check('it switches friend mode on', await page.evaluate(() => Object.values(localStorage).some((value) => /"friend":\{[^}]*"on":true/.test(value))), await page.evaluate(() => localStorage.getItem('memory')));
  await sheet(page, 'notebook'); await page.waitForTimeout(900);
  check('and opens the notebooks', await page.isVisible('.nb'));
  await page.evaluate(() => window.appBack()); await page.waitForTimeout(700);
  await page.fill('#input', '/'); await page.waitForTimeout(300);
  check('a typed slash offers Deep Research only', (await page.locator('#command-hint button').allTextContents()).join('|').startsWith('/DeepResearch') && await page.locator('#command-hint button').count() === 1);
  await page.fill('#input', '');
  check('no errors', !errors.length, errors);
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
})();
