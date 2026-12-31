// The pocket in the page (chatbot/pocket.js): „Behalten“, the card that stays,
// reading and deleting it, what a child gets, and the taps one can feel.
const { chromium } = require('playwright');
const { sheet } = require('../nav');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');
const out = __dirname + '/../out';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };
  const open = async (age, { viewport = { width: 390, height: 844 }, stored = {}, motion = 'no-preference' } = {}) => {
    const context = await browser.newContext({ viewport, reducedMotion: motion });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(init);
    await page.addInitScript(([g, extra]) => {
      if (sessionStorage.getItem('set')) return;
      sessionStorage.setItem('set', '1');
      localStorage.setItem('age', g);
      for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value);
    }, [age, stored]);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
    await page.waitForTimeout(1500);
    return { page, context };
  };
  const sent = (page, type) => page.evaluate((t) => window.__log.filter((m) => m.type === t), type);
  const felt = async (page) => (await sent(page, 'haptic')).map((m) => m.kind).join();
  const clear = (page) => page.evaluate(() => { window.__log.length = 0; });
  const idle = (page) => page.waitForFunction(() => !document.querySelector('#send').hasAttribute('data-busy'), null, { timeout: 20000 });
  const ask = async (page, text) => { await page.fill('#input', text); await page.click('#send'); await page.waitForTimeout(150); await idle(page); };
  const cards = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('pocket') || '[]'));
  // Whole on the screen, and nothing of its words cut away.
  const readable = (page) => page.evaluate(() => {
    const tray = document.querySelector('#pocket').getBoundingClientRect();
    const front = document.querySelector('.pocket-front');
    return { high: tray.height, inside: tray.left >= 0 && tray.right <= innerWidth && tray.bottom <= innerHeight + 0.5,
      cut: front.scrollHeight > front.clientHeight + 1 || front.scrollWidth > front.clientWidth + 1,
      size: parseFloat(getComputedStyle(front).fontSize) };
  });

  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
    const where = `${viewport.width}×${viewport.height}`;
    const { page, context } = await open('adult', { viewport });
    let tray = await readable(page);
    check(`${where}: the pocket is there, empty and says what it is for`, await page.isVisible('#pocket') && /Noch leer/.test(await page.textContent('.pocket-front')) && tray.inside && tray.high >= 48 && !tray.cut, tray);
    await clear(page); await ask(page, 'Hallo');
    check(`${where}: felt as the answer begins`, await felt(page) === 'answer', await felt(page));
    const answer = await page.locator('.message.assistant').last().textContent();
    check(`${where}: „Behalten“ stands under the answer`, await page.isVisible('.keep') && await page.textContent('.keep') === 'Behalten' && (await page.locator('.keep').boundingBox()).height >= 48);
    // A tap on the answer must not offer keeping it a second time.
    await page.locator('.message.assistant').last().click();
    await page.waitForTimeout(150);
    check(`${where}: a tap on the answer offers „Behalten“ only once`, await page.locator('.msg-actions').count() === 1 && await page.getByRole('button', { name: 'Behalten', exact: true }).count() === 1);
    await page.locator('.message.assistant').last().click();
    await clear(page);
    await page.click('.keep');
    await page.waitForTimeout(150);
    check(`${where}: the card is on its way`, await page.locator('.pocket-flyer').count() === 1);
    await page.waitForTimeout(900);
    check(`${where}: it has landed, felt once`, await page.locator('.pocket-flyer').count() === 0 && await felt(page) === 'card', await felt(page));
    tray = await readable(page);
    check(`${where}: its words can be read in the pocket`, (await page.textContent('.pocket-front')) === answer && (await page.textContent('.pocket-count')) === '1' && !tray.cut && tray.inside && tray.size >= 13, tray);
    check(`${where}: and it says so`, await page.textContent('.keep') === 'In der Tasche' && await page.isDisabled('.keep'));
    check(`${where}: stored on the device`, (await cards(page)).map((c) => `${c.text}|${c.from}`).join() === `${answer}|talk`, await cards(page));
    await page.screenshot({ path: `${out}/pocket-${viewport.width}.png` });

    await page.reload(); await page.waitForTimeout(1500);
    check(`${where}: still there after a restart`, (await page.textContent('.pocket-count')) === '1' && (await page.textContent('.pocket-front')) === answer);
    await page.click('#pocket'); await page.waitForTimeout(600);
    check(`${where}: a tap opens it, the card whole`, await page.isVisible('#pocket-sheet') && (await page.textContent('.pocket-item p')) === answer);
    const low = await page.locator('#pocket-sheet button').evaluateAll((all) => all.map((b) => [b.textContent, b.offsetHeight]).filter((b) => b[1] < 48));
    check(`${where}: everything there can be hit`, !low.length, low);
    await page.screenshot({ path: `${out}/pocket-offen-${viewport.width}.png` });
    await page.locator('.pocket-actions button', { hasText: 'Kopieren' }).click();
    check(`${where}: a card can be copied`, (await sent(page, 'copy')).at(-1)?.text === answer);
    await page.locator('.pocket-remove').dblclick();
    check(`${where}: a double tap does not delete`, (await cards(page)).length === 1 && await page.textContent('.pocket-remove') === 'Wirklich löschen?', await cards(page));
    await page.locator('.pocket-remove').click(); await page.waitForTimeout(100);
    check(`${where}: a second tap does`, (await cards(page)).length === 0 && await page.isVisible('.pocket-empty'));
    await page.click('#pocket-sheet .pocket-close'); await page.waitForTimeout(600);
    check(`${where}: and the pocket is empty again`, !(await page.isVisible('#pocket-sheet')) && /Noch leer/.test(await page.textContent('.pocket-front')) && !(await page.isVisible('.pocket-count')));
    await context.close();
  }

  { // Other screens keep through an event; the same words are kept once.
    const { page, context } = await open('teen', { motion: 'reduce' });
    const keep = (text, from) => page.evaluate(([t, f]) => document.dispatchEvent(new CustomEvent('pocket:keep', { detail: { text: t, from: f } })), [text, from]);
    await keep('Wo muss ich unterschreiben?', 'translate');
    check('reduced motion: in at once, nothing flies', await page.locator('.pocket-flyer').count() === 0 && (await page.textContent('.pocket-count')) === '1');
    await keep('Wo muss ich unterschreiben?', 'translate');
    check('the same words are kept once', (await cards(page)).length === 1);
    await keep('Zweite Karte.', 'learn');
    check('the newest lies in front', (await page.textContent('.pocket-front')) === 'Zweite Karte.');
    await sheet(page, 'pocket'); await page.waitForTimeout(600);
    check('„Was jetzt?“ opens it too, newest first', (await page.locator('.pocket-item small').allTextContents()).map((t) => t.split(' · ')[0]).join() === 'Lernen,Übersetzung');
    // (What the back key does in the app, see MainActivity.CLOSE_SHEET.)
    check('the back key closes it', await page.evaluate(() => { if (window.appBack?.()) return true; const top = [...document.querySelectorAll('dialog[open]:not([data-required])')].pop(); top?.close(); return !!top; }) === true);
    await page.waitForTimeout(500);
    check('closed', !(await page.isVisible('#pocket-sheet')));
    // No room on the device: said, and nothing pretended.
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
    await keep('Passt nicht mehr.', 'talk');
    check('a full storage is said, and no card pretends', (await page.textContent('.pocket-count')) === '2' && /Speicher ist voll/.test(await page.textContent('body')), await page.textContent('.pocket-count'));
    await context.close();
  }

  { // Broken content in the storage does no harm.
    const { page, context } = await open('adult', { stored: { pocket: '{kaputt' } });
    check('broken storage: the app starts, the pocket is empty', await page.isVisible('#pocket') && /Noch leer/.test(await page.textContent('.pocket-front')));
    await context.close();
  }

  for (const [what, stored] of [['a full', { pocket: JSON.stringify([{ id: 'x', at: 1, from: 'talk', text: 'Von vorher.' }]) }], ['an empty', {}]]) {
    const { page, context } = await open('adult', { stored, viewport: { width: 360, height: 640 } });
    await sheet(page, 'learn'); await page.waitForTimeout(1200);
    const seen = await page.isVisible('#pocket');
    if (what === 'an empty') check('in a lesson: an empty pocket stays away', !seen);
    else {
      const tray = await page.locator('#pocket').boundingBox(), last = await page.locator('#lesson-bar button').last().boundingBox();
      check('in a lesson: a full pocket stays in sight, slim and below the buttons', seen && tray.height <= 48 && tray.y >= last.y + last.height && tray.y + tray.height <= 640.5, [tray, last]);
      await page.screenshot({ path: `${out}/pocket-lernen.png` });
      const box = await page.locator('#pocket').boundingBox();
      await page.mouse.move(box.x + 100, box.y + 20); await page.mouse.down();
      await page.mouse.move(box.x + 100, box.y - 40, { steps: 5 }); await page.mouse.up();
      await page.waitForTimeout(500);
      check('and can be pulled up', await page.isVisible('#pocket-sheet'));
    }
    await context.close();
  }

  for (const [what, stored] of [['a full', { pocket: JSON.stringify([{ id: 'x', at: 1, from: 'talk', text: 'Von vorher.' }]) }], ['an empty', {}]]) {
    const { page, context } = await open('adult', { stored, viewport: { width: 360, height: 640 } });
    await page.setViewportSize({ width: 360, height: 340 }); await page.waitForTimeout(300); // the keyboard opens
    check(`with the keyboard open ${what} pocket makes room`, !(await page.isVisible('#pocket')));
    await page.setViewportSize({ width: 360, height: 640 }); await page.waitForTimeout(300);
    check(`and ${what} pocket is back afterwards`, await page.isVisible('#pocket'));
    await context.close();
  }

  { // Up to 12 there is no free chat, so nothing to keep.
    const { page, context } = await open('kid', { stored: { pocket: JSON.stringify([{ id: 'x', at: 1, from: 'talk', text: 'Von vorher.' }]) } });
    check('a child: no pocket', !(await page.isVisible('#pocket')) && !(await page.isVisible('.keep')));
    await page.click('#title'); await page.waitForTimeout(600);
    check('nor a way to it', !(await page.isVisible('.now-root [data-id=pocket]')));
    check('the card is hidden, not deleted', (await cards(page)).length === 1);
    await context.close();
  }

  { // The microphone is felt as it opens.
    const { page, context } = await open('adult');
    await clear(page);
    await page.click('#mic'); await page.waitForTimeout(300);
    check('felt as the microphone opens', await felt(page) === 'mic', await felt(page));
    check('the pocket makes room while listening', !(await page.isVisible('#pocket')));
    await context.close();
  }

  check('no errors on the page', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
