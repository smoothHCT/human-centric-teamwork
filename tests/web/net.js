// The knowledge net on its own: a small page with only createNet and three
// sources on it, under the app's Content-Security-Policy, on 390 × 844 and
// 360 × 640. Fingers are real touch events. Own server on port 8782.
// The net is painted on a canvas: where things are is asked of net.probe(),
// and that they are really there is looked up in the canvas's own pixels.
// OUT=dir says where the pictures go.
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');

const PORT = Number(process.env.NET_PORT || 8782);
const APP = path.join(__dirname, '../../chatbot');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html' };

const SOURCES = [
  { id: 'buch', title: 'Physikbuch, Seite 84', text: `Lichtbrechung
Trifft Licht schräg auf eine Glasplatte, ändert es seine Richtung. Im Glas ist das Licht langsamer als in der Luft, darum wird es zum Lot hin gebrochen. Die Brechung geschieht an der Grenzfläche. Das Lot steht senkrecht auf der Grenzfläche. Der Einfallswinkel wird zum Lot gemessen. Der Brechungswinkel ist in Glas kleiner als der Einfallswinkel. Beim Übergang von Wasser in Luft wird Licht vom Lot weg gebrochen. Bei großem Einfallswinkel kommt es zur Totalreflexion. Die Totalreflexion ist eine vollständige Reflexion an der Grenzfläche. Eine Glasfaser leitet Licht durch Totalreflexion. Ein Spiegel wirft Licht durch Reflexion zurück. Ein Prisma aus Glas zerlegt weißes Licht in Farben. Ein Regenbogen zeigt die Farben, die Wassertropfen durch Brechung trennen.` },
  { id: 'blatt', title: 'Arbeitsblatt Linsen', text: `Sammellinsen und Zerstreuungslinsen
1. Eine Sammellinse bündelt paralleles Licht im Brennpunkt.
2. Die Brennweite ist der Abstand von der Linse zum Brennpunkt.
3. Ein Strahl parallel zur Achse geht hinter der Linse durch den Brennpunkt.
4. Ein Strahl durch die Mitte der Linse bleibt gerade.
Die Achse läuft durch beide Seiten der Sammellinse. Eine Zerstreuungslinse ist in der Mitte dünner als am Rand. Hinter der Zerstreuungslinse läuft jeder Strahl auseinander. Die Lupe ist eine Sammellinse mit kurzer Brennweite. Steht der Gegenstand weit weg, ist das Bild der Sammellinse klein. Durch die Lupe wirkt das Bild größer.` },
  { id: 'heft', title: 'Mitschrift vom Dienstag', text: `Das Auge
Die Augenlinse wirft ein Bild auf die Netzhaut. Auch die Hornhaut bricht Licht ins Auge. Die Linse im Auge ändert ihre Brennweite. Wer kurzsichtig ist, braucht eine Brille mit Zerstreuungslinse. Wer weitsichtig ist, braucht eine Brille mit Sammellinse. Bei kurzsichtigen Menschen liegt das Bild vor der Netzhaut. Brillen sind aus Glas oder Kunststoff. Bei der Kurzsichtigkeit ist der Augapfel zu lang, bei der Weitsichtigkeit ist er zu kurz.` },
];
const own = (a, label, b, source, sentence) => ({ a, b, label, source, sentence });
const STATE = {
  lines: [
    own('Linse', 'bündelt Licht im', 'Brennpunkt', 'blatt', 'Eine Sammellinse bündelt paralleles Licht im Brennpunkt.'),
    own('Licht', 'trifft auf', 'Glas', 'buch', 'Trifft Licht schräg auf eine Glasplatte, ändert es seine Richtung.'),
    own('Brechung', 'führt zum', 'Lot', null, ''),
    own('Glas', 'formt man zu', 'Linse', null, ''),
  ],
  removed: [],
  names: {},
  pinned: ['Linse'],
};

const PAGE = `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:">
<title>Netz</title><link rel="icon" href="data:,">
<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="notebook/net.css"><link rel="stylesheet" href="net-test.css">
</head><body><div id="root"></div><script type="module" src="net-test.js"></script></body></html>`;
const SCRIPT = `import { createNet } from './notebook/graph-ui.js';
import { read } from './notebook/graph.js';
document.addEventListener('securitypolicyviolation', (event) => (window.blocked ??= []).push(event.violatedDirective));
window.read = read;
window.states = []; window.opened = [];
window.start = (sources, state) => {
  window.net?.destroy();
  const from = performance.now();
  window.net = createNet(document.querySelector('#root'), {
    sources, state,
    onState: (next) => { window.states.push(next); window.net.update({ state: next }); },
    openSource: (id, sentence) => window.opened.push([id, sentence]),
  });
  return performance.now() - from;
};
window.ready = true;`;
const STYLE = 'body { overflow: hidden; } #root { height: 100vh; height: 100dvh; display: flex; flex-direction: column; }';

const server = http.createServer((request, response) => {
  const url = decodeURIComponent(request.url.split('?')[0]);
  const made = { '/': [PAGE, '.html'], '/net-test.js': [SCRIPT, '.js'], '/net-test.css': [STYLE, '.css'] }[url];
  const file = path.join(APP, path.normalize(url));
  if (made) response.writeHead(200, { 'content-type': `${TYPES[made[1]]}; charset=utf-8` }).end(made[0]);
  else if (file.startsWith(APP) && fs.existsSync(file) && fs.statSync(file).isFile()) response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
  else response.writeHead(404).end();
});

(async () => {
  await new Promise((done) => server.listen(PORT, '127.0.0.1', done));
  const out = process.env.OUT || `${__dirname}/../out`;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  const errors = [];
  const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };

  async function open(width, height, more = {}) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, ...more });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate(() => document.fonts.load('500 12px Inter'));
    const cdp = await context.newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    return { context, page, touch };
  }
  const wait = (page, ms = 500) => page.waitForTimeout(ms);
  const at = (page, term) => page.evaluate((key) => {
    const node = window.net.probe().nodes.find((each) => each.key === key);
    if (!node) return null;
    const box = document.querySelector('.net').getBoundingClientRect();
    return [box.left + node.x, box.top + node.y];
  }, term);
  const count = (page, selector) => page.locator(selector).count();
  const nodes = (page) => page.evaluate(() => window.net.probe().nodes);
  // The picture itself, to see whether anything changed.
  const picture = (page) => page.evaluate(() => `${window.net.probe().painted} ${document.querySelector('.net-canvas').toDataURL()}`);
  // Is it painted where it is said to be? Every point shows its colour and every
  // name has light letters in its box.
  const unpainted = (page) => page.evaluate(() => {
    const canvas = document.querySelector('.net-canvas');
    const ink = canvas.getContext('2d');
    const ratio = canvas.width / canvas.clientWidth;
    const pixels = (x, y, w, h) => ink.getImageData(Math.round(x * ratio), Math.round(y * ratio), Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio))).data;
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const { nodes, edges } = window.net.probe();
    const missing = [];
    let points = 0;
    for (const node of nodes) {
      // In the middle of the first colour's share; lines and names lie elsewhere.
      if (node.opacity < 1 || node.x < 0 || node.x > canvas.clientWidth || node.y < 0 || node.y > canvas.clientHeight) continue;
      const angle = Math.PI / node.colours.length - Math.PI / 2;
      const want = rgb(node.colours[0]);
      const there = pixels(node.x + Math.cos(angle) * node.r * 0.5 - 1, node.y + Math.sin(angle) * node.r * 0.5 - 1, 2, 2);
      points++;
      let found = false;
      for (let i = 0; i < there.length; i += 4) if (there[i + 3] > 250 && want.every((value, c) => Math.abs(there[i + c] - value) < 12)) found = true;
      if (!found) missing.push(node.key);
    }
    for (const { name, box } of [...nodes.filter((each) => each.opacity === 1), ...edges.filter((each) => each.own).map((each) => ({ name: each.own.label, box: each.box }))]) {
      if (!box) continue;
      const there = pixels(box.x, box.y, box.width, box.height);
      let light = 0;
      for (let i = 0; i < there.length; i += 4) if (there[i + 3] > 200 && there[i] > 170 && there[i + 2] > 170) light++;
      if (light < 10) missing.push(`name ${name}`);
    }
    return { points, missing };
  });
  // Names that cover each other (a little touching of the boxes is fine).
  const overlaps = (page) => page.evaluate(() => {
    const { nodes, edges } = window.net.probe();
    const boxes = [...nodes.map((each) => [each.name, each.box]), ...edges.filter((each) => each.own).map((each) => [each.own.label, each.box])].filter(([, box]) => box);
    const hit = [];
    boxes.forEach(([a, p], i) => boxes.slice(i + 1).forEach(([b, q]) => { if (p.x < q.x + q.width - 2 && q.x < p.x + p.width - 2 && p.y < q.y + q.height - 4 && q.y < p.y + p.height - 4) hit.push(`${a}/${b}`); }));
    return { names: boxes.length, hit };
  });

  {
    const { context, page, touch } = await open(390, 844);
    const tap = async (xy) => { await page.touchscreen.tap(...xy); await wait(page); };
    const drag = async (from, to, hold = 0) => {
      await touch('touchStart', [from]);
      if (hold) await wait(page, hold);
      for (let i = 1; i <= 8; i++) await touch('touchMove', [[from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]]);
      await touch('touchEnd', []);
      await wait(page);
    };
    await page.evaluate(([sources, state]) => window.start(sources, state), [SOURCES, STATE]);
    await wait(page, 2000);
    const points = (await nodes(page)).length;
    check('at most 35 points', points > 25 && points <= 35, points);
    const first = await overlaps(page);
    check('names do not cover each other', !first.hit.length && first.names > points * 0.6, first);
    const drawn = await unpainted(page);
    check('points and names are on the canvas', drawn.points > 20 && !drawn.missing.length, drawn);
    const stood = await picture(page);
    await wait(page, 600);
    check('then the net stands still', stood === await picture(page));
    const endless = await page.evaluate(() => document.getAnimations().filter((each) => each.effect.getTiming().iterations === Infinity).map((each) => each.animationName));
    check('nothing on it moves for ever', !endless.length, endless);
    const glow = await page.evaluate(() => {
      const shine = document.querySelector('.net-shine');
      const pixels = shine.getContext('2d').getImageData(0, 0, shine.width, shine.height).data;
      let violet = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3] > 40 && pixels[i + 2] > 200) violet++;
      return { own: window.net.probe().edges.filter((e) => e.own && e.own.head).length, violet, moves: shine.getAnimations().map((each) => each.animationName) };
    });
    check('your own lines glow and point', glow.own === 4 && glow.violet > 1000 && glow.moves.join() === 'net-shine', glow);
    await page.screenshot({ path: `${out}/net-gesamt.png` });
    // Once it has swelled a few times the glow rests and gives its memory back.
    await page.evaluate(() => document.getAnimations().forEach((each) => each.finish()));
    await wait(page, 100);
    check('then everything rests', await page.evaluate(() => !document.querySelector('.net-shine').width && !window.net.probe().shining && document.getAnimations().every((each) => each.playState !== 'running')));

    // A tap near a point focuses it.
    const [x, y] = await at(page, 'Brennpunkt');
    await tap([x + 12, y - 8]);
    check('a tap within 22 px opens the term', (await page.textContent('.net-sheet h2')) === 'Brennpunkt');
    check('with its sentences', (await count(page, '.net-sheet .net-quote')) >= 2 && (await count(page, '.net-sheet mark')) > 0);
    const faded = (await nodes(page)).filter((each) => each.opacity < 0.12).length;
    check('the rest fades', faded > 10, faded);
    await page.screenshot({ path: `${out}/net-fokus.png` });
    const focused = await overlaps(page);
    check('names in focus do not cover each other', !focused.hit.length, focused);
    await page.click('.net-sheet .net-card:not(.net-mine) .net-quote >> nth=0');
    const opened = await page.evaluate(() => window.opened.at(-1));
    check('a sentence opens its source, exactly as written there', SOURCES.find((each) => each.id === opened[0]).text.includes(opened[1]), opened);
    // How far a tap shows is set in the filter, not on every term's sheet.
    check('the sheet of a term has no steps', !(await count(page, '.net-sheet .net-steps')));
    const reach = async (name) => {
      await page.click('.net-to-filter');
      await page.click(`.net-steps button >> text=${name}`);
      await page.click('.net-to-filter');
      await wait(page);
      await tap(await at(page, 'Brennpunkt'));
    };
    await reach('2 Schritte');
    check('two steps show more', (await nodes(page)).filter((each) => each.opacity > 0.12).length > points - faded);
    await reach('1 Schritt');

    // A closed sheet slides away; to the rest it is gone at once.
    const going = await page.evaluate(() => {
      window.net.back();
      const sheet = document.querySelector('.net-sheet');
      return [sheet.hidden, getComputedStyle(sheet).display, sheet.getAnimations().length];
    });
    await wait(page, 400);
    check('the sheet slides out', going[0] && going[1] === 'flex' && going[2] === 1 && await page.evaluate(() => { const sheet = document.querySelector('.net-sheet'); return getComputedStyle(sheet).display === 'none' && !sheet.childElementCount; }), going);
    await tap(await at(page, 'Brennpunkt'));

    // Pin and rename through the menu; take out and bring back.
    await page.click('.net-sheet .net-chip >> text=Anheften');
    check('pinned', (await page.evaluate(() => window.states.at(-1).pinned)).includes('Brennpunkt'));
    await page.click('.net-more');
    await page.click('.net-menu-row >> text=Umbenennen');
    await page.fill('.net-input', 'Fokuspunkt <b>');
    await page.click('.net-sheet button[type="submit"]');
    check('renamed, and markup stays text', (await page.textContent('.net-sheet h2')) === 'Fokuspunkt <b>' && (await page.evaluate(() => window.states.at(-1).names.Brennpunkt)) === 'Fokuspunkt <b>');
    await page.click('.net-more');
    await page.click('.net-menu-row >> text=Aus dem Netz nehmen');
    check('taken out', (await page.evaluate(() => window.states.at(-1).removed)).includes('Brennpunkt') && !(await at(page, 'Brennpunkt')));
    await page.click('.net-toast button');
    await wait(page);
    check('and brought back', Boolean(await at(page, 'Brennpunkt')));

    // back() closes one thing at a time.
    await tap(await at(page, 'Brennpunkt'));
    await page.click('.net-sheet .net-chips .net-chip >> text=Brennweite');
    const backs = await page.evaluate(() => {
      const seen = [];
      for (let i = 0; i < 4; i++) seen.push([window.net.back(), document.querySelector('.net-sheet').dataset.kind, document.querySelector('.net-sheet').hidden]);
      return seen;
    });
    check('back(): pair, term, nothing left', backs[0][0] && backs[0][1] === 'term' && backs[1][0] && backs[1][2] && !backs[2][0], backs);

    // Holding shows the menu.
    await wait(page);
    const hold = await at(page, 'Licht');
    await touch('touchStart', [hold]);
    await wait(page, 650);
    await touch('touchEnd', []);
    await wait(page);
    check('holding a point opens its menu', (await count(page, '.net-menu-row')) === 3);
    await page.screenshot({ path: `${out}/net-menu.png` });
    await page.evaluate(() => window.net.back());

    // Draw a line: hold, then drag to the second point. While it is pulled, the
    // line follows the finger and both ends light up.
    await page.click('.net-sheet:not([hidden]) .net-close', { timeout: 500 }).catch(() => {});
    {
      const [a, b] = [await at(page, 'Auge'), await at(page, 'Netzhaut')];
      await touch('touchStart', [a]);
      await wait(page, 650);
      await touch('touchMove', [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 20]]);
      await touch('touchMove', [b]);
      await wait(page, 100);
      const pulled = await page.evaluate(() => [window.net.probe().rubber, window.net.probe().nodes.filter((n) => n.halo).map((n) => n.key).sort(), document.querySelector('.net-rubber').getBoundingClientRect().width]);
      check('the pulled line follows, both ends light up', pulled[0] && pulled[1].join() === 'Auge,Netzhaut' && pulled[2] > 1, pulled);
      await touch('touchCancel', []);
      await wait(page, 200);
      check('and a broken-off pull leaves nothing', !(await page.isVisible('.net-rubber')) && !(await page.evaluate(() => window.net.probe().nodes.some((n) => n.halo))));
    }
    await drag(await at(page, 'Auge'), await at(page, 'Netzhaut'), 650);
    check('hold and drag starts a line', (await page.textContent('.net-sheet h2')) === 'Auge – Netzhaut');
    check('the pulled line is put away', !(await page.isVisible('.net-rubber')) && !(await page.evaluate(() => window.net.probe().rubber)));
    check('no line without a name', await page.isDisabled('.net-sheet button[type="submit"]'));
    await page.click('.net-form .net-chip >> text=ist Teil von');
    await page.click('.net-swap');
    await page.screenshot({ path: `${out}/net-linie.png` });
    await page.click('.net-sheet button[type="submit"]');
    let line = await page.evaluate(() => window.states.at(-1).lines.find((each) => each.label === 'ist Teil von'));
    check('the line is kept, as turned, without a sentence', line?.a === 'Netzhaut' && line.b === 'Auge' && line.source === null && line.sentence === '', line);

    // Two terms one after the other, with a sentence as proof; change and delete.
    await tap(await at(page, 'Lupe'));
    await page.click('.net-sheet .net-chip >> text=Linie ziehen');
    check('waits for the second term', await page.isVisible('.net-banner'));
    await tap(await at(page, 'Sammellinse'));
    await page.fill('.net-input', 'ist eine');
    await page.click('.net-sheet button[type="submit"]');
    line = await page.evaluate(() => window.states.at(-1).lines.find((each) => each.label === 'ist eine'));
    check('a sentence with both terms is proposed', line?.sentence === 'Die Lupe ist eine Sammellinse mit kurzer Brennweite.' && line.source === 'blatt', line);
    await page.click('.net-to-list');
    await page.click('.net-list .net-link[aria-label*="ist eine"]');
    await page.fill('.net-input', 'ist auch eine');
    await page.click('.net-sheet button[type="submit"]');
    check('a line can be changed', (await page.evaluate(() => window.states.at(-1).lines.filter((each) => each.a === 'Lupe').map((each) => each.label))).join() === 'ist auch eine');
    await page.screenshot({ path: `${out}/net-liste.png` });
    await page.click('.net-list .net-link[aria-label*="ist auch eine"]');
    await page.click('.net-sheet .net-chip >> text=Löschen');
    check('and deleted', !(await page.evaluate(() => window.states.at(-1).lines.some((each) => each.a === 'Lupe'))));
    await page.click('.net-to-list');

    // Search also finds what is not among the 35.
    const hidden = await page.evaluate((sources) => {
      const shown = new Set(window.net.probe().nodes.map((n) => n.key));
      return [...window.read(sources).terms.keys()].find((key) => !shown.has(key));
    }, SOURCES);
    await page.fill('.net-search', hidden.slice(0, 6));
    check('search finds a term that is not shown', (await page.textContent('.net-results')).includes(hidden), hidden);
    await page.click(`.net-results .net-row >> text=${hidden}`);
    await wait(page);
    check('and shows it', Boolean(await at(page, hidden)) && (await page.textContent('.net-sheet h2')) === hidden);
    await page.click('.net-close');

    // Filters.
    await page.click('.net-to-filter');
    await page.click('.net-row[role="switch"] >> text=Mitschrift');
    await wait(page);
    check('a source can be switched off', !(await at(page, 'Netzhaut')) || (await page.evaluate(() => window.states.at(-1).lines.some((each) => each.a === 'Netzhaut'))));
    check('its terms are gone', !(await at(page, 'Hornhaut')));
    await page.screenshot({ path: `${out}/net-filter.png` });
    await page.click('.net-row[role="switch"] >> text=Mitschrift');
    await page.click('.net-row[role="switch"] >> text=Nur meine Linien');
    await wait(page);
    const mine = (await nodes(page)).length;
    check('only my lines', mine > 0 && mine <= 10 && await page.evaluate(() => window.net.probe().edges.every((e) => e.own)), mine);
    await page.click('.net-row[role="switch"] >> text=Nur meine Linien');
    await page.click('.net-sheet .net-main >> text=Fertig');
    await wait(page);

    // Wiped down, the sheet goes like every other.
    await page.click('.net-to-filter');
    await wait(page);
    const sheetBox = await page.locator('.net-sheet').boundingBox();
    const [fx, fy] = [sheetBox.x + 40, sheetBox.y + 24];
    await touch('touchStart', [[fx, fy]]);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', [[fx, fy + i * 30]]); await wait(page, 16); }
    await touch('touchEnd', []);
    await wait(page, 900);
    check('a wipe down closes the filter sheet', !(await page.locator('.net-sheet').isVisible()));
    await page.click('.net-to-filter');
    await wait(page);
    const again = await page.locator('.net-sheet').boundingBox();
    check('and it opens again where it belongs', Math.abs(again.y - sheetBox.y) < 2, [again.y, sheetBox.y]);
    await page.click('.net-sheet .net-main >> text=Fertig');
    await wait(page);

    // Moving and two fingers.
    const before = await at(page, 'Licht');
    await drag([20, 700], [70, 660]);
    const moved = await at(page, 'Licht');
    check('one finger moves the net', Math.abs(moved[0] - before[0] - 50) < 3 && Math.abs(moved[1] - before[1] + 40) < 3, [before, moved]);
    const gap = async () => { const a = await at(page, 'Licht'); const b = await at(page, 'Auge'); return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    // While the fingers are down the painted picture is only moved.
    await touch('touchStart', [[20, 700]]);
    await touch('touchMove', [[40, 690]]);
    await wait(page, 100);
    const early = await page.evaluate(() => window.net.probe());
    for (let i = 1; i <= 5; i++) await touch('touchMove', [[40 + i * 6, 690 - i * 4]]);
    await wait(page, 100);
    const late = await page.evaluate(() => window.net.probe());
    check('moving does not paint again', late.painted === early.painted && late.moved !== early.moved && /translate/.test(late.moved), [early.painted, late.painted, early.moved, late.moved]);
    await touch('touchEnd', []);
    await wait(page, 100);
    const landed = await page.evaluate(() => [window.net.probe().moved, document.querySelector('.net-canvas').width, document.querySelector('.net').clientWidth * devicePixelRatio]);
    check('and is painted sharp once the finger is gone', landed[0] === '' && landed[1] === landed[2], landed);
    const sharp = await unpainted(page);
    check('where it says it is', sharp.points > 5 && !sharp.missing.length, sharp);
    const narrow = await gap();
    await touch('touchStart', [[150, 400], [250, 400]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[150 - i * 6, 400], [250 + i * 6, 400]]);
    await touch('touchEnd', []);
    await wait(page);
    const wide = await gap();
    check('two fingers zoom', wide > narrow * 1.5, [narrow, wide]);
    await page.click('.net-fit');
    await wait(page);
    const outside = (await nodes(page)).map((n) => [n.key, n.x, n.y])
      .filter(([, x, y]) => x < 8 || x > 382 || y < 52 || y > 844 - 30);
    check('„Alles zeigen“ brings every point back', !outside.length, outside);

    // The screens outside may hand in new sources at any time.
    await page.evaluate((sources) => window.net.update({ sources: sources.slice(0, 1) }), SOURCES);
    await wait(page, 900);
    check('update() with fewer sources', !(await at(page, 'Hornhaut')) && Boolean(await at(page, 'Licht')));
    await page.evaluate(() => window.start([], {}));
    await wait(page, 200);
    check('empty: no sources', (await page.textContent('.net-empty')).includes('Noch kein Netz'));
    await page.evaluate(() => window.start([{ id: 'a', title: 'Zettel', text: 'ja nein vielleicht' }], {}));
    await wait(page, 200);
    check('empty: no terms', (await page.textContent('.net-empty')).includes('Noch keine Begriffe'));
    // Made while hidden (another tab), shown later.
    await page.evaluate(([sources, state]) => { const root = document.querySelector('#root'); root.hidden = true; window.start(sources, state); }, [SOURCES, STATE]);
    await wait(page, 200);
    await page.evaluate(() => { document.querySelector('#root').hidden = false; });
    await wait(page, 1900);
    const later = await overlaps(page);
    check('made while hidden, shown later', later.names > 20 && !later.hit.length && Boolean(await at(page, 'Licht')), later);
    await page.evaluate(() => { document.querySelector('#root').hidden = true; });
    await wait(page, 100);
    await page.evaluate((sources) => window.net.update({ sources: sources.slice(0, 2) }), SOURCES);
    await page.evaluate(() => { document.querySelector('#root').hidden = false; });
    await wait(page, 900);
    check('changed while hidden', !(await at(page, 'Hornhaut')) && (await at(page, 'Licht'))[1] > 52);

    // The keyboard takes height away: what is being typed stays.
    await tap(await at(page, 'Lupe'));
    await page.click('.net-sheet .net-chip >> text=Linie ziehen');
    await tap(await at(page, 'Bild'));
    await page.click('.net-input');
    await page.keyboard.type('macht ein');
    await page.setViewportSize({ width: 390, height: 500 });
    await wait(page);
    await page.keyboard.type(' großes');
    check('the keyboard does not take the field away', (await page.inputValue('.net-input')) === 'macht ein großes' && (await page.evaluate(() => document.activeElement.className)) === 'net-input');
    await page.setViewportSize({ width: 390, height: 844 });
    await wait(page);
    await page.evaluate(() => window.net.back());

    await page.evaluate(() => window.net.destroy());
    check('destroy() leaves nothing', !(await count(page, '#root > *')));
    check('nothing blocked by the CSP', !(await page.evaluate(() => window.blocked)), await page.evaluate(() => window.blocked));

    // Speed: three sources of 8000 characters with many different words.
    const long = await page.evaluate((sources) => {
      const parts = ['Licht', 'Glas', 'Zell', 'Stoff', 'Kraft', 'Baum', 'Stadt', 'Wasser', 'Feld', 'Werk', 'Winkel', 'Strom', 'Berg', 'Tier', 'Haus', 'Rad', 'Meer', 'Luft'];
      const ends = ['dichte', 'wand', 'bahn', 'quelle', 'kern', 'rand', 'weg', 'netz', 'punkt', 'form', 'maß', 'lehre', 'art', 'kreis'];
      let n = 0;
      return sources.map((source) => {
        let text = source.text;
        while (text.length < 8000) { n++; text += ` Die ${parts[n % 18]}${ends[(n * 5) % 14]} liegt neben der ${parts[(n * 7) % 18]}${ends[n % 14]} und dem ${parts[(n * 11) % 18]}${ends[(n * 3) % 14]}.`; }
        return { ...source, text: text.slice(0, 8000) };
      });
    }, SOURCES);
    const cdpSpeed = await context.newCDPSession(page);
    await cdpSpeed.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const timed = [];
    for (let i = 0; i < 3; i++) {
      timed.push(await page.evaluate(async (list) => {
        window.net?.destroy();
        const from = performance.now();
        window.start(list, {});
        await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
        if (window.net.probe().nodes.length < 30) return Infinity;
        return performance.now() - from;
      }, long));
    }
    const ms = timed.sort((a, b) => a - b)[1];
    console.log(`     built in ${Math.round(ms)} ms (3 × 8000 characters, processor slowed 4×)`);
    check('quick enough on a slow phone', ms < 1500, timed);
    // A term that hangs on very many others once held the phone for seconds.
    const hub = await page.evaluate(async () => {
      const words = Array.from({ length: 400 }, (_, i) => `Kern${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}ung`);
      const text = words.map((word, i) => `Das Kabel liegt neben der ${word} und der ${words[(i * 7 + 1) % 400]} beim ${words[(i * 13 + 2) % 400]}.`).join(' ');
      window.start([{ id: 'a', title: 'Viel', text }], {});
      await new Promise((done) => setTimeout(done, 1700));
      const node = window.net.probe().nodes.find((each) => each.key === 'Kabel');
      const canvas = document.querySelector('.net-canvas');
      const box = canvas.getBoundingClientRect();
      const finger = { pointerId: 5, button: 0, bubbles: true, clientX: box.left + node.x, clientY: box.top + node.y };
      const from = performance.now();
      canvas.dispatchEvent(new PointerEvent('pointerdown', finger));
      canvas.dispatchEvent(new PointerEvent('pointerup', finger));
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      return { ms: performance.now() - from, title: document.querySelector('.net-sheet h2')?.textContent, chips: document.querySelectorAll('.net-sheet .net-chips .net-chip').length };
    });
    console.log(`     a tap on a term with 400 connections: ${Math.round(hub.ms)} ms`);
    check('a tap on a much connected term is quick', hub.title === 'Kabel' && hub.ms < 1000, hub);
    check('its connections come a few at a time', hub.chips === 24, hub.chips);
    await page.click('.net-sheet .net-all >> text=Verbindungen zeigen');
    check('and all on asking', (await count(page, '.net-sheet .net-chips .net-chip')) === 400);
    await context.close();
  }

  {
    const { context, page } = await open(360, 640, { reducedMotion: 'reduce' });
    await page.evaluate(([sources, state]) => window.start(sources, state), [SOURCES, STATE]);
    await wait(page, 200);
    const now = await picture(page);
    await wait(page, 500);
    check('less motion: placed at once', now === await picture(page));
    check('less motion: nothing breathes or glows', !(await page.evaluate(() => document.getAnimations().length || window.net.probe().shining)));
    const small = await overlaps(page);
    check('360 × 640: names do not cover each other', !small.hit.length && small.names > 15, small);
    await page.screenshot({ path: `${out}/net-klein.png` });
    const legend = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const tops = [...document.querySelectorAll('.net-keys > span')].map((el) => Math.round(el.getBoundingClientRect().top));
      return { tall: box('.net-legend').height, rows: new Set(tops).size, hint: box('.net-faint'), fit: box('.net-fit').left, text: document.querySelector('.net-faint').textContent };
    });
    check('360 × 640: the legend is one line, the word on pale lines in sight', legend.tall <= 48 && legend.rows === 1 && legend.hint.height < 20 && legend.hint.left >= 0 && legend.hint.right <= legend.fit && /Blasse Linie: steht im selben Satz/.test(legend.text), legend);
    await page.touchscreen.tap(...await at(page, 'Linse'));
    await wait(page, 300);
    const room = await page.evaluate(() => {
      const linse = window.net.probe().nodes.find((n) => n.key === 'Linse');
      return [document.querySelector('.net-sheet').getBoundingClientRect().top, document.querySelector('.net').getBoundingClientRect().top + linse.y + linse.r];
    });
    check('360 × 640: the term stays above its sheet', room[1] < room[0], room);
    await page.screenshot({ path: `${out}/net-klein-fokus.png` });
    const inSight = (selector) => page.evaluate((s) => {
      const body = document.querySelector('.net-sheet-body').getBoundingClientRect();
      const box = document.querySelector(s).getBoundingClientRect();
      return { fits: box.top >= body.top - 1 && box.bottom <= body.bottom + 1, box: [box.top, box.bottom], body: [body.top, body.bottom] };
    }, selector);
    const proof = await inSight('.net-sheet .net-quote');
    check('360 × 640: the first proof is whole', proof.fits, proof);
    const small2 = await page.$$eval('.net button', (all) => all.filter((b) => b.offsetParent && (b.offsetHeight < 44 || b.offsetWidth < 44)).map((b) => b.textContent || b.ariaLabel));
    check('buttons are at least 44 px', !small2.length, small2);
    await page.evaluate(() => window.net.back());
    check('less motion: the sheet is gone at once', await page.evaluate(() => getComputedStyle(document.querySelector('.net-sheet')).display === 'none'));
    await page.click('.net-to-filter');
    const done = await inSight('.net-sheet .net-end .net-main');
    check('360 × 640: "Fertig" of the filter is in sight', done.fits, done);
    await page.screenshot({ path: `${out}/net-klein-filter.png` });
    await context.close();
  }

  check('no page errors', !errors.length, errors);
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
})().catch((error) => { console.log('FAIL', error.message); server.close(); process.exit(1); });
