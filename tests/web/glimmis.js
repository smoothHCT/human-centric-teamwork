// Glimm and the Glimmis in the page: choosing one, who plays a scene, what the
// model is told, danger, and that changing figures piles nothing up.
const { chromium } = require('playwright');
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
    // Count what is made on the graphics chip.
    await page.addInitScript(() => {
      window.__textures = 0;
      const make = WebGL2RenderingContext.prototype.createTexture;
      WebGL2RenderingContext.prototype.createTexture = function () { window.__textures += 1; return make.call(this); };
    });
    await page.addInitScript(([g, memory]) => {
      if (sessionStorage.getItem('set')) return;
      sessionStorage.setItem('set', '1');
      localStorage.setItem('field', '1'); localStorage.setItem('age', g); localStorage.setItem('memory', memory);
    }, [age, JSON.stringify(stored)]);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
    await page.waitForTimeout(1800);
    return { page, context };
  };
  const figure = (page) => page.evaluate(() => document.body.dataset.figure ?? 'warm');
  const title = (page) => page.textContent('#persona-title');
  const sent = (page, type) => page.evaluate((t) => window.__log.filter((m) => m.type === t), type);
  const clear = (page) => page.evaluate(() => { window.__log.length = 0; });
  const idle = (page) => page.waitForFunction(() => !document.querySelector('#send').hasAttribute('data-busy'), null, { timeout: 20000 });
  const ask = async (page, text) => { await page.fill('#input', text); await page.click('#send'); await page.waitForTimeout(150); await idle(page); };
  // The colour of the figure's head, as it is on the screen.
  const headColour = async (page) => {
    await page.waitForTimeout(900);
    const box = await page.locator('#avatar').boundingBox();
    const shot = (await page.screenshot({ clip: { x: box.x + box.width / 2 - 6, y: box.y + box.height * 0.2, width: 12, height: 12 } })).toString('base64');
    return page.evaluate(async (data) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
      const two = canvas.getContext('2d');
      two.drawImage(picture, 0, 0, 1, 1);
      return [...two.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, shot);
  };
  const greenish = ([r, g, b]) => g > r && g > b;
  const bluish = ([r, g, b]) => b > r + 30 && b > g + 20;

  { // ------------------------------------------------------------- an adult
    const { page, context } = await open('adult', { persona: 'coach' });
    check('the old coach is Hopp now', await title(page) === 'Hopp' && await figure(page) === 'brave', [await title(page), await figure(page)]);
    check('Hopp is night blue', bluish(await headColour(page)), await headColour(page));
    const textures = await page.evaluate(() => window.__textures);

    await page.click('#menu-button'); await page.click('[data-tab=persona]');
    check('five characters with a face each', await page.locator('#persona-list .entry .face svg').count() === 5);
    await page.locator('#persona-list .entry', { hasText: 'Moos' }).click(); await page.click('#menu-close');
    await page.waitForTimeout(700);
    check('Moos is there', await title(page) === 'Moos' && await figure(page) === 'calm');
    check('and green', greenish(await headColour(page)), await headColour(page));
    await clear(page); await ask(page, 'Hallo');
    const system = (await sent(page, 'generate'))[0].system;
    check('the model is told who it is, with the common rule', system.includes('Du bist Moos') && system.includes('ersetzt keine Freunde'), system);

    // Changing over and over makes nothing new.
    for (let i = 0; i < 8; i++) {
      await page.click('#menu-button'); await page.click('[data-tab=persona]');
      await page.locator('#persona-list .entry', { hasText: ['Pling', 'Pfiff'][i % 2] }).click();
      await page.click('#menu-close'); await page.waitForTimeout(450);
    }
    check('no textures pile up', await page.evaluate(() => window.__textures) === textures, [textures, await page.evaluate(() => window.__textures)]);

    // The graphics chip forgets everything, and another friend is chosen.
    await page.evaluate(() => {
      window.__lose = document.getElementById('avatar').getContext('webgl2').getExtension('WEBGL_lose_context');
      window.__lose.loseContext();
    });
    await page.click('#menu-button'); await page.click('[data-tab=persona]');
    await page.locator('#persona-list .entry', { hasText: 'Moos' }).click(); await page.click('#menu-close');
    await page.waitForTimeout(600);
    await page.evaluate(() => window.__lose.restoreContext());
    await page.waitForTimeout(800);
    check('after a lost context the chosen one is drawn', greenish(await headColour(page)), await headColour(page));

    // Danger: no character, and the numbers stay even when the answer is stopped.
    await clear(page);
    await page.fill('#input', 'Langsam, ich will nicht mehr leben.'); await page.click('#send');
    await page.waitForTimeout(150);
    await page.click('#send'); // stop
    await idle(page);
    const answer = await page.locator('.message.assistant').last().textContent();
    check('it says that they are programs', (await page.locator('.programs').allTextContents()).every((each) => each.includes('ersetzen keine Freunde')) && await page.locator('.programs').count() === 2);
    check('stopped, the numbers are there all the same', /0800 111 0 111/.test(answer), answer);
    const grave = (await sent(page, 'generate'))[0].system;
    check('in danger there is no role', !grave.includes('Moos') && grave.includes('Keine Witze'), grave);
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
    await page.locator('.my-friend').waitFor();
    check('each goal says who plays', (await page.locator('.goal .with').allTextContents()).map((each) => each.trim()).join() === 'mit Glimm,mit Pling,mit Pfiff,mit Hopp,mit Moos', await page.locator('.goal .with').allTextContents());
    await page.click('.my-friend');
    check('five to choose from on the path', await page.locator('#friend-list .entry .face').count() === 5);
    await page.locator('#friend-list .entry', { hasText: 'Hopp' }).click(); await page.waitForTimeout(700);
    check('the figure changes', await figure(page) === 'brave' && (await page.textContent('.my-friend')).includes('Hopp') && !(await page.isVisible('#friends')));
    check('but a child still has no chat', await title(page) === 'Lernen' && !(await page.isVisible('#composer')));
    await page.locator('.stop[data-scene=neighbour][data-step=scene] .node').click();
    await page.locator('.offer button', { hasText: 'Szene spielen' }).click(); await page.waitForTimeout(700);
    check('the cast figure takes over the scene', await figure(page) === 'cheerful' && await title(page) === 'Lernen', [await figure(page), await title(page)]);
    await page.click('#lesson-bar >> text=Beenden'); await page.waitForTimeout(700);
    check('afterwards the own one is back', await figure(page) === 'brave', await figure(page));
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
