// The characters (tones of voice) in the page: choosing one, what the model is
// told, what happens in danger, a child's learning path and the word before
// speech is first used.
const { chromium } = require('playwright');
const { sheet, menu } = require('../nav');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };
  const open = async (age, stored = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(init);
    await page.addInitScript(([g, memory]) => {
      if (sessionStorage.getItem('set')) return;
      sessionStorage.setItem('set', '1');
      localStorage.setItem('age', g); localStorage.setItem('memory', memory);
    }, [age, JSON.stringify(stored)]);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
    await page.waitForTimeout(1800);
    return { page, context };
  };
  const title = (page) => page.textContent('#persona-title');
  const sent = (page, type) => page.evaluate((t) => window.__log.filter((m) => m.type === t), type);
  const clear = (page) => page.evaluate(() => { window.__log.length = 0; });
  const idle = (page) => page.waitForFunction(() => !document.querySelector('#send').hasAttribute('data-busy'), null, { timeout: 20000 });
  const ask = async (page, text) => { await page.fill('#input', text); await page.click('#send'); await page.waitForTimeout(150); await idle(page); };
  { // ------------------------------------------------------------- an adult
    const { page, context } = await open('adult', { persona: 'coach', facts: ['Mag Tee'] });
    check('the old coach is „Macht Mut“ now', await title(page) === 'Macht Mut', await title(page));
    await menu(page, 'persona');
    check('five characters, none with a face', await page.locator('#persona-list .entry strong').allInnerTexts().then((all) => all.join() === 'Warmherzig,Fröhlich,Hört zu,Frech,Macht Mut') && await page.locator('#persona-list svg, #persona-list img').count() === 0);
    check('it says that it is a program', /Computerprogramm und ersetze keine Freunde/.test(await page.textContent('.programs')) && await page.isVisible('.programs'));
    await page.locator('#persona-list .entry', { hasText: 'Hört zu' }).click(); await page.click('#menu-close');
    await page.waitForTimeout(700);
    check('the chosen one is named at the top', await title(page) === 'Hört zu');
    await clear(page); await ask(page, 'Hallo');
    const system = (await sent(page, 'generate'))[0].system;
    check('the model is told how to talk, with the common rule', system.includes('Du bist ruhig und hörst gut zu') && system.includes('ersetzt keine Freunde'), system);
    check('and nothing about movements', !/Geste|winken|Figur/.test(system), system);
    check('what was known before is still known', system.includes('Mag Tee'), system);

    // Danger: no character, and the numbers stay even when the answer is stopped.
    await clear(page);
    await page.fill('#input', 'Langsam, ich will nicht mehr leben.'); await page.click('#send');
    await page.waitForTimeout(150);
    await page.click('#send'); // stop
    await idle(page);
    const answer = await page.locator('.message.assistant').last().textContent();
    check('stopped, the numbers are there all the same', /0800 111 0 111/.test(answer), answer);
    const grave = (await sent(page, 'generate'))[0].system;
    check('in danger there is no role', !grave.includes('Du bist ruhig und hörst gut zu') && grave.includes('Keine Witze'), grave);
    // The app goes to the background in the middle of such an answer.
    await page.fill('#input', 'Langsam, ich will sterben.'); await page.click('#send');
    await page.waitForTimeout(150);
    const half = await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      return JSON.parse(localStorage.getItem('memory')).chats.flatMap((chat) => chat.messages).at(-1);
    });
    check('half an answer is stored with the numbers', half.role === 'assistant' && /0800 111 0 111/.test(half.content), half);
    await idle(page);
    await clear(page); await ask(page, 'Kaputt, ich will sterben.');
    const broken = await page.locator('.message.assistant').last().textContent();
    check('also when the model fails', /0800 111 0 111/.test(broken), broken);
    await context.close();
  }

  { // ------------------------------------------------------- the path, a child
    const { page, context } = await open('kid');
    await page.locator('.leg .goal').first().waitFor();
    check('the path: no cast beside the goals', await page.locator('.goal .with, .my-friend').count() === 0);
    check('and a child has no chat', await title(page) === 'Lernen' && !(await page.isVisible('#composer')));
    await page.locator('.stop[data-scene=neighbour][data-step=scene] .node').click();
    await page.locator('.offer button', { hasText: 'Szene spielen' }).click(); await page.waitForTimeout(700);
    check('a scene starts, with a field', await title(page) === 'Lernen' && await page.isVisible('#lesson-bar') && await page.isVisible('#composer'));
    await page.click('#lesson-bar >> text=Beenden'); await page.waitForTimeout(700);
    check('and ends', !(await page.isVisible('#composer')));
    await context.close();
  }

  { // ------------------------------------------------- 13 to 17 and speaking
    const { page, context } = await open('teen');
    await clear(page);
    await page.click('#mic'); await page.waitForTimeout(400);
    check('it is said where speech may go, before listening', await page.locator('.speech-note').count() === 1 && !(await sent(page, 'listen')).length);
    await page.click('.speech-note button'); await page.waitForTimeout(400);
    check('then it listens', (await sent(page, 'listen')).length === 1 && !(await page.locator('.speech-note').count()));
    await page.reload(); await page.waitForTimeout(1800);
    await clear(page);
    await page.click('#mic'); await page.waitForTimeout(400);
    check('said only once', !(await page.locator('.speech-note').count()) && (await sent(page, 'listen')).length === 1);
    await context.close();
  }

  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
})();
