// Learning in the warm light: the words one said fill up, a sentence becomes a
// card for the pocket, „Lernen“ in „Was jetzt?“ leads back and ending has its
// own control; a child keeps no cards, and with less motion nothing moves.
const { chromium } = require('playwright');
const { sheet } = require('../nav');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');
const CARDS = [['Kann ich bitte einen Kaffee haben?', 'Can I have a coffee, please?'], ['Wie viel kostet das?', 'How much is it?']]
  .map(([de, en]) => ({ de, en, box: 0, due: '2000-01-01' }));

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };
  const open = async (age, options = {}) => {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, ...options });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(init);
    await page.addInitScript(([group, cards]) => {
      if (localStorage.getItem('age')) return;
      localStorage.setItem('field', '1');
      localStorage.setItem('age', group);
      localStorage.setItem('memory', JSON.stringify({ lessons: { cards } }));
    }, [age, CARDS]);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await page.waitForTimeout(2500);
    return { context, page };
  };
  const review = async (page) => {
    await page.click('.stop[data-step=review] .node'); await page.waitForTimeout(600);
    await page.click('.offer button >> text=Wiederholen'); await page.waitForTimeout(500);
  };
  const say = async (page, text) => { await page.fill('#input', text); await page.click('#send'); await page.waitForTimeout(1200); };
  // Buttons of the lesson that are too small for a finger.
  const small = (page) => page.$$eval('#messages button, #lesson-bar button, .way-head button', (all) => all
    .filter((b) => !b.disabled && b.getClientRects().length && (b.offsetWidth < 44 || b.offsetHeight < 44)).map((b) => b.textContent));
  const wide = (page) => page.evaluate(() => [...document.querySelectorAll('#messages *')]
    .filter((each) => !each.closest('.years, .subjects, .goal') && each.getBoundingClientRect().right > innerWidth + 1).map((each) => each.className));

  { // ------------------------------------------------------------ grown-up
    const { context, page } = await open('adult');
    await sheet(page, 'learn'); await page.waitForTimeout(1200);
    check('on the path all targets are large enough at 360 px', !(await small(page)).length, await small(page));
    await review(page);
    check('before the answer no word is shown', !(await page.locator('.bubble').count()));
    await say(page, 'Can I have a coffee please');
    check('every word said fills up', await page.locator('.bubble.full').count() === 6 && await page.locator('.bubble').count() === 6);
    check('and it says so', (await page.textContent('.heard-all')) === 'Alle Wörter verstanden.');
    check('the sentence stands there as it is written', (await page.textContent('.answered .bubbles')) === 'Can I have a coffee, please?');
    check('it is a card', (await page.textContent('.word-card b')) === 'Can I have a coffee, please?' && await page.isVisible('.keep-card'));
    check('nothing sticks out, all large enough', !(await wide(page)).length && !(await small(page)).length, [await wide(page), await small(page)]);
    await page.click('.keep-card'); await page.waitForTimeout(900);
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket') || '[]'));
    check('„Behalten“ puts it into the pocket', kept.length === 1 && kept[0].from === 'learn' && kept[0].text === 'Can I have a coffee, please?\nKann ich bitte einen Kaffee haben?', kept);
    check('and then says that it is in', (await page.textContent('.keep-card')) === 'In der Tasche' && await page.isDisabled('.keep-card') && !(await page.locator('.flying').count()));

    await page.click('#lesson-bar >> text=Wusste ich'); await page.waitForTimeout(600);
    await say(page, 'How is it');
    check('a missing word stays empty and is named', await page.locator('.bubble.full').count() === 3
      && (await page.textContent('.bubble:not(.full)')) === 'much' && (await page.textContent('.lesson-card')).includes('Noch nicht dabei: much'));
    check('and there is no „all understood“', !(await page.locator('.heard-all, .word-card').count()));

    // „Lernen“ leads back to what runs; ending is a control of its own.
    await page.click('#title'); await page.waitForTimeout(700);
    check('the sheet says that learning runs', (await page.textContent('.now-root [data-id=learn]')).includes('zurück'));
    await page.click('.now-root [data-id=learn]'); await page.waitForTimeout(900);
    check('the field leads back into the lesson', await page.locator('.bubble').count() === 4 && await page.isVisible('#lesson-bar'));
    await sheet(page, 'quit'); await page.waitForTimeout(700);
    check('„Lernen beenden“ ends it', !(await page.isVisible('#lesson-bar')) && !(await page.locator('.lesson-card').count()));
    await page.click('#title'); await page.waitForTimeout(700);
    check('and is offered only while learning', !(await page.locator('.now-root [data-id=quit]').count()));
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);

    // In a scene the words of its sentences fill up under what was said.
    await sheet(page, 'learn'); await page.waitForTimeout(1200);
    await page.click('.stop[data-scene=cafe][data-step=scene] .node'); await page.waitForTimeout(700);
    await page.click('.offer button >> text=Szene spielen'); await page.waitForTimeout(800);
    await say(page, 'Hello, do you have cake?'); await page.waitForTimeout(1500);
    check('a sentence of the scene fills up', (await page.textContent('.said')) === 'Do you have cake?' && await page.locator('.said .bubble.full').count() === 4);
    await context.close();
  }

  { // --------------------------------------------------------------- child
    const { context, page } = await open('kid', { reducedMotion: 'reduce' });
    await page.waitForTimeout(800);
    if (!(await page.locator('.way-head').count())) { await page.click('#to-learn'); await page.waitForTimeout(1200); }
    await review(page);
    await say(page, 'Can I have a coffee please');
    check('for a child the words fill up too', await page.locator('.bubble.full').count() === 6);
    check('but there is no pocket to keep them in', await page.locator('.word-card').count() === 1 && !(await page.locator('.keep-card').count()));
    check('with less motion nothing moves', await page.evaluate(() => [...document.querySelectorAll('.bubble, .word-card')]
      .every((each) => getComputedStyle(each).animationName === 'none')));
    await context.close();
  }

  await browser.close();
  console.log(`errors: ${JSON.stringify(errors)}`);
  console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
  process.exit(failed || errors.length ? 1 : 0);
})();
