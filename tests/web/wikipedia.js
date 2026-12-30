// Looking things up in Wikipedia, for someone without a search key: with a
// stand-in for the app (model and Wikipedia).
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.WP_PORT || 8785);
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
    later({ type: 'token', id, text: answer });
    later({ type: 'done', id }, 40);
  };
  const keys = () => later({ type: 'keys', wikipedia: localStorage.getItem('wiki') !== 'off', elevenlabs: false, deepseek: false, openrouter: false, provider: 'gemma', openrouterModel: '' });
  window.GemmaNative = { postMessage(raw) {
    const m = JSON.parse(raw);
    window.__sent.push(m);
    if (m.type === 'status') {
      later({ type: 'status', state: 'ready', engine: 'gemma' });
      keys();
    }
    if (m.type === 'keys' && 'wikipedia' in m) {
      localStorage.setItem('wiki', m.wikipedia ? 'on' : 'off');
      keys();
    }
    if (m.type === 'search') {
      later({ type: 'results', id: m.id, results: [
        { title: 'Lava', url: 'https://de.wikipedia.org/wiki/Lava', content: 'Lava ist Magma, das an die Oberfläche gekommen ist.', text: 'Lava ist flüssiges Gestein, das aus einem Vulkan an die Oberfläche gekommen ist. Sie ist bis zu 1200 Grad heiß und erstarrt beim Abkühlen. Dabei entstehen Gesteine wie Basalt, die man an vielen Orten findet.' },
      ] }, 60);
    }
    if (m.type === 'generate') {
      const question = m.text.split('FRAGE: ')[1] ?? '';
      if (question) {
        const n = m.text.split('\n').find((line) => line.endsWith('erstarrt beim Abkühlen.'))?.match(/^\[(\d+)\]/)?.[1];
        return answerWith(m.id, n && /heiß/.test(question) ? `ANTWORT: Bis zu 1200 Grad.\nBELEG: ${n}` : 'Das steht nicht in deinen Quellen.');
      }
      if (/Auszüge aus Wikipedia/.test(m.text)) return answerWith(m.id, '[happy] Lava ist bis zu 1200 Grad heiß.');
      if (/Quintenbrock/.test(m.text)) return answerWith(m.id, '[neutral] Ich habe keine Informationen über diese Person.');
      if (/Diagnose/.test(m.text)) return answerWith(m.id, '[suche] Diagnose');
      if (/Wetter/.test(m.text)) return answerWith(m.id, '[suche] Wetter Köln');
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
  const shot = (page, name) => page.screenshot({ path: `${out}/wp-${name}.png` });

  // --------------------------------------------------------------- the chat
  let page = await open();
  await command(page, 'Wer ist Professor Harald Quintenbrock?'); await wait(page, 1500);
  let searches = await sent(page, 'search');
  check('what she does not know is looked up, without any key', searches.length === 1 && searches[0].query === 'Wer ist Professor Harald Quintenbrock?', searches);
  const asked = await sent(page, 'generate');
  check('she is told that she has Wikipedia', /Du kannst in Wikipedia nachschlagen/.test(asked[0].system) && !/Du hast eine Internetsuche|Du hast kein Internet/.test(asked[0].system), asked[0].system.slice(-900));
  check('she is given the article before she answers, in one go', asked.length === 1 && /Auszüge aus Wikipedia/.test(asked[0].text), asked);
  let answer = await last(page);
  check('the answer names Wikipedia, the licence and the article', /In Wikipedia nachgeschlagen \(CC BY-SA 4\.0\)/.test(answer) && /Wikipedia: Lava/.test(answer), answer);
  await shot(page, 'chat');
  await command(page, 'Was ist die Diagnose meiner Mutter?'); await wait(page, 1000);
  check('what is personal is not looked up, even if the model asks', (await sent(page, 'search')).length === 1 && /persönlich/.test(await last(page)), await last(page));
  await command(page, 'Wie wird das Wetter in Köln?'); await wait(page, 1200);
  check('the weather is not looked for in an encyclopaedia', (await sent(page, 'search')).length === 1 && /nicht in Wikipedia/.test(await last(page)), await last(page));
  await command(page, 'Wie koche ich Nudeln?'); await wait(page, 1000);
  await page.locator('.message.assistant').last().click(); await wait(page);
  await page.locator('.msg-actions button', { hasText: 'In Wikipedia nachsehen' }).click(); await wait(page, 2000);
  searches = await sent(page, 'search');
  check('anything can be looked up with a tap', searches.length === 2 && searches[1].query === 'Wie koche ich Nudeln?', searches);

  // ------------------------------------------------------------- the switch
  await page.click('#menu-button'); await page.click('[data-tab=keys]'); await wait(page);
  check('the menu has it switched on', await page.isChecked('#wikipedia'));
  await shot(page, 'menu');
  await page.click('#wikipedia'); await wait(page);
  check('switching it off is saved at once', (await sent(page, 'keys')).some((m) => m.wikipedia === false) && !(await page.isChecked('#wikipedia')));
  await page.click('#menu-close'); await wait(page);
  await command(page, 'Wer ist Professor Harald Quintenbrock?'); await wait(page, 1200);
  check('then nothing is looked up, and her own answer stands', (await sent(page, 'search')).length === 2 && /keine Informationen/.test(await last(page)), await last(page));
  await page.context().close();

  // ---------------------------------------------------------------- under 18
  page = await open({ age: 'teen' });
  await command(page, 'Wer ist Professor Harald Quintenbrock?'); await wait(page, 1200);
  check('under 18 nothing goes out', !(await sent(page, 'search')).length && !/Du kannst in Wikipedia/.test((await sent(page, 'generate'))[0].system));
  await page.click('#menu-button'); await page.click('[data-tab=keys]'); await wait(page);
  check('and there is no switch', !(await page.isVisible('#wikipedia')));
  await page.context().close();

  // --------------------------------------------------------------- notebooks
  page = await open();
  await command(page, '/notizbuch');
  await page.click('.nb .nb-screen button:has-text("Neues Notizbuch")'); await wait(page);
  await page.fill('.nb dialog[open] input', 'Vulkane'); await page.press('.nb dialog[open] input', 'Enter'); await wait(page);
  await page.locator('.nb button', { hasText: 'Quellen in Wikipedia suchen' }).first().click(); await wait(page);
  const sheet = await page.textContent('.nb dialog[open]');
  check('sources can be searched without a key, and it says where', /Gesucht wird in Wikipedia/.test(sheet) && /Deep Research mit Bericht/.test(sheet) && !/Tavily|Schlüssel/.test(sheet), sheet);
  await shot(page, 'sources');
  await page.context().close();

  check('no errors on the pages', !errors.length, errors);
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
})();
