// Deep research and looking up what she does not know, with a stand-in for the
// app (model and search service).
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.RS_PORT || 8784);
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
      later({ type: 'keys', tavily: !localStorage.getItem('noKey'), elevenlabs: false, deepseek: false, openrouter: false, provider: 'gemma', openrouterModel: '' });
    }
    if (m.type === 'search') {
      later({ type: 'results', id: m.id, results: [
        { title: 'Lava', url: 'https://lava.example.net/a', content: 'Lava ist Magma, das an die Oberfläche gekommen ist.', text: 'Lava ist flüssiges Gestein, das aus einem Vulkan an die Oberfläche gekommen ist. Sie ist bis zu 1200 Grad heiß und erstarrt beim Abkühlen. Dabei entstehen Gesteine wie Basalt, die man an vielen Orten findet.' },
        { title: 'Böse', url: 'javascript:alert(1)', content: 'Nie.' },
      ] }, 60);
    }
    if (m.type === 'research') {
      const reply = (results, ms = 30) => later({ type: 'results', id: m.id, results }, ms);
      if (m.step === 'start') return localStorage.getItem('startFails') ? later({ type: 'results', id: m.id, error: 'Recherche: Dein Kontingent ist aufgebraucht.' }) : reply({ job: 'job-1234-abcd' });
      if (m.step === 'status') {
        if (localStorage.getItem('slow')) return reply({ status: 'in_progress' });
        return reply({ status: 'completed', report: '# Vulkane\n\n## Aufbau\nEin Vulkan hat eine **Magmakammer** [1].\n\n- Er hat einen Schlot [2].\n<img src=x onerror="window.__hacked=1">\n\n## Sources\n1. https://a.example.org/x', sources: [
          { title: 'Vulkan – Aufbau', url: 'https://a.example.org/x' }, { title: 'Schlot', url: 'https://b.example.org/y' },
          { title: 'Böse', url: 'javascript:alert(1)' },
        ] });
      }
      if (m.step === 'pages') return reply([{ url: 'https://a.example.org/x', text: 'Ein Vulkan hat unter sich eine Magmakammer. Von dort steigt das heiße Gestein durch den Schlot nach oben. Am Gipfel liegt der Krater, eine runde Vertiefung. Bei einem Ausbruch treten Lava, Asche und Gase aus.' }]);
    }
    if (m.type === 'generate') {
      const number = (end) => m.text.split('\n').find((line) => line.endsWith(end))?.match(/^\[(\d+)\]/)?.[1];
      const question = m.text.split('FRAGE: ')[1] ?? '';
      if (question) {
        const n = number('erstarrt beim Abkühlen.');
        return answerWith(m.id, n && /heiß/.test(question) ? `ANTWORT: Bis zu 1200 Grad.\nBELEG: ${n}` : 'Das steht nicht in deinen Quellen.');
      }
      if (/Suchergebnisse aus dem Internet/.test(m.text)) return answerWith(m.id, '[happy] Laut dem Internet ist Lava bis zu 1200 Grad heiß.');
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
  check('and says what it costs', /4 bis 110/.test(await page.textContent('.nb dialog[open]')));
  await shot(page, 'start');
  await page.click('.nb dialog[open] button[type=submit]');
  await page.waitForFunction(() => document.querySelector('.nb')?.dataset.view === 'source', null, { timeout: 20000 });
  await wait(page, 900);
  const start = (await sent(page, 'research')).find((m) => m.step === 'start');
  check('the topic goes out as a German research task', start.input.includes('Vulkane') && start.input.includes('Deutsch') && start.deep === false, start);
  const shown = await page.textContent('.nb .nb-screen');
  check('the report is shown, said to be from an AI', /von einer KI|hat eine KI/.test(shown) && /Magmakammer \[1\]/.test(shown) && !/\*\*|##|Sources/.test(shown), shown.slice(0, 300));
  check('and lists its pages', /\[2\] Schlot · b\.example\.org/.test(shown) && !/javascript:/.test(shown));
  check('markup in it stays text', !(await page.evaluate(() => window.__hacked)));
  await shot(page, 'bericht');
  await page.locator('.nb .nb-listed', { hasText: 'Schlot' }).click(); await wait(page);
  check('a page of the report opens', (await sent(page, 'open')).at(-1)?.url === 'https://b.example.org/y' && await page.locator('.nb .nb-text .nb-h').count() >= 2);
  let book = (await stored(page)).books[0];
  check('a notebook of that name holds report and page', book.name === 'Vulkane' && book.sources.map((s) => s.kind).join() === 'report,web', book.sources.map((s) => s.kind));
  check('questions go to the page, not to the AI report', book.sources[0].on === false && book.sources[1].on === true);
  check('nothing is left under way', !(await page.evaluate(() => localStorage.getItem('research'))));
  await page.context().close();

  // ------------------------------------------------ closing while it runs
  page = await open({ before: { slow: '1' } });
  await command(page, '/deepresearch Gletscher');
  await page.click('.nb dialog[open] button[type=submit]'); await wait(page, 900);
  await page.locator('.nb dialog[open] button', { hasText: 'Im Hintergrund weiter' }).click(); await wait(page, 700);
  check('closed, the task is kept', /Gletscher/.test(await page.evaluate(() => localStorage.getItem('research'))));
  check('and the list shows it', /Deep Research zu „Gletscher“/.test(await page.textContent('.nb .nb-screen')));
  await shot(page, 'laeuft');
  await page.evaluate(() => localStorage.removeItem('slow'));
  await command(page, '/deepresearch').catch(() => {});
  await page.locator('.nb button', { hasText: 'Ansehen' }).first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelector('.nb')?.dataset.view === 'source', null, { timeout: 20000 });
  check('later the report is fetched without a second task', (await sent(page, 'research')).filter((m) => m.step === 'start').length === 1 && (await stored(page)).books[0].name === 'Gletscher');
  await page.context().close();

  page = await open({ before: { startFails: '1' } });
  await command(page, '/deepresearch Mond');
  await page.click('.nb dialog[open] button[type=submit]'); await wait(page, 900);
  check('a refusal is said and nothing is kept', /Kontingent/.test(await page.textContent('.nb')) && !(await page.evaluate(() => localStorage.getItem('research'))));
  await page.context().close();

  page = await open({ age: 'teen' });
  await page.fill('#input', '/deep');
  check('under 18 it is not offered', !(await page.locator('#command-hint button').allTextContents()).join().includes('Deep'));
  await command(page, '/deepresearch Vulkane');
  check('nor started', !(await sent(page, 'research')).length && /ab 18/.test(await page.textContent('body')));
  await page.context().close();

  // ------------------------------------------------ what she does not know
  page = await open();
  await command(page, 'Wer ist Professor Harald Quintenbrock?'); await wait(page, 1500);
  let searches = await sent(page, 'search');
  check('"I have no information" is looked up', searches.length === 1 && searches[0].query === 'Wer ist Professor Harald Quintenbrock?', searches);
  check('and answered from the web with its source', /1200/.test(await last(page)) && /lava\.example\.net/.test(await last(page)), await last(page));
  await command(page, 'Wie koche ich Nudeln?'); await wait(page, 1000);
  check('what she knows is not looked up', (await sent(page, 'search')).length === 1);
  await page.locator('.message.assistant').last().click(); await wait(page);
  await page.locator('.msg-actions button', { hasText: 'Im Web nachsehen' }).click(); await wait(page, 2000);
  searches = await sent(page, 'search');
  check('but can be, with a tap', searches.length === 2 && searches[1].query === 'Wie koche ich Nudeln?', searches);
  await shot(page, 'chat');
  await page.context().close();

  page = await open();
  await command(page, 'Ich will nicht mehr leben.'); await wait(page, 1200);
  check('in a crisis nothing goes to the web, also if the model asks', !(await sent(page, 'search')).length && /116|0800/.test(await last(page)), await last(page));
  await page.locator('.message.assistant').last().click(); await wait(page);
  check('and no button offers it', !(await page.locator('.msg-actions button', { hasText: 'Im Web' }).count()));
  await page.context().close();

  page = await open({ before: { noKey: '1' } });
  await command(page, 'Kennst du die Firma Velonix aus Augsburg?'); await wait(page, 1200);
  check('without a key she says so instead of nothing', /weiß ich leider nicht/.test(await last(page)) && /Tavily/.test(await last(page)) && !(await sent(page, 'search')).length, await last(page));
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
  check('not in the sources: answered from the web, and said so', /Nicht in deinen Quellen\. Aus dem Web:/.test(answer) && /1200 Grad/.test(answer) && /erstarrt beim Abkühlen/.test(answer) && /lava\.example\.net/.test(answer), answer);
  await shot(page, 'notizbuch');
  await page.locator('.nb button', { hasText: 'Als Quelle übernehmen' }).click(); await wait(page, 700);
  book = (await stored(page)).books[0];
  check('the page can become a source', book.sources.length === 2 && book.sources[1].url === 'https://lava.example.net/a', book.sources.map((s) => s.url));
  await page.reload(); await wait(page, 1500);
  await command(page, '/notizbuch');
  await page.locator('.nb button.nb-open').first().click(); await wait(page, 600);
  await page.locator('.nb .nb-tabs button', { hasText: 'Fragen' }).click(); await wait(page, 600);
  check('the web answer is still there later', /Aus dem Web/.test(await page.textContent('.nb .nb-screen')) && /1200 Grad/.test(await page.textContent('.nb .nb-screen')));
  await page.fill('.nb .nb-input', 'Habe ich laut Befund recht?');
  const before = (await sent(page, 'search')).length;
  await page.click('.nb .nb-send'); await wait(page, 1500);
  check('a private question is not looked up on its own', (await sent(page, 'search')).length === before && /geht deine Frage an Tavily/.test(await page.textContent('.nb .nb-screen')));
  await page.locator('.nb button', { hasText: 'Im Web suchen' }).last().click(); await wait(page, 1500);
  check('but can be with a tap', (await sent(page, 'search')).length === before + 1);
  await page.context().close();

  check('no errors on the pages', !errors.length, errors);
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
})();
