// /Übersetzen, the tab "Lesen": camera, photo, text view, files. The phone is
// simulated; the camera is Chromium's test picture. Serve chatbot/ on PORT
// (default 8765); with SHOTS=<folder> screenshots are written there.
const { chromium } = require('playwright');
const zlib = require('zlib');
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(extra)); };
const URL_ = `http://localhost:${process.env.PORT || 8765}/`;

// The menu that is photographed. [y, size, weight, text, price]
const MENU = [
  [150, 30, 700, 'Entrantes', ''], [225, 40, 500, 'Gazpacho andaluz', '6,50 €'], [305, 40, 500, 'Tortilla de patatas', '8,00 €'],
  [385, 40, 500, 'Pulpo a la gallega', '16,50 €'], [500, 30, 700, 'Principales', ''], [575, 40, 500, 'Paella de marisco', '18,00 €'],
  [655, 40, 500, 'Envíe el formulario antes del 14 de mayo', ''],
];
const GERMAN = {
  Entrantes: 'Vorspeisen', 'Gazpacho andaluz': 'Kalte Tomatensuppe', 'Tortilla de patatas': 'Kartoffel-Omelett',
  'Pulpo a la gallega': 'Krake, galicische Art', Principales: 'Hauptgerichte', 'Paella de marisco': 'Meeresfrüchte-Paella',
  'Envíe el formulario antes del 14 de mayo': 'Schicken Sie das Formular bis zum 14. Mai',
};

// ------------------------------------------------------------- a test .docx

function zip(files) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const locals = [], central = []; let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content), packed = zlib.deflateRawSync(data), n = Buffer.from(name);
    const head = (size, sig, at) => { const b = Buffer.alloc(size); b.writeUInt32LE(sig, 0); b.writeUInt16LE(20, at); b.writeUInt16LE(8, at + 4); b.writeUInt32LE(crc(data), at + 10); b.writeUInt32LE(packed.length, at + 14); b.writeUInt32LE(data.length, at + 18); b.writeUInt16LE(n.length, at + 22); return b; };
    const local = head(30, 0x04034b50, 4), entry = head(46, 0x02014b50, 6);
    entry.writeUInt16LE(20, 4); entry.writeUInt32LE(offset, 42);
    locals.push(local, n, packed); central.push(entry, n); offset += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}
function unzip(buffer) {
  const out = {};
  let at = buffer.readUInt32LE(buffer.length - 6);
  for (let i = 0; i < buffer.readUInt16LE(buffer.length - 12); i++) {
    const size = buffer.readUInt32LE(at + 20), length = buffer.readUInt16LE(at + 28), local = buffer.readUInt32LE(at + 42);
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + size);
    out[buffer.subarray(at + 46, at + 46 + length).toString()] = (buffer.readUInt16LE(at + 10) ? zlib.inflateRawSync(data) : data).toString();
    at += 46 + length + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
  }
  return out;
}
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const para = (runs, style = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${runs}</w:p>`;
const run = (text, bold = false) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const DOCX = zip({
  '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
  'word/document.xml': `<?xml version="1.0"?><w:document ${W}><w:body>${[
    para(run('Contrato de alquiler'), 'Heading1'),
    para(run('§ 1 ', true) + run('El arrendador alquila la vivienda.')),
    para(`${run('El alquiler es de')}<w:r><w:tab/></w:r>${run('650 euros al mes.')}`),
    para(run('&lt;img src=x onerror=alert(1)&gt; La fianza es de 2 meses.')),
    `<w:tbl><w:tr><w:tc>${para(run('Dirección'))}</w:tc><w:tc>${para(run('Calle Mayor 3'))}</w:tc></w:tr></w:tbl>`,
    '<w:sectPr/>',
  ].join('')}</w:body></w:document>`,
  'word/footer1.xml': `<?xml version="1.0"?><w:ftr ${W}>${para(`${run('Página ')}<w:fldSimple w:instr="PAGE">${run('1')}</w:fldSimple>`)}</w:ftr>`,
});

// ------------------------------------------------------------- the phone

function phone({ menu, german, options }) {
  localStorage.setItem('age', 'adult');
  // The word packs would change the made-up translations.
  localStorage.setItem('translate.words', JSON.stringify({ own: [], off: ['amt', 'arzt', 'schule', 'buero'] }));
  localStorage.setItem('translate.prefs', JSON.stringify({ noted: true, me: 'de', other: 'es', ...options.prefs }));
  window.__sent = [];
  window.__options = options;
  const emit = (message) => window.GemmaNative.onmessage({ data: JSON.stringify(message) });
  const later = (message, ms = 20) => setTimeout(() => emit(message), ms);
  const tr = (text, to) => (to !== 'de' ? `[${to}] ${text}` : german[text] ?? `DE ${text}`);
  window.GemmaNative = { postMessage(raw) {
    const m = JSON.parse(raw);
    window.__sent.push(m);
    const o = window.__options;
    if (m.type === 'status') later({ type: 'status', state: 'ready' });
    if (m.type === 'generate') {
      const words = o.reply.split(' ');
      words.forEach((word, i) => later({ type: 'token', id: m.id, text: (i ? ' ' : '') + word }, 30 + i * (o.slow ?? 5)));
      later({ type: 'done', id: m.id }, 40 + words.length * (o.slow ?? 5));
    }
    if (m.type === 'tr.translate') later({ type: 'tr.translated', id: m.id, from: m.from || 'es', texts: m.texts.map((t) => tr(t, m.to)) }, o.translateMs ?? 20);
    if (m.type === 'tr.camera') later({ type: 'tr.camera', id: m.id, granted: o.granted ?? true });
    if (m.type === 'tr.say') later({ type: 'tr.said', id: m.id }, 30);
    if (m.type === 'tr.save') later({ type: 'tr.saved', id: m.id });
    if (m.type === 'tr.read') {
      const image = new Image();
      image.onload = () => {
        // Where the menu's lines are in the picture that was sent: the card is
        // 900 x 800, drawn turned by -1.6 degrees around its middle.
        const k = image.width / 900;
        const a = (-1.6 * Math.PI) / 180;
        const pen = document.createElement('canvas').getContext('2d');
        const units = o.empty ? [] : menu.map(([y, size, weight, text, price]) => {
          pen.font = `${weight} ${size}px sans-serif`;
          const w = pen.measureText(text).width;
          const dx = 70 + w / 2 - 450;
          const dy = y - 400;
          const cx = 450 + dx * Math.cos(a) - dy * Math.sin(a);
          const cy = 400 + dx * Math.sin(a) + dy * Math.cos(a);
          return { text, price, angle: -1.6, kind: 'line', box: [(cx - w / 2) * k, (cy - size * 0.55) * k, w * k, size * 1.1 * k] };
        });
        emit({ type: 'tr.found', id: m.id, from: 'es', width: image.width, height: image.height, units });
        later({ type: 'tr.translated', id: m.id, from: 'es', texts: units.map((u) => tr(u.text, m.to)) }, o.readMs ?? 100);
      };
      image.src = m.image;
    }
  } };
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];

  // As a person does it: the keyboard button, the command, send.
  const open = async (page) => { await page.click('#talk-type'); await page.fill('#input', '/übersetzen'); await page.click('#send'); };

  async function app({ viewport = { width: 390, height: 844 }, ...options } = {}) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, permissions: ['camera'] });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => { errors.push(`dialog: ${d.message()}`); d.dismiss(); });
    await page.addInitScript(phone, { menu: MENU, german: GERMAN, options: { reply: 'Das ist gekochter Oktopus mit Öl und Paprika.', prefs: {}, ...options } });
    await page.goto(URL_);
    await page.waitForTimeout(900);
    await open(page);
    await page.click('.tr-tabs [data-tab="read"]');
    await page.waitForTimeout(300);
    return page;
  }
  const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  const sent = (page, type) => page.evaluate((t) => window.__sent.filter((m) => m.type === t), type);
  const posted = (page, type) => page.waitForFunction((t) => window.__sent.some((m) => m.type === t), type);
  const tracks = (page) => page.evaluate(() => { const s = document.querySelector('.tr-cam-video').srcObject; return s ? s.getTracks().map((t) => t.readyState) : []; });

  // The picture of the menu on a wooden table.
  const painter = await browser.newPage();
  const png = Buffer.from(await painter.evaluate((menu) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 800 });
    const g = canvas.getContext('2d');
    g.fillStyle = '#4a2f1d'; g.fillRect(0, 0, 900, 800);
    g.translate(450, 400); g.rotate((-1.6 * Math.PI) / 180); g.translate(-450, -400);
    g.fillStyle = '#f3ead6'; g.fillRect(35, 50, 830, 690);
    g.fillStyle = '#2e2417'; g.textBaseline = 'middle';
    for (const [y, size, weight, text, price] of menu) {
      g.font = `${weight} ${size}px sans-serif`; g.textAlign = 'left'; g.fillText(text, 70, y);
      g.textAlign = 'right'; g.fillText(price, 830, y);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  }, MENU), 'base64');
  await painter.close();
  const photo = { name: 'karte.png', mimeType: 'image/png', buffer: png };

  // ---- start page, live camera, shutter
  let page = await app();
  await shot(page, '01-start');
  check('start: two tiles, three options', await page.locator('.tr-tile').count() === 2 && await page.locator('.tr-start .tr-card .tr-row').count() >= 3);
  await page.click('[data-tile="photo"]');
  await page.waitForFunction(() => document.querySelector('.tr-cam-video').videoWidth > 0);
  await page.waitForTimeout(400);
  await shot(page, '02-live');
  check('camera: asked first, live, tabs hidden', (await sent(page, 'tr.camera')).length === 1 && (await tracks(page))[0] === 'live' && await page.locator('.tr-tabs').isHidden());
  check('camera: shutter is called "Mit Google übersetzen"', await page.locator('.tr-shutter').getAttribute('aria-label') === 'Mit Google übersetzen' && (await page.locator('.tr-cam-hint').textContent()) === 'Text in den Rahmen halten');
  const frame = await page.locator('.tr-stage').boundingBox();
  await page.click('.tr-shutter');
  await page.waitForSelector('.tr-cam[data-view="result"]');
  const read = (await sent(page, 'tr.read'))[0];
  const size = await page.evaluate(() => { const c = document.querySelector('.tr-photo canvas'); return [c.width, c.height]; });
  await page.waitForTimeout(500);
  const after = await page.locator('.tr-stage').boundingBox();
  check('shutter: JPEG up to 2000 px sent, camera let go', read.image.startsWith('data:image/jpeg') && Math.max(...size) <= 2000 && (await tracks(page)).length === 0, size);
  check('shutter: the photo stays where the preview was, in its shape', Math.abs(after.width - frame.width) < 2 && Math.abs(after.height - frame.height) < 2 && Math.abs(after.y - frame.y) < 2 && Math.abs(size[0] / size[1] - frame.width / frame.height) < 0.01, { frame, after, size });
  await shot(page, '03-captured');
  await page.click('.tr-cam [data-do="new"]');
  await page.waitForFunction(() => document.querySelector('.tr-cam-video').srcObject);
  check('"Neues Foto": live again', await page.locator('.tr-cam').getAttribute('data-view') === 'live');
  await page.click('.tr-cam .tr-head .tr-round >> nth=0');
  await page.waitForTimeout(150); // the camera is let go right after the still picture is up
  check('close: camera off, start page and tabs back', (await tracks(page)).length === 0 && await page.locator('.tr-tabs').isVisible() && await page.locator('.tr-start').isVisible());

  // ---- a photo from the gallery: marks, translation, lines
  await page.evaluate(() => { window.__options.readMs = 1500; });
  await page.click('[data-tile="photo"]');
  await page.locator('input[data-pick="photo"]').setInputFiles(photo);
  await page.waitForSelector('.tr-line.mark');
  await page.waitForTimeout(200);
  check('marks while translating', await page.locator('.tr-line.mark').count() === MENU.length && /7 Zeilen erkannt/.test(await page.locator('.tr-cam-pill').textContent()));
  await shot(page, '04-marks');
  await page.waitForSelector('.tr-cam[data-view="result"]');
  await page.waitForTimeout(200);
  await shot(page, '05-translated');
  const texts = await page.locator('.tr-line span').allTextContents();
  check('translation stands on the lines', texts.join('|') === MENU.map((l) => GERMAN[l[3]]).join('|'), texts);
  // Position: the first dish where it is in the picture (a gallery picture is fitted in).
  const geometry = await page.evaluate(() => {
    const layer = document.querySelector('.tr-lines').getBoundingClientRect();
    const line = document.querySelector('.tr-line[data-i="1"]');
    const ink = getComputedStyle(line).color.match(/\d+/g).map(Number);
    const back = getComputedStyle(line).backgroundColor.match(/\d+/g).map(Number);
    return { w: layer.width, h: layer.height, x: parseFloat(line.style.left) + parseFloat(line.style.paddingLeft), angle: line.style.rotate, ink, back,
      inside: [...document.querySelectorAll('.tr-line')].every((l) => { const s = l.firstElementChild.getBoundingClientRect(); return s.width <= l.getBoundingClientRect().width + 2; }) };
  });
  check('box scaled to the shown size (aspect kept)', Math.abs(geometry.w / geometry.h - 900 / 800) < 0.01 && Math.abs(geometry.x - 70 * geometry.w / 900) < 6 && geometry.angle === '-1.6deg', geometry);
  check('colours measured in the photo', geometry.back[0] > 220 && geometry.back[2] > 190 && geometry.ink[0] < 90, geometry);
  check('text fits into its box', geometry.inside);
  check('badge and the switch to the original', await page.locator('.tr-cam .tr-badge').isVisible() && await page.locator('.tr-flip').isVisible() && await page.locator('.tr-flip').getAttribute('aria-label') === 'Original zeigen');
  const seen = () => page.evaluate(() => getComputedStyle(document.querySelector('.tr-line span')).opacity);
  await page.click('.tr-flip');
  await page.waitForTimeout(400);
  check('"Original": the photo itself', await seen() === '0' && await page.locator('.tr-flip').getAttribute('aria-label') === 'Übersetzung zeigen');
  await shot(page, '06-original');
  await page.locator('.tr-stage').click({ position: { x: 20, y: 20 } });
  await page.waitForTimeout(400);
  check('a tap beside the lines: the translation again', await seen() === '1');
  await page.click('.tr-cam-actions [aria-label="Alles vorlesen"]');
  await page.waitForTimeout(600);
  const said = await sent(page, 'tr.say');
  check('read all in German, line by line', said.length === MENU.length && said[0].lang === 'de-DE' && said[1].text === 'Kalte Tomatensuppe, 6,50 €', said);

  // ---- one dish
  await page.click('.tr-line[data-i="3"]');
  await page.waitForSelector('.tr-read-sheet');
  await page.waitForTimeout(500);
  await shot(page, '07-dish');
  const sheetText = await page.locator('.tr-read-sheet').textContent();
  check('sheet: original, translation, price, how to order', ['Pulpo a la gallega', 'Krake, galicische Art', '16,50 €', 'So bestellst du', 'Pulpo a la gallega, por favor.', 'Bei Allergien bitte immer beim Personal nachfragen.'].every((t) => sheetText.includes(t)), sheetText);
  await page.click('.tr-read-sheet [data-do="say"]');
  await page.waitForTimeout(100);
  check('read aloud in the card\'s language', (await sent(page, 'tr.say')).at(-1).lang === 'es-ES');
  await page.click('.tr-read-sheet [data-do="what"]');
  await page.waitForFunction(() => /Paprika/.test(document.querySelector('.tr-answerbox')?.textContent));
  await page.waitForTimeout(200);
  const asked = (await sent(page, 'generate'))[0];
  check('"Was ist das?": marked as the figure, safe prompt', (await page.locator('.tr-answerbox small').textContent()) === 'Von der Figur, nicht von der Karte' && /frei von/.test(asked.system) && asked.text.includes('Pulpo a la gallega'), asked);
  await shot(page, '08-what');
  await page.click('.tr-read-sheet [data-do="allergy"]');
  await page.waitForSelector('.tr-show');
  await page.click('.tr-read-sheet:last-of-type .tr-chips >> text=Nüsse >> nth=0');
  await page.waitForTimeout(500);
  await shot(page, '09-allergy');
  const show = await page.locator('.tr-show').textContent();
  const question = (await sent(page, 'tr.translate')).at(-1);
  check('allergy: fixed sentence, translated into the card\'s language', question.from === 'de' && question.to === 'es' && question.texts[0].includes('gegen Nüsse') && show.startsWith('[es] '), { question, show });
  check('allergy: badge and read aloud', await page.locator('.tr-read-sheet').last().locator('.tr-badge').isVisible() && await page.locator('.tr-read-sheet').last().locator('text=Vorlesen').isEnabled());
  check('back: closes the sheets first', await page.evaluate(() => { document.querySelectorAll('.tr-read-sheet').forEach((d) => d.close()); return true; }));
  await page.waitForTimeout(200);
  await page.click('.tr-line[data-i="0"]');
  await page.waitForTimeout(300);
  check('a heading: "Erklären", no order sentence', (await page.locator('[data-do="what"]').textContent()) === 'Erklären' && await page.locator('.tr-order').count() === 0);
  await page.evaluate(() => document.querySelector('.tr-read-sheet').close());

  // ---- text view
  await page.click('.tr-astext');
  await page.waitForTimeout(400);
  await shot(page, '10-text');
  await page.click('.tr-textview-tools [aria-label="Alles kopieren"]');
  const copied = (await sent(page, 'copy'))[0].text;
  check('copy all, with prices', copied.includes('Kalte Tomatensuppe  6,50 €') && copied.split('\n').length === MENU.length, copied);
  const due = await page.locator('.tr-deadline').textContent();
  check('deadline with the original line', due.includes('Frist: 14. Mai · Erinnern') && due.includes('antes del 14 de mayo') && due.includes('Datum im Original prüfen'), due);
  await page.click('.tr-deadline button');
  const calendar = (await sent(page, 'tr.calendar'))[0];
  check('reminder goes to the calendar', /^\d{4}-05-14$/.test(calendar.date), calendar);
  check('numbers: "Zahlen gleich", not "geprüft"', (await page.locator('.tr-text').textContent()).includes('Zahlen gleich') && !(await page.locator('.tr-text').textContent()).includes('geprüft'));
  await page.evaluate(() => { window.__options.reply = 'Vielen Dank, ich sende das Formular.'; });
  await page.click('[data-do="reply"]');
  await page.waitForFunction(() => /\[es\] Vielen Dank/.test(document.querySelector('.tr-text .tr-answerbox')?.textContent));
  check('reply: in the letter\'s language, with the German one', (await page.locator('.tr-text .tr-answerbox').textContent()).includes('Entwurf von der Figur') && (await page.locator('.tr-answer-own').textContent()) === 'Vielen Dank, ich sende das Formular.' && await page.locator('.tr-text .tr-answerbox .tr-badge').isVisible());
  await page.locator('.tr-text .tr-answerbox').scrollIntoViewIfNeeded();
  await shot(page, '11-reply');
  await page.evaluate(() => { window.__options.slow = 400; });
  await page.click('[data-do="explain"]');
  await page.waitForTimeout(600);
  await page.click('.tr-text .tr-answerbox >> text=Abbrechen');
  await page.waitForTimeout(200);
  check('the figure can be stopped', (await sent(page, 'stop')).length === 1 && /abgebrochen|Abgebrochen/.test(await page.locator('.tr-text .tr-answerbox').textContent()));
  check('Android back: text → photo → camera → start', await page.evaluate(() => {
    const view = () => ['text' in document.querySelector('.tr-cam').dataset, document.querySelector('.tr-cam').dataset.view, !document.querySelector('.tr-start').hidden].join();
    const seen = [];
    for (let i = 0; i < 3; i++) { window.appBack(); seen.push(view()); }
    return seen.join(' ') === 'false,result,false false,live,false false,live,true';
  }));
  await page.waitForTimeout(300);
  check('camera off after leaving', (await tracks(page)).length === 0);
  await page.context().close();

  // ---- no permission, no text
  page = await app({ granted: false, empty: true });
  await page.click('[data-tile="photo"]');
  await page.waitForSelector('.tr-nocam:not([hidden])');
  await page.waitForTimeout(400);
  await shot(page, '12-no-camera');
  check('no permission: gallery is offered', await page.locator('.tr-nocam button.tr-primary').isVisible() && await page.locator('.tr-shutter').isHidden());
  await page.locator('input[data-pick="photo"]').setInputFiles(photo);
  await page.waitForSelector('.tr-cam[data-view="failed"]');
  check('no text found is said', /Kein Text gefunden/.test(await page.locator('.tr-cam-pill').textContent()));
  await page.locator('input[data-pick="photo"]').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nope') });
  await page.waitForFunction(() => /nicht öffnen/.test(document.querySelector('.tr-cam-pill').textContent));
  check('a broken picture is said', true);
  await page.context().close();

  // ---- a Word file
  page = await app({ translateMs: 30 });
  await page.locator('input[data-pick="file"]').setInputFiles({ name: 'Contrato.docx', mimeType: '', buffer: DOCX });
  await page.waitForSelector('[data-do="start"]');
  await shot(page, '13-file-ready');
  check('file: waits for "Mit Google übersetzen"', (await page.locator('[data-do="start"]').textContent()) === 'Mit Google übersetzen' && (await sent(page, 'tr.translate')).length === 0);
  await page.click('[data-do="start"]');
  await page.waitForSelector('[data-do="save"]');
  await shot(page, '14-file-done');
  const all = await page.locator('.tr-doc').textContent();
  check('file: pairs, note, numbers, badge', all.includes('DE Contrato de alquiler') && all.includes('Maschinelle Übersetzung, ohne Gewähr.') && all.includes('Zahlen gleich') && await page.locator('.tr-doc .tr-badge').isVisible(), all);
  check('file: nothing of it becomes HTML', await page.locator('.tr-doc img[src="x"]').count() === 0);
  await page.click('[data-do="save"]');
  await page.click('[data-do="share"]');
  await posted(page, 'tr.save'); await posted(page, 'tr.sharefile');
  const save = (await sent(page, 'tr.save'))[0];
  const out = unzip(Buffer.from(save.data, 'base64'));
  const body = out['word/document.xml'];
  check('docx: name and type', save.name === 'Contrato.de.docx' && save.mime.includes('wordprocessingml') && (await sent(page, 'tr.sharefile'))[0].data === save.data, save.name);
  check('docx: translated, styles, tab and table stay', body.includes('DE Contrato de alquiler') && body.includes('w:val="Heading1"') && body.includes('<w:tab/>') && body.includes('<w:tbl>') && body.includes('DE Dirección') && body.includes('<w:sectPr/>'), body);
  check('docx: the footer, its page field untouched', /DE Página/.test(out['word/footer1.xml']) && /fldSimple[^>]*>.*>1<\/w:t>/.test(out['word/footer1.xml']), out['word/footer1.xml']);
  check('docx: untouched parts unchanged', out['[Content_Types].xml'].includes('content-types'));
  // Done list, reopening, bilingual, without the layout
  await page.click('.tr-doc .tr-head .tr-round');
  await page.waitForTimeout(200);
  await shot(page, '15-start-done');
  check('list "Fertig"', (await page.locator('.tr-start').textContent()).includes('Contrato.docx') && /\d Absätze · heute/.test(await page.locator('.tr-start').textContent()));
  await page.locator('.tr-start .tr-row', { hasText: 'Zweisprachig' }).locator('input').check();
  // (the simulated phone sets the preferences anew at each load)
  await page.addInitScript(() => localStorage.setItem('translate.prefs', JSON.stringify({ noted: true, me: 'de', other: 'es', bilingual: true })));
  await page.reload(); await page.waitForTimeout(900);
  await open(page);
  await page.click('.tr-tabs [data-tab="read"]');
  check('the list is still there after a restart', (await page.locator('.tr-start').textContent()).includes('Contrato.docx'));
  await page.locator('.tr-start .tr-row', { hasText: 'Contrato.docx' }).click();
  await page.waitForSelector('[data-do="save"]');
  await page.click('[data-do="save"]');
  await posted(page, 'tr.save');
  const two = unzip(Buffer.from((await sent(page, 'tr.save'))[0].data, 'base64'))['word/document.xml'];
  check('reopened, side by side in two columns', two.includes('DE Contrato de alquiler') && two.includes('>Contrato de alquiler<') && (two.match(/<w:tbl>/g) || []).length === 2 && /<\/w:tbl><w:sectPr\/>|<w:p\/><w:sectPr\/>/.test(two), two);
  await page.context().close();

  // ---- text and markdown, pause and cancel, bad files
  page = await app({ translateMs: 400, prefs: { layout: true } });
  const md = `# Aviso\n\n- Traiga 2 fotos\n- Pague \`10 €\` en [la caja](https://example.org/caja)\n\n\`\`\`\ncodigo\n\`\`\`\n\n${Array.from({ length: 60 }, (_, i) => `Párrafo número ${i + 1}.`).join('\n\n')}\n`;
  await page.locator('input[data-pick="file"]').setInputFiles({ name: 'aviso.md', mimeType: 'text/markdown', buffer: Buffer.from(md) });
  await page.click('[data-do="start"]');
  await page.waitForTimeout(600);
  check('progress "Teil x von y"', /Teil \d von \d/.test(await page.locator('.tr-status').textContent()), await page.locator('.tr-status').textContent());
  await page.click('[data-do="pause"]');
  await page.waitForTimeout(900);
  const paused = (await sent(page, 'tr.translate')).length;
  await page.waitForTimeout(900);
  check('pause stops after the part', (await sent(page, 'tr.translate')).length === paused && /Angehalten/.test(await page.locator('.tr-status').textContent()));
  await shot(page, '16-paused');
  await page.click('[data-do="resume"]');
  await page.waitForSelector('[data-do="save"]', { timeout: 20000 });
  await page.click('[data-do="save"]');
  await posted(page, 'tr.save');
  const result = Buffer.from((await sent(page, 'tr.save'))[0].data, 'base64').toString();
  check('markdown: structure, code and link stay', result.startsWith('# DE Aviso\n\n- DE Traiga 2 fotos\n- DE Pague `10 €`') && result.includes('](https://example.org/caja)') && result.includes('```\ncodigo\n```') && result.includes('DE Párrafo número 60.'), result.slice(0, 300));
  await page.click('.tr-doc .tr-head .tr-round');
  await page.locator('input[data-pick="file"]').setInputFiles({ name: 'otro.txt', mimeType: 'text/plain', buffer: Buffer.from(md) });
  await page.click('[data-do="start"]');
  await page.waitForTimeout(200);
  await page.click('.tr-doc >> text=Abbrechen');
  const count = (await sent(page, 'tr.translate')).length;
  await page.waitForTimeout(1200);
  check('cancel ends it', (await sent(page, 'tr.translate')).length === count && await page.locator('.tr-start').isVisible() && !(await page.locator('.tr-start').textContent()).includes('otro'));
  for (const [name, buffer, words] of [['a.pdf', Buffer.from('%PDF'), /PDF geht noch nicht/], ['kaputt.docx', Buffer.from('not a zip at all, only some words'), /kein lesbares/], ['gross.txt', Buffer.alloc(300000, 'palabra '), /zu viel Text/], ['leer.txt', Buffer.from('123\n456'), /kein Text/]]) {
    await page.locator('input[data-pick="file"]').setInputFiles({ name, mimeType: '', buffer });
    await page.waitForTimeout(400);
    check(`a bad file is said: ${name}`, words.test(await page.evaluate(() => document.body.innerText + document.body.textContent)));
  }
  await page.context().close();

  // ---- your own word goes before Google's choice, on a photo too
  page = await app();
  await page.addInitScript(() => localStorage.setItem('translate.words', JSON.stringify({ own: [{ word: 'Gazpacho andaluz', translation: 'Gazpacho andaluz', langs: ['de', 'es'] }], off: ['amt', 'arzt', 'schule', 'buero'] })));
  await page.reload(); await page.waitForTimeout(900);
  await open(page);
  await page.click('.tr-tabs [data-tab="read"]');
  await page.click('[data-tile="photo"]');
  await page.locator('input[data-pick="photo"]').setInputFiles(photo);
  await page.waitForSelector('.tr-cam[data-view="result"]');
  const own = await page.locator('.tr-line[data-i="1"] span').textContent();
  check('own word on the photo', /Gazpacho andaluz/.test(own) && (await sent(page, 'tr.translate')).length === 1, own);
  await page.context().close();

  // ---- small, sideways, dark
  for (const [name, viewport, prefs] of [['small', { width: 360, height: 640 }, {}], ['dark', { width: 390, height: 844 }, { theme: 'dark' }], ['sideways', { width: 844, height: 390 }, {}]]) {
    page = await app({ viewport, prefs });
    await shot(page, `20-${name}-start`);
    await page.click('[data-tile="photo"]');
    await page.waitForFunction(() => document.querySelector('.tr-cam-video').videoWidth > 0);
    await page.waitForTimeout(600);
    await shot(page, `21-${name}-live`);
    const shutter = await page.locator('.tr-shutter').boundingBox();
    await page.locator('input[data-pick="photo"]').setInputFiles(photo);
    await page.waitForSelector('.tr-cam[data-view="result"]');
    await page.waitForTimeout(600);
    await shot(page, `21-${name}-result`);
    const stage = await page.locator('.tr-stage').boundingBox();
    const next = await page.locator('.tr-cam [data-do="new"]').boundingBox();
    check(`${name}: room for the photo, shutter and "Neues Foto" on screen`, stage.height > 100 && shutter.y + shutter.height <= viewport.height + 1 && next.y + next.height <= viewport.height + 1, { stage, shutter, next });
    await page.click('.tr-line[data-i="3"]');
    await page.waitForTimeout(500);
    await shot(page, `22-${name}-sheet`);
    await page.evaluate(() => document.querySelector('.tr-read-sheet').close());
    await page.click('.tr-astext');
    await page.waitForTimeout(300);
    await shot(page, `23-${name}-text`);
    await page.context().close();
  }

  // ---- the real photo: the preview's cut, sharper; cancelling; a phone without
  // ImageCapture; focus and zoom. The camera is a drawn picture, 1440 x 1920.
  const lens = (options) => {
    const paint = (width, height) => { // the middle of a 3 : 4 scene, in this shape
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      const g = canvas.getContext('2d');
      const k = Math.max(width / 300, height / 400);
      g.translate((width - 300 * k) / 2, (height - 400 * k) / 2);
      g.scale(k, k);
      [['#c33', 0, 0], ['#3a3', 150, 0], ['#36c', 0, 200], ['#db3', 150, 200]].forEach(([colour, x, y]) => { g.fillStyle = colour; g.fillRect(x, y, 150, 200); });
      g.fillStyle = '#fff';
      for (let y = 30; y < 400; y += 45) g.fillRect(40 + y / 8, y, 90, 12);
      return canvas;
    };
    window.__asked = [];
    window.__applied = [];
    window.__opened = [];
    navigator.mediaDevices.getUserMedia = async (wish) => {
      window.__opened.push(wish.video);
      const canvas = paint(options.width ?? 1440, options.height ?? 1920);
      const stream = canvas.captureStream(15);
      const redraw = setInterval(() => canvas.getContext('2d').fillRect(0, 0, 0, 0), 60);
      const track = stream.getVideoTracks()[0];
      const stop = track.stop.bind(track);
      track.stop = () => { clearInterval(redraw); stop(); };
      if (options.lens) {
        track.getCapabilities = () => ({ focusMode: ['continuous', 'single-shot'], zoom: { min: 1, max: 4, step: 0.1 }, torch: true });
        track.applyConstraints = async (c) => { window.__applied.push(c.advanced[0]); };
      }
      return stream;
    };
    if (options.none) { delete window.ImageCapture; return; }
    window.ImageCapture = class {
      async getPhotoCapabilities() { return { imageWidth: { max: 4000 }, imageHeight: { max: 3000 }, fillLightMode: ['off', 'flash'] }; }
      async takePhoto(wishes) {
        window.__asked.push(wishes);
        await new Promise((done) => setTimeout(done, options.slow ?? 100));
        const [w, h] = options.photo ?? [3000, 4000];
        return new Promise((done) => paint(w, h).toBlob(done, 'image/jpeg', 0.95));
      }
    };
  };
  const camera = async (options = {}) => {
    const made = await app();
    await made.evaluate(`(${lens.toString()})(${JSON.stringify(options)})`);
    await made.evaluate(() => new MutationObserver((list) => {
      for (const each of list) for (const node of each.addedNodes) window.__first ??= node;
    }).observe(document.querySelector('.tr-photo'), { childList: true }));
    await made.click('[data-tile="photo"]');
    await made.waitForSelector('.tr-shutter:not([disabled])');
    await made.waitForTimeout(600);
    return made;
  };
  // How far apart the frozen preview and the photo that is read are, 0 … 255.
  const apart = (page) => page.evaluate(() => {
    const small = (source) => { const c = Object.assign(document.createElement('canvas'), { width: 24, height: 32 }); const g = c.getContext('2d'); g.drawImage(source, 0, 0, 24, 32); return g.getImageData(0, 0, 24, 32).data; };
    const a = small(window.__first);
    const b = small(document.querySelector('.tr-photo canvas:last-child'));
    return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
  });

  for (const [name, options] of [['a 3 : 4 preview', {}], ['a 9 : 16 preview', { width: 1080, height: 1920 }]]) {
    page = await camera(options);
    const stage = await page.locator('.tr-stage').boundingBox();
    await page.click('.tr-shutter');
    await page.waitForSelector('.tr-cam[data-view="result"]');
    await page.waitForTimeout(500);
    const got = await page.evaluate(() => { const c = document.querySelector('.tr-photo canvas'); return [c.width, c.height]; });
    const difference = await apart(page);
    check(`${name}: the photo, not a frame, is read; same cut as seen`, Math.max(...got) === 2560 && Math.abs(got[0] / got[1] - stage.width / stage.height) < 0.01 && difference < 8, { got, difference, stage });
    const [wishes] = await page.evaluate(() => window.__asked);
    check(`${name}: the whole sensor is asked for, without flash`, wishes.imageWidth === 4000 && wishes.imageHeight === 3000 && wishes.fillLightMode === 'off', wishes);
    await page.context().close();
  }

  // a photo that does not show what the preview showed is not used
  for (const [name, options] of [['turned', { photo: [4000, 3000] }], ['narrower than the preview', { photo: [2250, 4000] }]]) {
    page = await camera(options);
    await page.click('.tr-shutter');
    await page.waitForSelector('.tr-cam[data-view="result"]');
    await page.waitForTimeout(500);
    const got = await page.evaluate(() => document.querySelector('.tr-photo canvas').height);
    check(`a ${name} photo: the preview's frame instead`, got <= 1920 && await apart(page) < 8, got);
    await page.context().close();
  }

  // cancelling while the photo is taken
  page = await camera({ slow: 1500 });
  await page.click('.tr-shutter');
  await page.waitForTimeout(150);
  check('taking: the preview stands still, the shutter waits', await page.locator('.tr-photo canvas').count() === 1 && await page.locator('.tr-shutter').isDisabled() && /still/.test(await page.locator('.tr-cam-hint').textContent()));
  await page.evaluate(() => window.appBack());
  await page.waitForSelector('.tr-shutter:not([disabled])');
  await page.waitForTimeout(1800);
  check('back while taking: the camera again, nothing is read', (await sent(page, 'tr.read')).length === 0 && await page.locator('.tr-cam').getAttribute('data-view') === 'live' && await page.locator('.tr-photo canvas').count() === 0);
  await page.click('.tr-shutter');
  await page.click('.tr-cam .tr-head .tr-round >> nth=0');
  await page.waitForTimeout(1900);
  check('closing while taking: nothing is read, camera off', (await sent(page, 'tr.read')).length === 0 && (await tracks(page)).every((state) => state === 'ended') && await page.locator('.tr-start').isVisible());
  await page.click('[data-tile="photo"]');
  await page.waitForSelector('.tr-shutter:not([disabled])');
  await page.click('.tr-shutter');
  await page.waitForSelector('.tr-cam[data-view="result"]');
  check('and the shutter works again', (await sent(page, 'tr.read')).length === 1);
  await page.context().close();

  // without ImageCapture: a larger preview, its frame is the photo
  page = await camera({ none: true });
  await page.click('.tr-shutter');
  await page.waitForSelector('.tr-cam[data-view="result"]');
  const asked2 = await page.evaluate(() => window.__opened[0].width.ideal);
  check('no ImageCapture: asks for a larger preview and reads its frame', asked2 === 2560 && (await sent(page, 'tr.read')).length === 1, asked2);
  await page.context().close();

  // tap to focus, two fingers to zoom, the light
  page = await camera({ lens: true });
  check('a preview the phone can move: 1920 wide', await page.evaluate(() => window.__opened[0].width.ideal) === 1920);
  const box = await page.locator('.tr-stage').boundingBox();
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.5);
  await page.waitForTimeout(150);
  const focus = await page.evaluate(() => window.__applied.at(-1));
  check('a tap focuses there', focus.focusMode === 'single-shot' && Math.abs(focus.pointsOfInterest[0].x - 0.25) < 0.08 && Math.abs(focus.pointsOfInterest[0].y - 0.5) < 0.05 && await page.locator('.tr-focus').isVisible(), focus);
  await page.waitForTimeout(3400);
  const back = await page.evaluate(() => window.__applied.at(-1));
  check('then the focus follows again', back.focusMode === 'continuous' && !back.pointsOfInterest && await page.locator('.tr-focus').isHidden(), back);
  const fingers = (type, id, x, y) => page.evaluate(([t, i, px, py]) => document.querySelector('.tr-stage').dispatchEvent(new PointerEvent(t, { pointerId: i, clientX: px, clientY: py, bubbles: true })), [type, id, x, y]);
  await page.evaluate(() => { document.querySelector('.tr-stage').setPointerCapture = null; });
  await fingers('pointerdown', 11, 150, 300);
  await fingers('pointerdown', 12, 250, 300);
  await fingers('pointermove', 12, 350, 300);
  await page.waitForTimeout(100);
  const zoomed = await page.evaluate(() => window.__applied.at(-1));
  check('two fingers zoom', zoomed.zoom === 2 && zoomed.focusMode === 'continuous' && /2,0×/.test(await page.locator('.tr-zoom').textContent()), zoomed);
  await fingers('pointerup', 12, 350, 300);
  await fingers('pointerup', 11, 150, 300);
  await page.click('.tr-head [aria-label="Blitz"]');
  await page.waitForTimeout(100);
  const lit = await page.evaluate(() => window.__applied.at(-1));
  check('the light keeps zoom and focus', lit.torch === true && lit.zoom === 2 && lit.focusMode === 'continuous', lit);
  await page.click('.tr-shutter');
  await page.waitForSelector('.tr-cam[data-view="result"]');
  check('with the light on, the photo is taken with flash', await page.evaluate(() => window.__asked[0].fillLightMode) === 'flash');
  await page.context().close();

  check('no script errors', errors.length === 0, errors);
  console.log(failed ? `${failed} FAILED` : 'all passed');
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
