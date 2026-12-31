// Deep research and looking up what she does not know, both in Wikipedia, with
// the live preview. A stand-in for the app (model and search).
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.RS_PORT || 8784);
const wordCount = (text) => (text.replace(/\[\d+\]/g, '').match(/[\p{L}\p{N}]+(?:[-'’.,][\p{L}\p{N}]+)*/gu) ?? []).length;
// The report's own words, without the list of its articles.
const book0 = (stored) => stored.books[0].sources[0].text.split('Artikel dazu')[0].split('\n').slice(1).join('\n');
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

function phone() {
  window.__sent = [];
  const emit = (message) => window.GemmaNative.onmessage({ data: JSON.stringify(message) });
  const later = (message, ms = 20) => setTimeout(() => emit(message), ms);
  const answerWith = (id, answer) => {
    const parts = answer.match(/[\s\S]{1,6}/g);
    let i = 0;
    const timer = setInterval(() => {
      if (i < parts.length) return emit({ type: 'token', id, text: parts[i++] });
      clearInterval(timer);
      emit({ type: 'done', id });
    }, 10);
  };
  window.GemmaNative = { postMessage(raw) {
    const m = JSON.parse(raw);
    window.__sent.push(m);
    if (m.type === 'status') {
      later({ type: 'status', state: 'ready', engine: 'gemma' });
      later({ type: 'keys', wikipedia: !localStorage.getItem('noWiki'), elevenlabs: false, deepseek: false, openrouter: false, provider: 'gemma', openrouterModel: '' });
    }
    if (m.type === 'search') {
      const page = (title, content, text) => ({ title, url: `https://de.wikipedia.org/wiki/${encodeURIComponent(title)}`, content, text });
      const lava = page('Lava', 'Lava ist Magma, das an die Oberfläche gekommen ist.', 'Lava ist flüssiges Gestein, das aus einem Vulkan an die Oberfläche gekommen ist. Sie ist bis zu 1200 Grad heiß und erstarrt beim Abkühlen. Dabei entstehen Gesteine wie Basalt, die man an vielen Orten findet. <img src=x onerror="window.__hacked=1">');
      const krater = page('Krater', 'Ein Krater ist eine runde Vertiefung.', 'Ein Vulkan hat unter sich eine Magmakammer. Von dort steigt das heiße Gestein durch den Schlot nach oben. Am Gipfel liegt der Krater, eine runde Vertiefung. Bei einem Ausbruch treten Lava, Asche und Gase aus.');
      const other = page('Kuchen', 'Ein Kuchen ist ein Gebäck.', 'Ein Kuchen ist ein süßes Gebäck, das im Ofen gebacken wird. Er besteht meist aus Mehl, Zucker, Eiern und Fett. Es gibt ihn in sehr vielen Formen und Geschmacksrichtungen, mit Obst, Nüssen oder Schokolade, zu Festen und am Sonntag.');
      // Deep Research asks for more: further articles for every search.
      const more = m.count ? Array.from({ length: 7 }, (_, i) => page(`${m.query} ${i + 1}`, 'Ein weiterer Artikel.', '')) : [];
      const results = localStorage.getItem('nothing') ? [] : [lava, krater, other, { title: 'Böse', url: 'javascript:alert(1)', content: 'Nie.' }, ...more];
      window.__pages = { ...window.__pages, ...Object.fromEntries([lava, krater, other].map((each) => [each.url, each.text])) };
      later({ type: 'results', id: m.id, results }, Number(localStorage.getItem('searchMs') || 60));
    }
    if (m.type === 'article') {
      const title = decodeURIComponent(m.url.split('/wiki/')[1]);
      // Lava is long: it has to be read in several parts, to its last sentence.
      const long = title === 'Lava' ? `${'Lava fließt langsam den Hang hinab und wird dabei fest. '.repeat(260)}Das steht ganz am Ende.` : '';
      const text = `${window.__pages?.[m.url] ?? `${title} ist ein Stück Erdgeschichte, über das es viel zu berichten gibt. `.repeat(4)} ${long}`;
      later({ type: 'results', id: m.id, results: [{ title, url: m.url, text }] });
    }
    if (m.type === 'generate') {
      const slow = () => Number(localStorage.getItem('readMs') || 60);
      const soon = (answer) => setTimeout(() => answerWith(m.id, answer), slow());
      if (/Du planst eine/.test(m.system)) return soon('Lava\nMagmakammer\nWas ist das?');
      if (/Du fasst Stichpunkte/.test(m.system)) return soon('- Kurz zusammengefasst.');
      if (/Du rahmst/.test(m.system)) if (localStorage.getItem('headed')) return soon('Das Wichtigste in Kürze\nVulkane bringen Gestein nach oben. Lava ist sehr heiß.\n\nOffene Fragen\n- Wann der nächste Ausbruch kommt.'); else return soon('Vulkane bringen Gestein nach oben.\n\nOffene Fragen\n- Wann der nächste Ausbruch kommt.');
      if (/Du liest einen Teil/.test(m.system)) return soon(/„Kuchen“/.test(m.text) ? 'NICHTS' : /„Lava“/.test(m.text) ? '- Lava ist bis zu 1200 Grad heiß.' : '- Am Gipfel liegt der Krater.');
      if (/Du schreibst aus Notizen/.test(m.system)) return soon('# Vulkane\n\n## Aufbau\nEin Vulkan stößt **Lava** aus, die bis zu 1200 Grad heiß ist [1].\n\n- Am Gipfel liegt der Krater [2].\n\n## Offene Fragen\nWann der nächste Ausbruch kommt, steht nicht in den Notizen.\n\n## Quellen\n1. https://evil.example.org');
      const number = (end) => m.text.split('\n').find((line) => line.endsWith(end))?.match(/^\[(\d+)\]/)?.[1];
      const question = m.text.split('FRAGE: ')[1] ?? '';
      if (question) {
        const n = number('erstarrt beim Abkühlen.');
        return answerWith(m.id, n && /heiß/.test(question) ? `ANTWORT: Bis zu 1200 Grad.\nBELEG: ${n}` : 'Das steht nicht in deinen Quellen.');
      }
      if (/Auszüge aus Wikipedia/.test(m.text)) return soon('[happy] Laut Wikipedia ist Lava bis zu 1200 Grad heiß.');
      if (/nicht mehr leben|Befund/.test(m.text)) return answerWith(m.id, '[suche] Hilfe');
      if (/Quintenbrock/.test(m.text)) return answerWith(m.id, '[neutral] Ich habe keine Informationen über diese Person.');
      if (/Velonix/.test(m.text)) return answerWith(m.id, '[suche] Firma Velonix');
      return answerWith(m.id, '[happy] Nudeln kochst du in Salzwasser.');
    }
  } };
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const server = await serve();
  async function open({ age = 'adult', before = {} } = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(phone);
    await page.addInitScript(([group, extra]) => {
      localStorage.setItem('age', group);
      localStorage.setItem('field', '1');
      for (const [key, value] of Object.entries(extra)) if (!sessionStorage.getItem('set')) localStorage.setItem(key, value);
      sessionStorage.setItem('set', '1');
    }, [age, before]);
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForTimeout(1200);
    return page;
  }
  const wait = (page, ms = 500) => page.waitForTimeout(ms);
  const command = async (page, text) => { await page.fill('#input', text); await page.press('#input', 'Enter'); await wait(page, 700); };
  const sent = (page, type) => page.evaluate((t) => window.__sent.filter((m) => m.type === t), type);
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('notebooks') ?? '{"books":[]}'));
  const last = (page) => page.locator('.message.assistant').last().textContent();
  const shot = (page, name) => page.screenshot({ path: `${out}/dr-${name}.png` });

  // ------------------------------------------------------------- the command
  let page = await open();
  await page.fill('#input', '/deep');
  check('the slash offers it to grown-ups', (await page.locator('#command-hint button').allTextContents()).join('|').includes('/DeepResearch'));
  await page.fill('#input', '');
  await command(page, '/DeepResearch Vulkane');
  check('/DeepResearch opens with the topic filled in', await page.locator('.nb dialog[open] input').inputValue() === 'Vulkane');
  const sheet = await page.textContent('.nb dialog[open]');
  check('its sheet is lit violet', await page.getAttribute('body', 'data-place') === 'research');
  check('and says what will happen, without a key', /Wikipedia/.test(sheet) && /20 Artikel/.test(sheet) && !/Tavily|Schlüssel|Punkte/.test(sheet), sheet);
  await shot(page, 'start');
  await page.evaluate(() => { localStorage.setItem('searchMs', '300'); localStorage.setItem('readMs', '120'); });
  await page.click('.nb dialog[open] button[type=submit]');
  const peek = () => page.evaluate(() => { const p = document.querySelector('.nb dialog[open] .peek'); return p ? { state: p.dataset.state, text: p.textContent } : null; });
  const states = new Set();
  const counts = []; // the number on the screen, as it changes
  let sawRead = null;
  let question = '';
  let ticks = null; // where the ticks of the read articles stand
  for (let i = 0; i < 1500; i++) {
    const now = await peek();
    if (now) states.add(now.state);
    const count = await page.evaluate(() => {
      const live = document.querySelector('.nb dialog.rs-live[open]');
      return live && { shown: Number(live.querySelector('.rs-num').lastElementChild.textContent), read: window.__sent.filter((m) => m.type === 'article').length, question: live.querySelector('h2').textContent };
    });
    if (count) { counts.push(count); question = count.question; }
    ticks ??= await page.evaluate(() => {
      const done = [...document.querySelectorAll('.nb dialog.rs-live[open] .peek-chips li.done')];
      return done.length > 1 ? done.map((li) => getComputedStyle(li, '::before').position) : null;
    });
    if (now?.state === 'read' && !sawRead) { sawRead = now.text; await wait(page, 100); await shot(page, 'liest'); }
    if (await page.evaluate(() => document.querySelector('.nb')?.dataset.view === 'source')) break;
    await wait(page, 100);
  }
  check('the question stands large while it runs', question === 'Vulkane', question);
  check('the tick of a read article stands before its name, not across it', ticks?.every((position) => position === 'static'), ticks);
  check('the count of sources goes up as they are read, never ahead of it', counts.every((c, i) => c.shown <= c.read && (!i || c.shown >= counts[i - 1].shown)) && counts.at(-1).shown >= 15 && new Set(counts.map((c) => c.shown)).size > 5, counts.filter((_, i) => i % 40 === 0));
  check('the preview shows searching, reading, notes and writing', ['search', 'read', 'note', 'write'].every((each) => states.has(each)), [...states]);
  check('and what is being read, of how many', /Liest/.test(sawRead) && /Lava ist flüssiges Gestein/.test(sawRead) && /Artikel 1 von 20/.test(sawRead) && /Teil 1\//.test(sawRead), sawRead);
  await wait(page, 900);
  const searched = await sent(page, 'search');
  check('it searches for the topic and the planned words, many results each', searched.map((m) => m.query).join() === 'Vulkane,Lava,Magmakammer' && searched.every((m) => m.count === 10), searched);
  const generated = await sent(page, 'generate');
  const notes = generated.filter((m) => /Du liest einen Teil/.test(m.system));
  const articles = new Set(notes.map((m) => m.text.match(/ARTIKEL „(.+?)“/)[1]));
  check('at least twenty articles are read', articles.size === 20 && (await sent(page, 'article')).length === 20, [articles.size, [...articles]]);
  const lava = notes.filter((m) => /ARTIKEL „Lava“/.test(m.text));
  check('a long one from its first to its last sentence', lava.length >= 3 && /Das steht ganz am Ende\./.test(lava.at(-1).text) && lava.every((m) => m.text.length < 6300), lava.map((m) => m.text.length));
  const sections = generated.filter((m) => /Du schreibst aus Notizen/.test(m.system));
  check('the report is written from the notes, then framed', /NOTIZEN:\n\[1\] Lava/.test(sections[0]?.text) && !/\] Kuchen/.test(sections.map((m) => m.text).join()) && /Du rahmst/.test(generated.at(-1).system), [sections.length, generated.at(-1).text.slice(0, 200)]);
  const shown = await page.textContent('.nb .nb-screen');
  check('the report is shown, said to be from an AI', /hat eine KI/.test(shown) && /20 Artikel/.test(shown) && /1200 Grad heiß ist \[1\]/.test(shown) && /Offene Fragen/.test(shown) && !/\*\*|##|evil/.test(shown), shown.slice(0, 400));
  check('and lists its articles', /\[\d+\] Krater · de\.wikipedia/.test(shown) && !/javascript:/.test(shown), shown.slice(shown.indexOf('Artikel dazu'), shown.indexOf('Artikel dazu') + 400));
  check('the question on top, the number read from the report itself', await page.textContent('.nb .rs-question') === 'Vulkane' && await page.textContent('.nb .rs-report > .rs-count') === '20Quellen gelesen');
  check('no short conclusion where the report has none of that name', !(await page.locator('.nb .rs-short').count()));
  check('the sections are shut until tapped', await page.locator('.nb .rs-head[aria-expanded="false"]').count() >= 2 && !(await page.locator('.nb .rs-body:not([hidden])').count()));
  await page.locator('.nb .rs-head').first().click(); await wait(page, 600);
  check('and open', await page.locator('.nb .rs-body').first().isVisible());
  const touch = await page.$$eval('.nb .rs-report button', (all) => all.filter((el) => el.getClientRects().length).map((el) => Math.round(el.getBoundingClientRect().height)));
  check('every button of the report is large enough to tap', touch.every((height) => height >= 44), touch);
  await page.locator('.nb .rs-keep').click(); await wait(page, 900);
  const pocket = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket')));
  check('„Behalten“ puts it into the pocket, with the warning', pocket?.length === 1 && pocket[0].from === 'research' && /^Vulkane\nVon einer KI/.test(pocket[0].text) && /Prüfe Wichtiges/.test(pocket[0].text) && await page.textContent('.nb .rs-keep') === 'In der Tasche', pocket);
  check('a long report done is felt, once', (await sent(page, 'haptic')).filter((m) => m.kind === 'report').length === (wordCount(book0(await stored(page))) >= 500 ? 1 : 0), await sent(page, 'haptic'));
  check('markup in an article stays text', !(await page.evaluate(() => window.__hacked)));
  await shot(page, 'bericht');
  let book = (await stored(page)).books[0];
  check('a notebook of that name holds report and articles', book.name === 'Vulkane' && book.sources[0].kind === 'report' && book.sources.slice(1).every((s) => s.kind === 'web') && book.sources.length >= 15, book.sources.map((s) => s.kind));
  check('questions go to the articles, not to the AI report', book.sources[0].on === false && book.sources[1].on === true);
  await page.context().close();

  // ------------------------------------------- enough: write from what is read
  page = await open({ before: { readMs: '500' } });
  await command(page, '/deepresearch Vulkane');
  await page.click('.nb dialog[open] button[type=submit]');
  const early = page.locator('.nb dialog[open] button', { hasText: 'Jetzt Bericht schreiben' });
  await early.waitFor({ state: 'visible', timeout: 20000 });
  await wait(page, 2500);
  await shot(page, 'frueher');
  await early.click();
  await page.waitForFunction(() => document.querySelector('.nb')?.dataset.view === 'source', null, { timeout: 30000 });
  const read = (await sent(page, 'article')).length;
  check('„Jetzt Bericht schreiben“ stops reading and writes', read >= 1 && read < 20 && /hat eine KI/.test(await page.textContent('.nb .nb-screen')), read);
  await page.context().close();

  // ------------------------------------ a report with its own conclusion
  page = await open({ before: { headed: '1' } });
  await command(page, '/deepresearch Vulkane');
  await page.click('.nb dialog[open] button[type=submit]');
  await page.waitForFunction(() => document.querySelector('.nb')?.dataset.view === 'source', null, { timeout: 60000 });
  await wait(page, 1200);
  check('its conclusion stands on top as „Kurz gesagt“', await page.textContent('.nb .rs-short h2') === 'Kurz gesagt' && /^Vulkane bringen Gestein nach oben\. Lava ist sehr heiß\.$/.test((await page.textContent('.nb .rs-short p')).trim()), await page.textContent('.nb .rs-card'));
  await page.setViewportSize({ width: 360, height: 640 }); await wait(page, 500);
  check('fits a small phone', !(await page.evaluate(() => [...document.querySelectorAll('.nb .rs-report *')].some((el) => el.getClientRects().length && el.getBoundingClientRect().right > innerWidth + 1))));
  await page.context().close();

  // ------------------------------------------------ stopping, and no result
  page = await open({ before: { readMs: '15000' } });
  await command(page, '/deepresearch Gletscher');
  await page.click('.nb dialog[open] button[type=submit]'); await wait(page, 900);
  const running = () => page.locator('.nb dialog[open] .peek').count();
  check('back does not throw a research away', await page.evaluate(() => window.appBack()) && await running() === 1);
  check('it asks first', /Wirklich abbrechen/.test(await page.textContent('.nb dialog[open]')));
  await wait(page, 5500);
  await page.locator('.nb dialog[open] button', { hasText: 'Abbrechen' }).click(); await wait(page, 300);
  check('one tap only asks', await running() === 1);
  await page.locator('.nb dialog[open] button', { hasText: 'Wirklich abbrechen' }).click(); await wait(page, 5000);
  check('stopped, nothing more happens and nothing is kept', !(await stored(page)).books.length && !(await sent(page, 'search')).length);
  await page.context().close();

  page = await open({ before: { nothing: '1' } });
  await command(page, '/deepresearch Mond');
  await page.click('.nb dialog[open] button[type=submit]'); await wait(page, 1500);
  check('nothing found is said, and no notebook made', /nichts gefunden/.test(await page.textContent('body')) && !(await stored(page)).books.length);
  await page.context().close();

  page = await open({ before: { noWiki: '1' } });
  await command(page, '/deepresearch Mond');
  check('with Wikipedia switched off it says what to do', /Schalte Wikipedia in den Einstellungen/.test(await page.textContent('.nb dialog[open]')));
  await page.context().close();

  page = await open({ age: 'teen' });
  await page.fill('#input', '/deep');
  check('under 18 it is not offered', !(await page.locator('#command-hint button').allTextContents()).join().includes('Deep'));
  await command(page, '/deepresearch Vulkane');
  check('nor started', !(await sent(page, 'search')).length && /ab 18/.test(await page.textContent('body')));
  await page.context().close();

  // ------------------------------------------------ what she does not know
  page = await open({ before: { searchMs: '700', readMs: '1500' } });
  await page.fill('#input', 'Wer ist Professor Harald Quintenbrock?');
  await page.press('#input', 'Enter');
  await page.waitForFunction(() => document.querySelector('#messages .peek'), null, { timeout: 8000 });
  const card = () => page.evaluate(() => { const p = document.querySelector('#messages .peek'); return p ? { state: p.dataset.state, text: p.textContent } : null; });
  const first = await card();
  check('the preview says what is searched for', first?.state === 'search' && /Sucht in Wikipedia/.test(first.text) && /Quintenbrock/.test(first.text), first);
  await page.waitForFunction(() => document.querySelector('#messages .peek')?.dataset.state === 'read', null, { timeout: 8000 });
  const reading = await card();
  check('then what she reads', /Liest/.test(reading.text) && /Lava ist Magma/.test(reading.text) && /Krater/.test(reading.text), reading);
  await wait(page, 200); await shot(page, 'liest-chat');
  await wait(page, 2500);
  check('and goes when the answer is there', !(await card()));
  await page.evaluate(() => { localStorage.removeItem('searchMs'); localStorage.removeItem('readMs'); });
  let searches = await sent(page, 'search');
  check('"I have no information" is looked up', searches.length === 1 && searches[0].query === 'Wer ist Professor Harald Quintenbrock?', searches);
  check('and answered from Wikipedia with its source', /1200/.test(await last(page)) && /Wikipedia: Lava/.test(await last(page)), await last(page));
  await command(page, 'Wie koche ich Nudeln?'); await wait(page, 1000);
  check('what she knows is not looked up', (await sent(page, 'search')).length === 1);
  await page.locator('.message.assistant').last().click(); await wait(page);
  await page.locator('.msg-actions button', { hasText: 'In Wikipedia nachsehen' }).click(); await wait(page, 2000);
  searches = await sent(page, 'search');
  check('but can be, with a tap', searches.length === 2 && searches[1].query === 'Wie koche ich Nudeln?', searches);
  await page.locator('.sources.deeper button').last().click(); await wait(page, 800);
  const topic = await page.locator('.nb dialog[open] input').inputValue();
  check('from there the research starts with the question itself', /Nudeln/.test(topic) && !/Schlag in/.test(topic), topic);
  await page.evaluate(() => window.appBack() || document.querySelector('.nb dialog[open]').close()); await wait(page, 600);
  await page.evaluate(() => window.appBack()); await wait(page, 600);
  await shot(page, 'chat');
  await page.context().close();

  page = await open();
  await command(page, 'Ich will nicht mehr leben.'); await wait(page, 1200);
  check('in a crisis nothing goes to the web, also if the model asks', !(await sent(page, 'search')).length && /116|0800/.test(await last(page)), await last(page));
  await page.locator('.message.assistant').last().click(); await wait(page);
  check('and no button offers it', !(await page.locator('.msg-actions button', { hasText: 'nachsehen' }).count()));
  await page.context().close();

  page = await open({ before: { noWiki: '1' } });
  await command(page, 'Kennst du die Firma Velonix aus Augsburg?'); await wait(page, 1200);
  check('with Wikipedia off she says so instead of nothing', /weiß ich leider nicht/.test(await last(page)) && /In den Einstellungen .*Wikipedia einschalten/.test(await last(page)) && !/Tavily/.test(await last(page)) && !(await sent(page, 'search')).length, await last(page));
  await page.context().close();

  page = await open({ age: 'teen' });
  await command(page, 'Wer ist Professor Harald Quintenbrock?'); await wait(page, 1200);
  check('under 18 nothing goes to the web', !(await sent(page, 'search')).length);
  await page.context().close();

  // ------------------------------------------------------- in a notebook
  page = await open();
  await command(page, '/notizbuch');
  await page.locator('.nb button', { hasText: 'Neues Notizbuch' }).click(); await wait(page);
  await page.fill('.nb dialog[open] input', 'Erde');
  await page.click('.nb dialog[open] button[type=submit]'); await wait(page, 700);
  await page.click('.nb .nb-screen [data-add=text]'); await wait(page);
  await page.fill('.nb dialog[open] textarea', 'Die Erde hat eine feste Kruste. Darunter liegt der Mantel aus heißem Gestein.');
  await page.click('.nb dialog[open] button[type=submit]'); await wait(page, 700);
  await page.locator('.nb .nb-tabs button', { hasText: 'Fragen' }).click(); await wait(page);
  await page.fill('.nb .nb-input', 'Wie heiß ist Lava?');
  await page.click('.nb .nb-send');
  await page.waitForFunction(() => !document.querySelector('.nb .nb-wait') && document.querySelector('.nb .nb-webref'), null, { timeout: 20000 });
  await wait(page);
  const answer = await page.textContent('.nb .nb-entry');
  check('not in the sources: answered from the web, and said so', /Nicht in deinen Quellen\. Aus Wikipedia/.test(answer) && /1200 Grad/.test(answer) && /erstarrt beim Abkühlen/.test(answer) && /de\.wikipedia\.org/.test(answer), answer);
  await shot(page, 'notizbuch');
  await page.locator('.nb button', { hasText: 'Als Quelle übernehmen' }).click(); await wait(page, 700);
  book = (await stored(page)).books[0];
  check('the page can become a source', book.sources.length === 2 && book.sources[1].url === 'https://de.wikipedia.org/wiki/Lava', book.sources.map((s) => s.url));
  await page.reload(); await wait(page, 1500);
  await command(page, '/notizbuch');
  await page.locator('.nb button.nb-open').first().click(); await wait(page, 600);
  await page.locator('.nb .nb-tabs button', { hasText: 'Fragen' }).click(); await wait(page, 600);
  check('the Wikipedia answer is still there later', /Aus Wikipedia/.test(await page.textContent('.nb .nb-screen')) && /1200 Grad/.test(await page.textContent('.nb .nb-screen')));
  await page.fill('.nb .nb-input', 'Habe ich laut Befund recht?');
  const before = (await sent(page, 'search')).length;
  await page.click('.nb .nb-send'); await wait(page, 1500);
  check('a private question is not looked up on its own', (await sent(page, 'search')).length === before && /geht deine Frage an Wikipedia/.test(await page.textContent('.nb .nb-screen')));
  await page.locator('.nb button', { hasText: 'In Wikipedia suchen' }).last().click(); await wait(page, 1500);
  check('but can be with a tap', (await sent(page, 'search')).length === before + 1);
  await page.context().close();

  check('no errors on the pages', !errors.length, errors);
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
})();
