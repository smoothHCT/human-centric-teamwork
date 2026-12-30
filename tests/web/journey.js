// The interface with a stand-in for the app: photo, search, settings, notices.
const { chromium } = require('playwright');
const out = __dirname + '/../out';
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 412, height: 865 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const log = window.__log = [];
    const emit = m => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
    const have = { wikipedia: false, elevenlabs: false, deepseek: false, openrouter: false, provider: 'gemma', openrouterModel: 'google/gemma-4-31b-it:free' };
    window.__emit = emit;
    window.GemmaNative = { postMessage(raw) {
      const m = JSON.parse(raw); log.push(m);
      const later = (msg, ms = 20) => setTimeout(() => emit(msg), ms);
      if (m.type === 'status') { later({ type: 'status', state: 'ready', engine: have.provider }); later({ type: 'voice', state: 'ready', index: 1, count: 2, name: 'Anna' }); later({ type: 'keys', ...have }); }
      if (m.type === 'keys') { for (const k of ['elevenlabs', 'deepseek', 'openrouter']) if (k in m) have[k] = m[k] !== ''; if ('wikipedia' in m) have.wikipedia = m.wikipedia; if (m.provider) have.provider = m.provider; if (m.openrouterModel) have.openrouterModel = m.openrouterModel; if (have.provider !== 'gemma' && !have[have.provider]) have.provider = 'gemma'; later({ type: 'keys', ...have }); later({ type: 'status', state: 'ready', engine: have.provider }); }
      if (m.type === 'tr.scan') later({ type: 'tr.scanned', id: m.id, width: 100, height: 100, lines: [] });
      if (m.type === 'say') { clearTimeout(window.__t); window.__t = setTimeout(() => emit({ type: 'spoken' }), 200); }
      if (m.type === 'search') later(/kaputt/.test(m.query)
        ? { type: 'results', id: m.id, error: 'Suche: Invalid API key (HTTP 401)' }
        : { type: 'results', id: m.id, results: [{ title: 'Karl Testmann', url: 'https://de.wikipedia.org/wiki/Karl_Testmann', content: 'Karl Testmann baute 1900 den ersten Testturm.' }, { title: 'x', url: 'javascript:alert(1)', content: 'y' }] }, 300);
      if (m.type === 'listen') later({ type: 'mic', state: 'listening', onDevice: true });
      if (m.type === 'alarm') later({ type: 'alarmed', id: m.id, error: m.label === 'Kaputt' ? 'Auf diesem Handy habe ich keine Uhr-App gefunden, die das kann.' : '' });
      if (m.type === 'generate') {
        const answer = m.text.startsWith('Auszüge aus Wikipedia') ? '[neutral] Karl Testmann hat 1900 den ersten Testturm gebaut.'
          : /Testmann/.test(m.text) ? '[neutral] [suche] Karl Testmann'
          : /Fehlersuche/.test(m.text) ? '[suche] kaputt'
          : /Nudeln/.test(m.text) ? '[happy] Ganz einfach: in Salzwasser kochen. [suche] Nudeln kochen'
          : /Ich heiße/.test(m.text) ? '[happy] Schön, Karla! [merke: Heißt Karla]'
          : /17 mal/.test(m.text) ? '[neutral] Das ist 391. [merke: 17 mal 23]'
          : /Grüß/.test(m.text) ? '[happy] [winken] Hallo! [geste: daumen] Schön dich zu sehen. [merk'
          : /Kaputt/.test(m.text) && !window.__fixed ? null : /Langsam/.test(m.text) ? '[happy] Eins zwei drei vier fünf sechs sieben acht neun zehn. Und noch viel mehr, das dauert ziemlich lange, bis alles da ist, wirklich sehr lange, noch länger, und noch länger, bis ganz zum Schluss.'
          : m.image ? '[happy] Ich sehe ein rotes Haus neben einem Baum.' : '[happy] Gern!';
        if (answer === null) return later({ type: 'error', id: m.id, message: 'Verbindung weg' });
        const parts = answer.match(/[\s\S]{1,3}/g); let i = 0;
        const t = setInterval(() => { if (i < parts.length) emit({ type: 'token', id: m.id, text: parts[i++] }); else { clearInterval(t); emit({ type: 'done', id: m.id }); } }, 15);
      }
    } };
  });
  const sent = type => page.evaluate(t => window.__log.filter(m => m.type === t), type);
  const clear = () => page.evaluate(() => { window.__log.length = 0; });
  const idle = () => page.waitForFunction(() => !document.querySelector('#send').hasAttribute('data-busy'), null, { timeout: 20000 });
  const ask = async t => { await page.fill('#input', t); await page.click('#send'); await page.waitForTimeout(100); await idle(); };
  const lastReply = () => page.locator('.message.assistant').last().innerText();

  await page.addInitScript(() => localStorage.setItem('field', '1')); // the older checks type
  await page.addInitScript(() => localStorage.setItem('age', 'adult')); // the age question is answered
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await page.waitForTimeout(1500);
  check('menu button shown', await page.isVisible('#menu-button'));
  const openKeys = async () => { await page.click('#menu-button'); await page.click('[data-tab=keys]'); };
  await clear(); await ask('Wer ist Karl Testmann?');
  check('with Wikipedia off there are no search rules', !(await sent('generate'))[0].system.includes('in Wikipedia nachschlagen'));
  check('with Wikipedia off nothing is searched', (await sent('search')).length === 0);

  await page.click('#reset'); await openKeys(); await page.screenshot({ path: `${out}/w-settings.png` });
  await clear(); await page.click('#wikipedia'); await page.waitForTimeout(200);
  check('the switch turns looking up on', (await sent('keys'))[0]?.wikipedia === true && await page.isChecked('#wikipedia'), await sent('keys'));
  await page.click('#menu-close'); await page.waitForTimeout(500);

  // A question about the world is looked up first and answered once.
  await clear(); await ask('Wer ist Karl Testmann?');
  const first = await sent('generate');
  check('a factual question is looked up before she answers', (await sent('search'))[0]?.query === 'Wer ist Karl Testmann?' && first.length === 1 && first[0].text.startsWith('Auszüge aus Wikipedia') && first[0].text.includes('ersten Testturm'), first);
  // Anything else is looked up when the model asks for it.
  await page.click('#reset'); await page.waitForTimeout(600);
  await clear(); await ask('Karl Testmann bitte');
  const g = await sent('generate');
  check('searches what the model asked for', (await sent('search'))[0]?.query === 'Karl Testmann', await sent('search'));
  check('second round has the results', g.length === 2 && g[1].text.includes('ersten Testturm') && g[1].history.at(-1).content.includes('[suche]'), g);
  check('rules and date are in the prompt', g[0].system.includes('in Wikipedia nachschlagen') && /Heute ist \w+, \d+\. \w+ \d{4}\./.test(g[0].system), g[0].system.slice(-80));
  check('answer shown, tag hidden', (await lastReply()).startsWith('Karl Testmann hat 1900') && !(await lastReply()).includes('suche'), await lastReply());
  check('only real web links offered', JSON.stringify(await page.locator('.sources:not(.deeper) button').allInnerTexts()) === '["Wikipedia: Karl Testmann"]', await page.locator('.sources:not(.deeper) button').allInnerTexts());
  check('the search tag is never read out', (await sent('say')).every(m => !/suche/i.test(m.text)), await sent('say'));
  await page.locator('.sources:not(.deeper) button').click();
  check('link opens outside', (await sent('open'))[0]?.url === 'https://de.wikipedia.org/wiki/Karl_Testmann');
  await page.screenshot({ path: `${out}/w-search.png` });
  await clear(); await ask('Danke');
  check('history keeps question and answer only', (await sent('generate'))[0].history.map(h => h.role).join() === 'user,assistant' , (await sent('generate'))[0].history);

  await clear(); await ask('Wie koche ich Nudeln?');
  check('a stray tag later in an answer is dropped', (await sent('search')).length === 0 && (await lastReply()) === 'Ganz einfach: in Salzwasser kochen.', await lastReply());
  await clear(); await ask('Fehlersuche bitte');
  check('a failed search is said in her answer, with the reason', /nicht nachschlagen\..*Invalid API key/.test(await lastReply()), await lastReply());

  await page.click('#reset');
  await page.setInputFiles('#file', __dirname + '/../out/scene.jpg'); await page.waitForTimeout(500);
  check('the writing on a photo is looked for at once', (await sent('tr.scan')).length === 1);
  await page.evaluate(() => window.appBack()); await page.waitForTimeout(700);
  check('photo preview, send enabled without text', await page.isVisible('#photo img') && await page.isEnabled('#send'));
  await page.screenshot({ path: `${out}/w-chosen.png` });
  await clear(); await page.click('#send'); await idle();
  const p = (await sent('generate'))[0];
  check('photo goes to the model with a question', p.text === 'Was ist auf diesem Foto zu sehen?' && p.image.startsWith('/9j/') && p.history.length === 0, { text: p.text, image: p.image?.slice(0, 10) });
  check('photo shown in the chat, preview gone', await page.isVisible('.message.user img') && !(await page.isVisible('#photo')));
  await clear(); await ask('Welche Farbe hat es?');
  check('later messages carry no photo', !(await sent('generate'))[0].image && !('image' in (await sent('generate'))[0].history[0]));
  await page.screenshot({ path: `${out}/w-photo.png` });

  await page.evaluate(() => window.__emit({ type: 'notice', text: 'ElevenLabs: quota exceeded (HTTP 401)' })); await page.waitForTimeout(200);
  check('voice problems are shown', (await page.textContent('#voice-note')).includes('quota exceeded'));
  await openKeys(); await clear(); await page.click('#wikipedia'); await page.waitForTimeout(200);
  check('and off again', (await sent('keys'))[0]?.wikipedia === false, await sent('keys'));
  await page.click('#menu-close'); await page.waitForTimeout(500);
  // ---------------------------------------------- memory and chats
  const openTab = async (tab) => { await page.click('#menu-button'); await page.click(`[data-tab=${tab}]`); };
  const count = (selector) => page.locator(selector).count();
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(1200);
  await clear(); await ask('Ich heiße Karla.');
  check('a note is made and shown', (await page.innerText('.learned')).includes('Gemerkt: Heißt Karla'), await lastReply());
  check('the tag is neither shown nor read', !(await lastReply()).includes('merke') && (await sent('say')).every(m => !/merke|Heißt/.test(m.text)), await sent('say'));
  await clear(); await ask('Was ist 17 mal 23?');
  check('nothing is learned from a question', await count('.learned') === 1);
  check('what is known goes into the prompt', (await sent('generate'))[0].system.includes('sicher über sie: Heißt Karla.'));
  await clear(); await ask('Grüß mich');
  check('gesture tags are not shown', (await lastReply()) === 'Hallo! Schön dich zu sehen.', await lastReply());
  check('gesture tags are not read', (await sent('say')).every(m => !/\[|winken|daumen/.test(m.text)), await sent('say'));
  await page.screenshot({ path: `${out}/w-note.png` });

  await page.reload(); await page.waitForTimeout(1500);
  check('the chat is back after a restart', await count('.message.user') === 3 && (await page.locator('.message.user').first().innerText()) === 'Ich heiße Karla.', await count('.message'));
  await clear(); await ask('Danke');
  check('and the model gets it as history', (await sent('generate'))[0].history.length === 6 && Object.keys((await sent('generate'))[0].history[0]).join() === 'role,content', (await sent('generate'))[0].history);

  await page.click('#reset'); await ask('Erzähl mir was');
  await openTab('chats'); await page.screenshot({ path: `${out}/w-chats.png` });
  check('both chats are listed, newest first', JSON.stringify(await page.locator('#chat-list .entry strong').allInnerTexts()) === '["Erzähl mir was","Ich heiße Karla."]', await page.locator('#chat-list .entry strong').allInnerTexts());
  await page.locator('#chat-list .entry').nth(1).click(); await page.waitForTimeout(200);
  await page.waitForTimeout(500); // the sheet takes a moment to leave
  check('an old chat opens again', await count('.message.user') === 4 && !(await page.isVisible('#menu')), await count('.message.user'));
  await openTab('chats'); await page.locator('#chat-list .remove').nth(1).click();
  check('deleting asks first', await count('#chat-list li') === 2 && (await page.locator('#chat-list .remove').nth(1).innerText()) === 'Löschen?');
  await page.locator('#chat-list .remove').nth(1).click(); await page.waitForTimeout(100);
  check('then the open chat is gone', await count('#chat-list li') === 1 && await count('.message') === 0);

  // ---------------------------------------------- what she knows
  await page.click('[data-tab=facts]');
  await page.fill('#fact-new', 'Mag Tee'); await page.press('#fact-new', 'Enter');
  await page.screenshot({ path: `${out}/w-facts.png` });
  check('notes can be added by hand', JSON.stringify(await page.locator('.fact').allInnerTexts()) === '["Heißt Karla","Mag Tee"]', await page.locator('.fact').allInnerTexts());
  await page.locator('#fact-list .remove').first().click(); await page.locator('#fact-list .remove').first().click();
  check('and forgotten', JSON.stringify(await page.locator('.fact').allInnerTexts()) === '["Mag Tee"]');

  // ---------------------------------------------- characters
  await page.click('[data-tab=persona]'); await page.screenshot({ path: `${out}/w-persona.png` });
  check('five ready-made characters', await count('#persona-list li') === 5);
  await page.locator('#persona-list .entry', { hasText: 'Frech' }).click(); await page.click('#menu-close'); await page.waitForTimeout(500);
  await clear(); await ask('Hi');
  check('the character is in the prompt', (await sent('generate'))[0].system.includes('Du bist Pfiff, eine freche Computerfigur'));
  await openTab('persona'); await page.click('#persona-new');
  await page.fill('#persona-name', 'Köchin'); await page.fill('#persona-prompt', 'Du bist eine begeisterte Köchin.');
  await page.screenshot({ path: `${out}/w-own.png` });
  await page.locator('#persona-form button[type=submit]').click();
  check('an own one can be made and is chosen', await count('#persona-list li') === 6 && (await page.locator('#persona-list .entry[aria-pressed=true] strong').innerText()) === 'Köchin');
  await page.click('#menu-close'); await page.waitForTimeout(500); await page.reload(); await page.waitForTimeout(1500);
  await clear(); await ask('Hi');
  check('it stays chosen after a restart', (await sent('generate'))[0].system.includes('begeisterte Köchin'));
  await openTab('persona'); await page.locator('#persona-list .remove').click(); await page.locator('#persona-list .remove').click();
  check('deleting it goes back to the first', await count('#persona-list li') === 5 && (await page.locator('#persona-list .entry[aria-pressed=true] strong').innerText()) === 'Glimm');
  await page.click('#menu-close'); await page.waitForTimeout(500);
  await clear(); await ask('Ich heiße Karla.'); await page.locator('.learned button').last().click();
  await openTab('facts');
  check('a note can be taken back', JSON.stringify(await page.locator('.fact').allInnerTexts()) === '["Mag Tee"]', await page.locator('.fact').allInnerTexts());
  await page.click('#menu-close'); await page.waitForTimeout(500);
  await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(300);
  check('header fits a narrow phone', await page.evaluate(() => document.documentElement.scrollWidth <= 360 && [...document.querySelectorAll('header button:not([hidden])')].every(b => b.getBoundingClientRect().right <= 360)));
  await openTab('persona'); await page.screenshot({ path: `${out}/w-narrow.png` });
  // DeepSeek as an alternative
  await page.setViewportSize({ width: 412, height: 865 });
  if (await page.isVisible('#menu')) await page.click('#menu-close'); await page.waitForTimeout(500);
  await page.click('#menu-button'); await page.click('[data-tab=keys]');
  const provider = n => page.locator('#provider-list .entry').nth(n);
  check('Gemma is chosen at first', (await provider(0).getAttribute('aria-pressed')) === 'true' && (await provider(1).getAttribute('aria-pressed')) === 'false');
  await clear(); await provider(1).click();
  check('without a key it asks for one', await page.isVisible('#need-key') && (await sent('keys')).length === 0 && await page.evaluate(() => document.activeElement.id === 'key-deepseek'));
  await page.screenshot({ path: `${out}/w-ai.png` });
  await page.fill('#key-deepseek', ' sk-123 '); await page.press('#key-deepseek', 'Enter'); await page.waitForTimeout(200);
  check('saving the key chooses DeepSeek', JSON.stringify((await sent('keys')).map(m => [m.deepseek, m.provider])) === '[["sk-123","deepseek"]]', await sent('keys'));
  check('the header says so', (await page.textContent('header')).includes('DeepSeek · online'), await page.textContent('header'));
  await clear(); await ask('Hallo du');
  check('and still does after a reply', (await page.textContent('header')).includes('DeepSeek · online'), await page.textContent('header'));
  const d = (await sent('generate'))[0];
  check('prompt does not claim to run on the device', !d.system.includes('lokal auf dem Gerät') && d.system.startsWith('Du bist eine Gesprächspartnerin in einer App') && d.system.includes('Mag Tee'), d.system.slice(0, 120));
  check('the key is not in the request', !JSON.stringify(d).includes('sk-123'));
  await page.click('#menu-button'); await page.click('[data-tab=keys]');
  check('key can be removed, field stays empty', await page.isVisible('#set-deepseek') && (await page.inputValue('#key-deepseek')) === '' && !(await page.isVisible('#need-key')));
  await page.screenshot({ path: `${out}/w-ai2.png` });
  await clear(); await provider(0).click(); await page.waitForTimeout(150);
  check('and back to Gemma', (await sent('keys'))[0]?.provider === 'gemma' && (await provider(0).getAttribute('aria-pressed')) === 'true');
  await page.click('#menu-close'); await page.waitForTimeout(500);
  await clear(); await ask('Noch da?');
  check('with Gemma the prompt is as before', (await sent('generate'))[0].system.includes('lokal auf dem Gerät'));
  check('header back', (await page.textContent('header')).includes('Gemma 4 · lokal'));
  // OpenRouter and its models
  await page.click('#menu-button'); await page.click('[data-tab=keys]');
  const models = () => page.locator('#model-list .entry strong').allInnerTexts();
  check('no model list for Gemma', !(await page.isVisible('#model-list')) && !(await page.isVisible('#other-model')));
  await clear(); await page.locator('#provider-list .entry', { hasText: 'OpenRouter' }).click();
  check('asks for the OpenRouter key and shows the models', (await page.innerText('#need-key')).includes('OpenRouter-Schlüssel') && (await models()).length === 5 && await page.evaluate(() => document.activeElement.id === 'key-openrouter'), await models());
  await page.screenshot({ path: `${out}/w-or.png` });
  await page.fill('#key-openrouter', 'sk-or-1'); await page.press('#key-openrouter', 'Enter'); await page.waitForTimeout(200);
  check('saving chooses OpenRouter', JSON.stringify((await sent('keys')).map(m => [m.openrouter, m.provider])) === '[["sk-or-1","openrouter"]]', await sent('keys'));
  check('header says OpenRouter', (await page.textContent('header')).includes('OpenRouter · online'));
  await page.setViewportSize({ width: 360, height: 780 });
  check('header still fits a narrow phone', await page.evaluate(() => document.documentElement.scrollWidth <= 360 && [...document.querySelectorAll('header button:not([hidden])')].every(b => b.getBoundingClientRect().right <= 360)));
  await page.setViewportSize({ width: 412, height: 865 });
  await page.click('#menu-button'); await page.click('[data-tab=keys]');
  await clear(); await page.locator('#model-list .entry', { hasText: 'Claude Sonnet' }).click(); await page.waitForTimeout(150);
  check('a model can be chosen', (await sent('keys'))[0]?.openrouterModel === '~anthropic/claude-sonnet-latest' && (await page.locator('#model-list .entry[aria-pressed=true] strong').innerText()) === 'Claude Sonnet', await sent('keys'));
  await clear(); await page.fill('#other-model', ' mistralai/mistral-5-flash '); await page.press('#other-model', 'Enter'); await page.waitForTimeout(200);
  check('an own model can be typed in', (await sent('keys'))[0]?.openrouterModel === 'mistralai/mistral-5-flash', await sent('keys'));
  await page.click('#menu-button'); await page.click('[data-tab=keys]');
  check('it joins the list as chosen', (await models()).length === 6 && (await page.locator('#model-list .entry[aria-pressed=true] strong').innerText()) === 'mistralai/mistral-5-flash');
  await page.locator('#provider-list .entry', { hasText: 'Gemma' }).click(); await page.waitForTimeout(150);
  check('back on the phone the models go away', !(await page.isVisible('#model-list')));
  await page.click('#menu-close'); await page.waitForTimeout(500);
  // The sheet and the header
  await page.click('#title');
  check('her name leads to the characters', await page.isVisible('#persona-list') && (await page.getAttribute('[data-tab=persona]', 'aria-selected')) === 'true');
  await page.mouse.click(200, 40); await page.waitForTimeout(500);
  await page.waitForTimeout(500); // the sheet takes a moment to leave
  check('a tap beside the sheet closes it', !(await page.isVisible('#menu')));
  await page.click('#menu-button'); await page.waitForTimeout(600);
  const head = await page.locator('#menu .sheet-head h2').boundingBox();
  await page.mouse.move(head.x + 10, head.y + 5); await page.mouse.down(); await page.mouse.move(head.x + 10, head.y + 40, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(500); // the sheet takes a moment to leave
  check('a short pull keeps it open', await page.isVisible('#menu'));
  await page.mouse.move(head.x + 10, head.y + 5); await page.mouse.down(); await page.mouse.move(head.x + 10, head.y + 220, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(500); // the sheet takes a moment to leave
  check('a long pull closes it', !(await page.isVisible('#menu')));
  await page.click('#title');
  await page.click('[data-tab=keys]');
  check('the voice can be changed there', await page.isVisible('#next-voice') && (await page.textContent('#voice-name')) === 'Anna');
  await clear(); await page.click('#next-voice');
  check('and the app is asked to', (await sent('nextVoice')).length === 1, await sent('nextVoice'));
  check('only the chosen service asks for its key', !(await page.isVisible('#key-openrouter')) && !(await page.isVisible('#key-deepseek')) && await page.isVisible('#key-elevenlabs'));
  await page.click('#menu-close'); await page.waitForTimeout(500);
  for (const [w, name] of [[360, 'Gemma 4 · lokal'], [412, 'Gemma 4 · lokal']]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(100);
    check(`status fits at ${w}`, await page.evaluate(() => { const s = document.querySelector('#status'); return s.scrollWidth <= s.clientWidth; }));
  }
  check('the font is loaded', await page.evaluate(async () => (await document.fonts.load('17px Inter')).length === 1 && document.fonts.check('17px Inter')));
  // Speaking instead of typing
  await page.setViewportSize({ width: 390, height: 844 });
  if (await page.isVisible('#menu')) await page.click('#menu-close'); await page.waitForTimeout(500);
  const emit = m => page.evaluate(m => window.__emit(m), m);
  // (Choosing an online service above has already begun a new chat.)
  if (await page.isVisible('#reset')) await page.click('#reset');
  await page.waitForTimeout(400);
  check('microphone instead of the arrow while nothing is typed', await page.isVisible('#mic') && !(await page.isVisible('#send')));
  await page.fill('#input', 'x');
  check('arrow once something is typed', !(await page.isVisible('#mic')) && await page.isVisible('#send'));
  await page.fill('#input', '');
  await clear(); await page.click('#mic'); await page.waitForTimeout(150);
  check('a tap asks the app to listen', (await sent('listen')).length === 1 && (await sent('hush')).length >= 0);
  check('it shows that it listens, and where', (await page.getAttribute('#input', 'placeholder')) === 'Ich höre zu (auf dem Handy) …' && await page.locator('#mic[data-on]').count() === 1);
  await emit({ type: 'mic', state: 'listening', onDevice: true, level: 0.8 });
  await emit({ type: 'heard', text: 'Wie geht', final: false }); await page.waitForTimeout(100);
  check('words appear while speaking, nothing sent yet', (await page.inputValue('#input')) === 'Wie geht' && await page.isVisible('#mic') && (await sent('generate')).length === 0);
  await page.screenshot({ path: `${out}/w-mic.png` });
  await emit({ type: 'heard', text: 'Wie geht es dir?', final: true }); await emit({ type: 'mic', state: 'off', onDevice: true, error: '' });
  await page.waitForTimeout(200); await idle();
  check('the sentence is sent by itself', (await sent('generate'))[0]?.text === 'Wie geht es dir?' && (await page.inputValue('#input')) === '');
  check('the field is as before', (await page.getAttribute('#input', 'placeholder')) === 'Schreib mir etwas …' && await page.locator('#mic[data-on]').count() === 0);
  await page.waitForTimeout(900); await emit({ type: 'spoken' }); await page.waitForTimeout(600);
  check('without hands-free it does not listen again', (await sent('listen')).length === 1);
  // typing and tapping stop it
  await clear(); await page.click('#mic'); await page.waitForTimeout(100); await page.click('#mic'); await page.waitForTimeout(100);
  check('a second tap stops listening', (await sent('unlisten')).length === 1 && await page.locator('#mic[data-on]').count() === 0);
  await clear(); await page.click('#mic'); await page.waitForTimeout(100); await page.type('#input', 'a'); await page.waitForTimeout(100);
  check('typing takes over', (await sent('unlisten')).length === 1 && await page.isVisible('#send'));
  await page.fill('#input', '');
  await clear(); await page.click('#mic'); await page.waitForTimeout(100);
  await emit({ type: 'mic', state: 'off', onDevice: false, error: 'Die Spracherkennung braucht gerade Internet.' }); await page.waitForTimeout(100);
  check('problems are shown', (await page.textContent('#voice-note')).includes('braucht gerade Internet'), await page.textContent('#voice-note'));
  // hands-free
  await page.click('#menu-button'); await page.click('[data-tab=keys]');
  await page.check('#handsfree'); await page.screenshot({ path: `${out}/w-talk.png` }); await page.click('#menu-close'); await page.waitForTimeout(500);
  await clear(); await page.click('#mic'); await page.waitForTimeout(100);
  const say = async text => { await emit({ type: 'heard', text, final: true }); await emit({ type: 'mic', state: 'off', onDevice: true, error: '' }); await page.waitForTimeout(250); await idle(); };
  await say('Erzähl mir was');
  await page.waitForTimeout(1000);
  check('she is heard out before the microphone opens', (await sent('say')).length > 0);
  await page.waitForFunction(() => window.__log.filter(m => m.type === 'listen').length === 2, null, { timeout: 8000 }).catch(() => {});
  check('hands-free: listens again after her answer', (await sent('listen')).length === 2, (await sent('listen')).length);
  await emit({ type: 'mic', state: 'off', onDevice: true, error: '' }); await page.waitForTimeout(700);
  check('silence ends the conversation', (await sent('listen')).length === 2 && await page.locator('#mic[data-on]').count() === 0);
  await page.reload(); await page.waitForTimeout(1500);
  check('hands-free is remembered', await page.evaluate(() => document.querySelector('#handsfree').checked));
  await page.evaluate(() => localStorage.setItem('handsfree', '0'));
  // Alarms and timers
  await page.click('#reset').catch(() => {}); await page.waitForTimeout(400);
  await clear(); await ask('Erinnere mich in 10 Minuten an die Pizza');
  const a = (await sent('alarm'))[0];
  check('a timer is set by the app', a?.kind === 'timer' && a.seconds === 600 && a.label === 'Pizza' && (await sent('generate')).length === 0, a);
  check('she says so', (await lastReply()).includes('Der Timer klingelt in 10 Minuten: Pizza.'), await lastReply());
  await page.screenshot({ path: `${out}/w-timer.png` });
  await clear(); await page.locator('.message.assistant').last().locator('.sources:not(.deeper) button').click();
  check('and shows where it is', (await sent('clock'))[0]?.timers === true, await sent('clock'));
  await clear(); await ask('Weck mich um halb 7');
  check('an alarm for a time of day', (await sent('alarm'))[0]?.kind === 'alarm' && (await sent('alarm'))[0].minute === 30, await sent('alarm'));
  await clear(); await ask('Erinnere mich an die Blumen');
  check('without a time she asks, nothing is set', (await sent('alarm')).length === 0 && (await lastReply()).startsWith('Wann soll ich mich melden?'), await lastReply());
  await clear(); await ask('Erinnere mich in 5 Minuten an Kaputt');
  check('a failure is not hidden', (await page.locator('.message.error').last().innerText()).includes('keine Uhr-App'), await page.locator('.message.error').last().innerText());
  await clear(); await ask('Und sonst so?');
  check('the model is told who sets alarms', (await sent('generate'))[0].system.includes('Behaupte nie, selbst einen gestellt zu haben'));
  // Found by the review
  if (await page.isVisible('#menu')) await page.click('#menu-close'); await page.waitForTimeout(500);
  await page.click('#reset').catch(() => {}); await page.waitForTimeout(400);
  await page.fill('#input', 'Langsam bitte'); await page.click('#send'); await page.waitForTimeout(350);
  await page.click('#send'); await page.waitForTimeout(300);
  const partial = await lastReply();
  check('stop keeps what has arrived', partial.startsWith('Eins zwei') && !partial.includes('Schluss'), partial);
  await clear(); await ask('Weiter');
  check('and it is part of the history', (await sent('generate'))[0].history.at(-1).content.includes('Eins zwei'), (await sent('generate'))[0].history);
  await page.fill('#input', 'Langsam bitte nochmal'); await page.click('#send'); await page.waitForTimeout(250);
  await page.click('#menu-button'); await page.click('[data-tab=chats]'); await clear();
  await page.locator('#chat-list .entry').first().click(); await idle();
  check('tapping the open chat does not stop its reply', (await sent('stop')).length === 0 && (await lastReply()).includes('Schluss'), await lastReply());
  const hide = on => page.evaluate(on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  await clear(); await page.fill('#input', 'Langsam im Hintergrund'); await page.click('#send'); await hide(true); await page.waitForTimeout(200);
  const before = (await sent('say')).length; await idle();
  check('nothing is said from the background', (await sent('say')).length === before, (await sent('say')).length);
  await hide(false);
  // the screen while talking without hands
  await page.click('#menu-button'); await page.click('[data-tab=keys]'); await page.check('#handsfree'); await page.click('#menu-close'); await page.waitForTimeout(500);
  await clear(); await page.click('#mic'); await page.waitForTimeout(100);
  check('the screen stays on while talking', (await sent('awake'))[0]?.on === true, await sent('awake'));
  await emit({ type: 'mic', state: 'off', onDevice: true, error: '' }); await page.waitForTimeout(200);
  check('and may sleep after', (await sent('awake')).at(-1)?.on === false, await sent('awake'));
  await page.evaluate(() => localStorage.setItem('handsfree', '0'));
  await page.click('#menu-button'); await page.click('[data-tab=keys]'); await page.uncheck('#handsfree'); await page.click('#menu-close'); await page.waitForTimeout(500);
  // switching off is left to the clock
  await clear(); await ask('Mach den Wecker um 7 aus');
  check('cancel: nothing is set, the clock is offered', (await sent('alarm')).length === 0 && (await lastReply()).includes('Ausschalten kann ich'), await lastReply());
  // what is known stands next to questions about oneself
  await clear(); await ask('Wie heiße ich?');
  let q = (await sent('generate'))[0].text;
  check('a question about oneself carries the notes', q.startsWith('Wie heiße ich?\n(Du weißt über mich: ') && q.includes('Mag Tee.'), q);
  await clear(); await ask('Ich war heute im Park.');
  check('other sentences do not, nor does the history', (await sent('generate'))[0].text === 'Ich war heute im Park.' && !JSON.stringify((await sent('generate'))[0].history).includes('Du weißt über mich'), await sent('generate'));
  // a phone held sideways
  await page.setViewportSize({ width: 844, height: 390 });
  await page.click('#menu-button'); await page.click('[data-tab=keys]'); await page.waitForTimeout(600);
  await page.locator('#keys-form button[type=submit]').scrollIntoViewIfNeeded();
  const sb = await page.locator('#keys-form button[type=submit]').boundingBox(), sheet = await page.locator('#menu').boundingBox();
  check('save can be reached sideways', sb.y + sb.height <= sheet.y + sheet.height + 1 && sheet.y + sheet.height <= 391, { sb, sheet });
  await page.click('#menu-close'); await page.waitForTimeout(500); await page.setViewportSize({ width: 390, height: 844 });
  // Tapping a message
  if (await page.isVisible('#menu')) await page.click('#menu-close'); await page.waitForTimeout(500);
  await page.click('#reset'); await page.waitForTimeout(400);
  await ask('Erste Frage');
  const last = () => page.locator('.message.assistant').last();
  await last().click(); await page.waitForTimeout(100);
  check('her answer offers its actions', (await page.locator('.msg-actions button').allInnerTexts()).join() === 'Kopieren,Teilen,Vorlesen,Nochmal', await page.locator('.msg-actions button').allInnerTexts());
  await clear(); await page.locator('.msg-actions button', { hasText: 'Kopieren' }).click();
  check('copy sends the text without tags', (await sent('copy'))[0]?.text === await last().innerText(), await sent('copy'));
  await page.locator('.msg-actions button', { hasText: 'Teilen' }).click();
  check('share', (await sent('share'))[0]?.text === await last().innerText() && await page.locator('.msg-actions').count() === 0, await sent('share'));
  await clear(); await last().click(); await page.locator('.msg-actions button', { hasText: 'Vorlesen' }).click(); await page.waitForTimeout(150);
  check('read aloud', (await sent('say')).length >= 1, await sent('say'));
  await page.click('#send').catch(() => {}); await page.waitForTimeout(200);
  await clear(); await last().click(); await page.locator('.msg-actions button', { hasText: 'Nochmal' }).click(); await idle();
  let again = (await sent('generate'))[0];
  check('again: same question, the old answer is not in the history', again.text === 'Erste Frage' && again.history.length === 0, again);
  check('and only one exchange stands', await page.locator('.message.user').count() === 1 && await page.locator('.message.assistant').count() === 1);
  await last().click(); await last().click();
  check('a second tap closes the row', await page.locator('.msg-actions').count() === 0);
  await page.locator('.message.user').last().click();
  check('own messages: copy and share', (await page.locator('.msg-actions button').allInnerTexts()).join() === 'Kopieren,Teilen', await page.locator('.msg-actions button').allInnerTexts());
  await ask('Stell einen Timer auf 5 Minuten');
  await last().click(); await page.waitForTimeout(100);
  check('an alarm is not set a second time', !(await page.locator('.msg-actions button').allInnerTexts()).includes('Nochmal'), await page.locator('.msg-actions button').allInnerTexts());
  // an error
  await clear(); await page.fill('#input', 'Kaputt bitte'); await page.click('#send'); await page.waitForTimeout(700);
  check('after an error: send again', await page.locator('.message.error button').count() === 1, await page.locator('.message').allInnerTexts());
  const users = await page.locator('.message.user').count();
  await page.evaluate(() => { window.__fixed = true; });
  await page.locator('.message.error button').click(); await idle();
  check('it is sent without typing again, once', await page.locator('.message.error').count() === 0 && await page.locator('.message.user').count() === users && (await lastReply()).length > 0, await page.locator('.message').allInnerTexts());
  // from another app
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.fillStyle = 'red'; g.fillRect(0, 0, 40, 40); return c.toDataURL('image/png'); });
  await clear(); await emit({ type: 'shared', text: 'https://example.org/artikel', image: '' });
  check('a shared text waits in the field, unsent', await page.inputValue('#input') === 'https://example.org/artikel' && (await sent('generate')).length === 0, await page.inputValue('#input'));
  await page.fill('#input', ''); await emit({ type: 'shared', text: '', image: png }); await page.waitForTimeout(300);
  check('a shared picture is attached', await page.isVisible('#photo'), await page.locator('.message').allInnerTexts());
  await ask('Was ist das?');
  check('and goes with the question', Boolean((await sent('generate')).at(-1)?.image), Object.keys((await sent('generate')).at(-1) ?? {}));
  await last().click(); await page.waitForTimeout(100);
  check('a photo of this session can be asked about again', (await page.locator('.msg-actions button').allInnerTexts()).includes('Nochmal'));
  await page.screenshot({ path: __dirname + '/../out/w-actions.png' });
  // Second review
  const texts = () => page.locator('.message').allInnerTexts();
  await page.click('#reset'); await page.waitForTimeout(400);
  await ask('Frage eins'); await ask('Frage zwei');
  await last().click(); await page.locator('.msg-actions button', { hasText: 'Nochmal' }).click();
  await page.click('#reset'); await page.waitForTimeout(400);           // a new chat while she answers
  await page.click('#menu-button'); await page.click('[data-tab=chats]');
  await page.locator('#chat-list .entry', { hasText: 'Frage eins' }).first().click(); await page.waitForTimeout(400);
  check('leaving during "Nochmal" keeps the old exchange', (await texts()).join('|') === 'Frage eins|Gern!|Frage zwei|Gern!', await texts());
  await page.evaluate(() => { window.__fixed = false; });
  await page.fill('#input', 'Kaputt jetzt'); await page.click('#send'); await page.waitForTimeout(700);
  await page.locator('.message.assistant').first().click();
  check('no "Nochmal" above a failed message', !(await page.locator('.msg-actions button').allInnerTexts()).includes('Nochmal'), await texts());
  await page.locator('.message.assistant').last().click();
  check('nor on the answer before it', !(await page.locator('.msg-actions button').allInnerTexts()).includes('Nochmal'));
  await page.locator('.message.user').last().click();                      // its row is open now
  await page.evaluate(() => { window.__fixed = true; });
  await page.locator('.message.error button').click(); await idle();
  check('send again with the row open: the question stands once', (await texts()).filter(t => t === 'Kaputt jetzt').length === 1, await texts());
  // A text too long for the model on the phone
  await page.click('#reset'); await page.waitForTimeout(400);
  await clear(); await page.fill('#input', 'x'.repeat(8100)); await page.click('#send'); await page.waitForTimeout(200);
  check('too long: not sent, kept in the field, explained', (await sent('generate')).length === 0 && (await page.inputValue('#input')).length === 8100 && (await page.innerText('.message.error')).includes('zu lang'));
  await page.click('#send'); await page.waitForTimeout(100);
  check('explained once', await page.locator('.message.error').count() === 1);
  await page.fill('#input', ''); await page.click('#reset').catch(() => {}); await page.waitForTimeout(300);
  await ask('y'.repeat(2000)); await clear(); await ask('z'.repeat(5000));
  check('a long question pushes out old history', (await sent('generate'))[0].history.length === 0, (await sent('generate'))[0].history.length);
  // Touching her
  await page.click('#reset').catch(() => {}); await page.waitForTimeout(9000); // let earlier moods and gestures settle
  const box = await page.locator('#avatar').boundingBox();
  const mood = () => page.evaluate(() => document.body.dataset.mood);
  const hx = box.x + box.width / 2, hy = box.y + box.height * 0.3;
  await page.mouse.move(hx, hy); await page.mouse.down();
  for (let n = 0; n < 8; n++) { await page.mouse.move(hx + (n % 2 ? 25 : -25), hy, { steps: 4 }); await page.waitForTimeout(80); }
  await page.waitForTimeout(400);
  check('stroking her head makes her happy', await mood() === 'happy', await mood());
  await page.screenshot({ path: __dirname + '/../out/w-stroke.png', clip: box });
  await page.mouse.up(); await page.waitForTimeout(9000);
  check('the mood passes', await mood() === 'neutral', await mood());
  await page.mouse.click(hx, hy); await page.waitForTimeout(150);
  check('a tap on the head: a smile and a nod', await mood() === 'happy', await mood());
  await page.waitForTimeout(9000);
  await page.mouse.click(hx, box.y + box.height * 0.8); await page.waitForTimeout(600);
  check('a tap lower down only waves', await mood() === 'neutral', await mood());
  await page.screenshot({ path: __dirname + '/../out/w-wave.png', clip: box });
  // Liquid Glass
  await page.click('#reset').catch(() => {}); await page.waitForTimeout(300);
  for (const t of ['Erzähl mir was', 'Langsam bitte', 'Noch etwas']) await ask(t);
  await page.waitForTimeout(600);
  const style = sel => page.$eval(sel, e => e.style.backdropFilter);
  check('field and camera bend what is behind them', (await style('#attach')).includes('url(') && (await style('.field')).includes('url('), [await style('#attach'), await style('.field')]);
  const geo = await page.evaluate(() => { const m = document.querySelector('#messages'), c = document.querySelector('#composer'); const last = [...m.querySelectorAll('.message')].at(-1); return { under: m.getBoundingClientRect().bottom - c.getBoundingClientRect().top, clear: c.getBoundingClientRect().top - last.getBoundingClientRect().bottom }; });
  check('messages run under the bar, the last one stays free of it', geo.under > 40 && geo.clear >= 0, geo);
  await page.screenshot({ path: __dirname + '/../out/g-chat.png' });
  await page.$eval('#messages', m => m.scrollTop -= 70); await page.waitForTimeout(250);
  await page.screenshot({ path: __dirname + '/../out/g-under.png' });
  await page.fill('#input', 'eins\nzwei\ndrei\nvier'); await page.locator('#input').dispatchEvent('input'); await page.waitForTimeout(250);
  check('a growing field keeps its room', await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.chat')).getPropertyValue('--dock')) === document.querySelector('.dock').offsetHeight && document.querySelector('.dock').offsetHeight > 100));
  await page.fill('#input', ''); await page.locator('#input').dispatchEvent('input');
  await page.click('#menu-button'); await page.click('[data-tab=keys]'); await page.waitForTimeout(600);
  await page.screenshot({ path: __dirname + '/../out/g-sheet.png' });
  await page.uncheck('#glass-effect');
  check('switched off: no glass', await style('.field') === '' && await page.evaluate(() => !document.body.classList.contains('glass') && localStorage.getItem('glass') === '0'));
  await page.check('#glass-effect');
  check('and on again', (await style('.field')).includes('url('), await style('.field'));
  await page.click('#menu-close'); await page.waitForTimeout(500); await page.waitForTimeout(500);
  await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(1200);
  await page.screenshot({ path: __dirname + '/../out/g-dark.png' });
  await page.emulateMedia({ colorScheme: 'light' });
  check('no page errors', errors.length === 0, errors);
  console.log(failed ? `${failed} FAILED` : 'all passed');
  await browser.close();
})();
