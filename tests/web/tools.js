// The tools from „Was jetzt?“: Kamera, Einkreisen, Scannen, Aufnehmen,
// Prüfsumme, inside the app with a stand-in for the phone, and in a browser.
// (Its own server on port 8789; the camera is Chromium's stand-in.)
const { chromium } = require('playwright');
const { sheet } = require('../nav');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.TOOLS_PORT || 8789);
const APP = process.env.APP || path.join(__dirname, '../../chatbot');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml' };
const serve = () => new Promise((resolve, reject) => {
  const server = http.createServer((request, response) => {
    let name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (name.endsWith('/')) name += 'index.html';
    fs.readFile(path.join(APP, path.posix.normalize(name)), (error, data) => {
      response.writeHead(error ? 404 : 200, { 'Content-Type': TYPES[path.extname(name)] || 'application/octet-stream' });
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

const HASH = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';

// The stand-in for the phone.
function phone(options) {
  localStorage.setItem('age', options.age || 'adult');
  localStorage.setItem('speech-told', '1');
  window.__sent = [];
  const emit = (m) => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
  window.__emit = emit;
  window.GemmaNative = { postMessage(raw) {
    const m = JSON.parse(raw);
    window.__sent.push(m);
    const later = (answer, ms = 30) => setTimeout(() => emit(answer), ms);
    if (m.type === 'status') setTimeout(() => { emit({ type: 'status', state: 'ready', engine: 'gemma' }); emit({ type: 'keys', wikipedia: false, elevenlabs: false, provider: options.provider || 'gemma' }); }, 20);
    if (m.type === 'sees') later({ type: 'sees', id: m.id, can: options.can !== false, provider: options.provider || 'gemma', model: 'x/blind' });
    if (m.type === 'tr.camera') later({ type: 'tr.camera', id: m.id, granted: options.camera !== false });
    if (m.type === 'tr.say') later({ type: 'tr.said', id: m.id }, 200);
    if (m.type === 'tr.save') later({ type: 'tr.saved', id: m.id });
    if (m.type === 'generate') {
      const answer = m.system.includes('Aufnahme') ? '- Das Fest ist im Juni' : '[happy] Das ist eine Tasse.';
      later({ type: 'token', id: m.id, text: answer });
      later({ type: 'done', id: m.id }, 80);
    }
    if (m.type === 'listen') {
      later({ type: 'mic', state: 'listening', level: 0.6, onDevice: true });
      later({ type: 'heard', text: 'Was ist das da?', final: true }, 300);
      later({ type: 'mic', state: 'off' }, 320);
    }
    if (m.type === 'rec.start') {
      if (options.needsOnline && !m.online) return void later({ type: 'rec.state', state: 'needsOnline', onDevice: false });
      later({ type: 'rec.state', state: 'listening', onDevice: !m.online });
      later({ type: 'rec.part', text: 'Wir planen das Fest.' }, 120);
      later({ type: 'rec.partial', text: 'Es ist im' }, 160);
    }
    if (m.type === 'rec.stop') {
      later({ type: 'rec.part', text: 'Es ist im Juni.' });
      later({ type: 'rec.state', state: 'done', onDevice: true }, 60);
    }
    if (m.type === 'sha.pick') {
      later({ type: 'sha.file', name: 'paket.iso', size: 1000000 });
      later({ type: 'sha.progress', done: 500000 }, 60);
      later({ type: 'sha.done', hash: options.hash, size: 1000000 }, 250);
    }
  } };
}

(async () => {
  const server = await serve();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];
  const start = async (options = {}, app = true) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'], acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
    if (app) await page.addInitScript(phone, { hash: HASH, ...options });
    else await page.addInitScript(() => localStorage.setItem('age', 'adult'));
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForTimeout(1200);
    const sent = (type) => page.evaluate((t) => window.__sent.filter((m) => m.type === t), type);
    const back = () => page.evaluate(() => window.appBack());
    const tools = async () => {
      await page.click('#title');
      const names = await page.locator('.now-root .now-tool-name').allTextContents();
      await page.keyboard.press('Escape');
      await page.locator('.now-root').waitFor({ state: 'hidden' });
      return names.join(',');
    };
    return { context, page, sent, back, tools, wait: (ms) => page.waitForTimeout(ms) };
  };
  // A picture made in the page: a pale sheet on a dark table.
  const pictureOf = (page) => page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 900; c.height = 1200;
    const x = c.getContext('2d');
    x.fillStyle = '#3a2a20'; x.fillRect(0, 0, 900, 1200);
    x.fillStyle = '#e9e6de';
    x.beginPath(); [[150, 170], [730, 210], [780, 1010], [110, 980]].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)); x.fill();
    x.fillStyle = '#222'; x.font = '44px serif';
    for (let i = 0; i < 9; i++) x.fillText('Eine Zeile auf dem Blatt', 220, 330 + i * 70);
    return c.toDataURL('image/png').split(',')[1];
  }).then((data) => ({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }));

  // ---------------------------------------------------------------- the menu
  {
    const t = await start();
    check('five tools in „Was jetzt?“', await t.tools() === 'Kamera,Einkreisen,Scannen,Aufnehmen,Prüfsumme');
    check('no permission is asked before a tool is used', !(await t.sent('tr.camera')).length && !(await t.sent('rec.start')).length);

    // ------------------------------------------------------------- the camera
    await sheet(t.page, 'cam');
    await t.wait(900);
    check('the camera is asked for and runs', (await t.sent('tr.camera')).length === 1 && await t.page.evaluate(() => document.querySelector('.kit video').videoWidth > 0));
    check('the chat steps aside', await t.page.evaluate(() => document.querySelector('main').inert && getComputedStyle(document.querySelector('main')).visibility === 'hidden'));
    check('on the phone, it says so', /bleibt auf dem Handy/.test(await t.page.textContent('.kit-privacy')));
    check('nothing is sent while one only looks', !(await t.sent('generate')).length);
    await t.page.click('.kit-send');
    await t.wait(900);
    let asked = (await t.sent('generate')).at(-1);
    check('a tap on send asks „Was ist das?“ with one picture', asked?.text === 'Was ist das?' && asked.image?.startsWith('/9j/') && !asked.history.length, asked && { text: asked.text, image: asked.image?.slice(0, 8) });
    check('the answer stands there', await t.page.textContent('.kit-answer') === 'Das ist eine Tasse.');
    check('it is read aloud', (await t.sent('tr.say')).at(-1)?.text === 'Das ist eine Tasse.', await t.sent('tr.say'));
    await t.page.click('.kit-mic');
    await t.wait(900);
    asked = (await t.sent('generate')).at(-1);
    check('a spoken question goes with the picture of that moment', asked?.text === 'Was ist das da?' && Boolean(asked.image) && asked.history.length === 2, asked && [asked.text, asked.history.length]);
    await t.page.screenshot({ path: `${out}/tools-camera.png` });
    // A finger on the live picture stops it.
    const box = await t.page.locator('.kit-ink:not(.kit-off)').boundingBox();
    const circle = async () => {
      const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
      await t.page.mouse.move(cx + 70, cy);
      await t.page.mouse.down();
      for (let i = 1; i <= 20; i++) await t.page.mouse.move(cx + 70 * Math.cos(i / 20 * 6.3), cy + 60 * Math.sin(i / 20 * 6.3));
      await t.page.mouse.up();
      await t.wait(300);
    };
    await circle();
    check('drawing on the live picture holds it', await t.page.isVisible('.kit-still') && await t.page.textContent('.kit-float') === 'Wieder live');
    await t.page.click('.kit-float');
    await t.wait(700);
    check('and „Wieder live“ goes back', await t.page.isVisible('.kit video') && !(await t.page.isVisible('.kit-still')));
    check('back closes the camera', await t.back() === true);
    await t.wait(400);
    check('and the camera is off', await t.page.evaluate(() => !document.querySelector('.kit video').srcObject && !document.querySelector('main').inert));
    check('then back is the system’s again', await t.back() === false);

    // ------------------------------------------------------------- circling
    await sheet(t.page, 'circle');
    await t.page.setInputFiles('.kit input[type=file]', await pictureOf(t.page));
    await t.wait(700);
    await circle();
    await t.page.click('.kit-send');
    await t.wait(900);
    asked = (await t.sent('generate')).at(-1);
    const size = (data) => t.page.evaluate((url) => new Promise((r) => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = url; }), `data:image/jpeg;base64,${data}`);
    const [w, h] = await size(asked.image);
    check('only the circled part is sent', w >= 400 && h >= 300 && w / h > 0.9 && w / h < 1.5 && /eingekreist/.test(asked.system) && asked.text === 'Was ist das hier?', { w, h, text: asked.text });
    await t.page.click('.kit-float');
    await t.wait(300);
    await t.page.click('.kit-send');
    await t.wait(900);
    asked = (await t.sent('generate')).at(-1);
    check('without the line the whole photo', !/eingekreist/.test(asked.system) && (await size(asked.image))[1] === 1024);
    await t.back();

    // ------------------------------------------------------------- scanning
    await sheet(t.page, 'scan');
    await t.wait(900);
    await t.page.setInputFiles('.kit input[type=file]', await pictureOf(t.page));
    await t.page.locator('.kit-corner').first().waitFor({ state: 'visible' });
    await t.wait(400);
    check('the edges are found', /Stimmt der Rahmen/.test(await t.page.textContent('.kit-view[data-for=corners] .kit-line')), await t.page.textContent('.kit-view[data-for=corners] .kit-line'));
    const handle = await t.page.locator('.kit-corner').first().boundingBox();
    await t.page.mouse.move(handle.x + 28, handle.y + 28);
    await t.page.mouse.down();
    await t.page.mouse.move(handle.x + 40, handle.y + 40);
    await t.page.mouse.up();
    const moved = await t.page.locator('.kit-corner').first().boundingBox();
    check('a corner can be pulled', Math.abs(moved.x - handle.x - 12) < 2 && Math.abs(moved.y - handle.y - 12) < 2, [handle, moved]);
    await t.page.click('.kit-view[data-for=corners] .kit-primary');
    await t.page.locator('.kit-view[data-for=pages]').waitFor({ state: 'visible' });
    const page1 = await t.page.evaluate(() => { const i = document.querySelector('.kit-page'); return [i.naturalWidth, i.naturalHeight]; });
    check('the sheet comes out flat and upright', page1[1] > page1[0] * 1.1 && page1[1] < page1[0] * 1.4, page1);
    await t.page.screenshot({ path: `${out}/tools-scan.png` });
    await t.page.click('[data-filter="sw"]');
    await t.wait(900);
    check('black and white', await t.page.getAttribute('[data-filter="sw"]', 'aria-pressed') === 'true');
    await t.page.click('.kit-view[data-for=pages] .kit-primary');
    await t.wait(300);
    const saved = (await t.sent('tr.save')).at(-1);
    check('a PDF is handed to the phone to save', saved?.mime === 'application/pdf' && /^Scan .*\.pdf$/.test(saved.name) && Buffer.from(saved.data, 'base64').toString('latin1').startsWith('%PDF-1.4'), saved && [saved.name, saved.mime]);
    check('and it says it is saved', await t.page.textContent('#toast') === 'Gespeichert.');
    await t.page.click('.kit-view[data-for=pages] button:has-text("Teilen")');
    await t.wait(200);
    check('or shared', (await t.sent('tr.sharefile')).length === 1);
    check('nothing of it went to a model', (await t.sent('generate')).length === 4);
    await t.back();
    await t.wait(400);
    check('once saved or shared, back leaves at once', !(await t.page.isVisible('.kit')));

    // ------------------------------------------------------------ recording
    await sheet(t.page, 'record');
    check('the consent note is there before it starts', /einverstanden/.test(await t.page.textContent('.kit-consent')) && !(await t.sent('rec.start')).length);
    await t.page.click('.kit-view[data-for=idle] .kit-record');
    await t.wait(900);
    check('it records on the phone only', (await t.sent('rec.start')).at(-1)?.online === false);
    check('the state is plain to see', await t.page.isVisible('.kit-live') && /^0:0\d$/.test(await t.page.textContent('.kit-time')));
    check('and the words appear as they are said', /Wir planen das Fest\. Es ist im/.test(await t.page.textContent('.kit-words')));
    check('the screen stays on', (await t.sent('awake')).at(-1)?.on === true);
    await t.page.screenshot({ path: `${out}/tools-record.png` });
    check('back ends the recording first', await t.back() === true);
    await t.wait(900);
    check('then the words and the summary', await t.page.inputValue('.kit-transcript') === 'Wir planen das Fest. Es ist im Juni.' && /Das Fest ist im Juni/.test(await t.page.textContent('.kit-summary')), await t.page.inputValue('.kit-transcript'));
    const kept = await t.page.evaluate(() => JSON.parse(localStorage.getItem('kit.record')));
    check('both are kept on the device', kept.text.includes('Juni') && kept.summary.includes('Juni'), kept);
    await t.page.click('button:has-text("Text löschen")');
    check('and can be deleted', await t.page.evaluate(() => localStorage.getItem('kit.record')) === null && await t.page.isVisible('.kit-consent'));
    await t.back();

    // ------------------------------------------------------------- checksum
    await sheet(t.page, 'sha');
    await t.page.click('.kit-drop');
    await t.wait(700);
    check('the sum is shown in groups', await t.page.textContent('.kit-hash') === HASH.match(/.{8}/g).join(' '));
    await t.page.fill('.kit-expected', `${HASH.toUpperCase()}  paket.iso`);
    await t.wait(200);
    check('a matching value: yes', await t.page.textContent('.kit-verdict b') === 'Stimmt überein');
    await t.page.screenshot({ path: `${out}/tools-sha.png` });
    await t.page.fill('.kit-expected', HASH.replace('9', '8'));
    check('another value: no', await t.page.textContent('.kit-verdict b') === 'Stimmt nicht überein');
    await t.page.fill('.kit-expected', 'abc');
    check('nonsense is neither', await t.page.textContent('.kit-verdict b') === 'Nicht vergleichbar');
    await t.page.click('button:has-text("VirusTotal")');
    await t.wait(100);
    check('VirusTotal gets the sum and nothing else', (await t.sent('open')).at(-1)?.url === `https://www.virustotal.com/gui/file/${HASH}`, await t.sent('open'));
    check('and unknown is not called safe', /heißt das nicht, dass die Datei sicher ist/.test(await t.page.textContent('.kit-view[data-for=done]')));
    await t.back();
    await t.back();
    // A file shared from another app opens the screen by itself.
    await t.page.evaluate((hash) => { window.__emit({ type: 'sha.file', name: 'geteilt.apk', size: 5 }); window.__emit({ type: 'sha.done', hash, size: 5 }); }, HASH);
    await t.wait(400);
    check('a shared file is worked out at once', await t.page.isVisible('.kit-hash') && /geteilt\.apk/.test(await t.page.textContent('.kit-view[data-for=done] .kit-name')));
    await t.back();
    await t.back();

    // ------------------------------------------------ the photo in the chat
    await t.page.setInputFiles('#file', await pictureOf(t.page));
    await t.wait(700);
    await t.back(); // (the reading of its words)
    await t.wait(700);
    await t.page.click('#photo-circle');
    await t.wait(700);
    check('the chosen photo can be circled', await t.page.isVisible('.kit-still') && !(await t.page.isVisible('#photo')));
    await t.context.close();
  }

  // ------------------------------------------------- what cannot be, is said
  {
    const t = await start({ provider: 'openrouter', can: false });
    await sheet(t.page, 'cam');
    await t.wait(900);
    check('online: where the picture goes is said', /geht das Bild an OpenRouter/.test(await t.page.textContent('.kit-privacy')));
    check('a model that cannot see is named', /x\/blind.*kann keine Bilder sehen/.test(await t.page.textContent('.kit-answer')));
    await t.page.click('.kit-send');
    await t.wait(500);
    check('and no picture is sent to it', !(await t.sent('generate')).length);
    await t.context.close();
  }
  {
    const t = await start({ camera: false, needsOnline: true });
    await sheet(t.page, 'cam');
    await t.wait(600);
    check('without the camera a photo can be chosen', /Ohne Erlaubnis keine Kamera/.test(await t.page.textContent('.kit-why')) && await t.page.isVisible('.kit-pick'));
    await t.back();
    await sheet(t.page, 'record');
    await t.page.click('.kit-view[data-for=idle] .kit-record');
    await t.wait(500);
    check('another recognition only after a yes', /Ton verlässt das Handy/.test(await t.page.textContent('.kit-view[data-for=consent]')) && (await t.sent('rec.start')).length === 1);
    await t.page.click('.kit-view[data-for=consent] .kit-primary');
    await t.wait(500);
    check('and then it says where the sound goes', (await t.sent('rec.start')).at(-1).online === true && /geht an die Spracherkennung/.test(await t.page.textContent('.kit-privacy')));
    await t.page.evaluate(() => {
      window.__emit({ type: 'rec.part', text: 'Hallo zusammen.' });
      window.__emit({ type: 'rec.state', state: 'done', onDevice: false, error: '' });
    });
    await t.wait(500);
    check('afterwards it does not claim the sound stayed', await t.page.textContent('.kit-rec .kit-privacy') === 'Der Ton ging an die Spracherkennung', await t.page.textContent('.kit-rec .kit-privacy'));
    await t.context.close();
  }

  // -------------------------------------------------------------------- ages
  {
    const t = await start({ age: 'kid' });
    check('up to 12 there are no tools', await t.tools() === '');
    await t.page.evaluate(() => window.__emit({ type: 'sha.file', name: 'x', size: 1 }));
    await t.wait(300);
    check('and a shared file opens nothing', !(await t.page.isVisible('.kit')) && (await t.sent('sha.stop')).length === 1);
    await t.context.close();
  }
  {
    const t = await start({ age: 'teen', provider: 'openrouter', needsOnline: true });
    await sheet(t.page, 'sha');
    await t.page.click('.kit-drop');
    await t.wait(700);
    check('under 18 nothing leads to the web', !(await t.page.isVisible('button:has-text("VirusTotal")')));
    await t.back();
    await t.back();
    await sheet(t.page, 'record');
    await t.page.click('.kit-view[data-for=idle] .kit-record');
    await t.wait(500);
    check('and no sound leaves the phone', /nur/.test(await t.page.textContent('.kit-view[data-for=consent]')) && !(await t.page.isVisible('.kit-view[data-for=consent] .kit-primary')));
    await t.context.close();
  }

  // ------------------------------------------------------------- in a browser
  {
    const t = await start({}, false);
    check('a browser has no recording', await t.tools() === 'Kamera,Einkreisen,Scannen,Prüfsumme');
    await sheet(t.page, 'sha');
    await t.page.setInputFiles('.kit input[type=file]', { name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('test') });
    await t.wait(700);
    check('the sum is worked out in the page', (await t.page.textContent('.kit-hash')).replace(/ /g, '') === HASH, await t.page.textContent('.kit-hash'));
    await t.page.click('.kit .tr-round');
    await sheet(t.page, 'scan');
    await t.page.setInputFiles('.kit input[type=file]', await pictureOf(t.page));
    await t.page.locator('.kit-view[data-for=corners] .kit-primary').click();
    await t.page.locator('.kit-view[data-for=pages]').waitFor({ state: 'visible' });
    await t.back();
    check('unsaved pages are not lost by one tap back', await t.page.isVisible('.kit-view[data-for=pages]') && /Noch nicht gespeichert/.test(await t.page.textContent('#toast')));
    const [download] = await Promise.all([t.page.waitForEvent('download'), t.page.click('.kit-view[data-for=pages] .kit-primary')]);
    const pdf = fs.readFileSync(await download.path());
    check('a browser downloads the PDF', pdf.subarray(0, 8).toString() === '%PDF-1.4' && pdf.length > 10000, pdf.length);
    await t.context.close();
  }

  console.log('errors:', errors);
  await browser.close();
  server.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
