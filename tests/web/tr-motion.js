// /Übersetzen moves softly: halfway through every change something is on its
// way. Serve chatbot/ first (as for tr-sprechen.js):
//   NODE_PATH=$(npm root -g) node tests/web/tr-motion.js
// OUT=dir records the walk through as a video.
const { chromium } = require('playwright');

const PORT = process.env.PORT || 8765;
const OUT = process.env.OUT;

// The phone: translates everything, reads aloud at once.
function phone() {
  const emit = (m) => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
  window.__emit = emit;
  window.GemmaNative = {
    postMessage(raw) {
      const m = JSON.parse(raw);
      if (m.type === 'status') setTimeout(() => emit({ type: 'status', state: 'ready' }), 20);
      if (m.type === 'tr.translate') setTimeout(() => emit({ type: 'tr.translated', id: m.id, from: m.from, texts: m.texts.map((t) => (t === 'Wo ist der Bahnhof?' ? '¿Dónde está la estación?' : t)) }), 60);
      if (m.type === 'tr.say') setTimeout(() => emit({ type: 'tr.said', id: m.id }), 100);
      if (m.type === 'tr.packs') setTimeout(() => emit({ type: 'tr.packs', id: m.id, downloaded: ['de', 'es'] }), 30);
    },
  };
}

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  let passed = 0;
  const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };

  async function open(options = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(phone);
    await page.addInitScript(() => { localStorage.setItem('age', 'adult'); localStorage.setItem('field', '1'); });
    await page.goto(`http://localhost:${PORT}/`);
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.documentElement.style.setProperty('--top', '34px'));
    await page.fill('#input', '/übersetzen');
    await page.press('#input', 'Enter');
    return { page, context };
  }

  // What `selector` looks like `ms` after `act`, and once it is over.
  async function halfway(page, selector, act, ms = 110) {
    const seen = await page.evaluate(async ([sel, action, wait]) => {
      const sample = () => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        return { opacity: Number(style.opacity), x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), shown: style.display !== 'none' && box.width > 0 };
      };
      new Function(action)();
      await new Promise((done) => setTimeout(done, wait));
      const middle = sample();
      await new Promise((done) => setTimeout(done, 700));
      return { middle, end: sample() };
    }, [selector, act, ms]);
    return seen;
  }
  const moving = ({ middle, end }) => Boolean(middle && end && middle.shown
    && (Math.abs(middle.opacity - end.opacity) > 0.02 || Math.abs(middle.x - end.x) > 1 || Math.abs(middle.y - end.y) > 1 || Math.abs(middle.w - end.w) > 1));
  const leaving = ({ middle, end }) => Boolean(middle?.shown && middle.opacity < 0.99 && (!end || !end.shown));
  const click = (selector) => `document.querySelector('${selector}').click()`;

  const { page, context } = await open(OUT ? { recordVideo: { dir: OUT, size: { width: 390, height: 844 } } } : {});
  let seen;
  seen = await halfway(page, '.tr', '', 90);
  check('the translator rises over the chat', moving(seen), seen);
  await page.click('.tr-note-first button');
  await page.waitForTimeout(400);
  check('the first note is gone', await page.locator('.tr-note-first').count() === 0);

  // the pill travels and stretches on its way
  const pill = () => page.evaluate(() => { const box = document.querySelector('.tr-tabs > i').getBoundingClientRect(); return { left: box.x, width: box.width }; });
  const before = await pill();
  await page.evaluate(() => document.querySelector('.tr-tabs [data-tab="read"]').click());
  await page.waitForTimeout(170); // it is longest a little before halfway
  const mid = await pill();
  await page.waitForTimeout(700);
  const after = await pill();
  check('the pill slides to the other tab', after.left > before.left + 20 && mid.left > before.left && mid.left < after.left, { before, mid, after });
  check('and stretches on the way', mid.width > before.width + 4, { before, mid });
  seen = await halfway(page, '.tr-reading .tr-scroll', `document.querySelector('.tr-tabs [data-tab="speak"]').click(); document.querySelector('.tr-tabs [data-tab="read"]').click()`);
  check('the other tab comes in from its side', moving(seen), seen);
  await page.click('.tr-tabs [data-tab="read"]');
  await page.waitForTimeout(600);
  seen = await halfway(page, '.tr-cam', `[...document.querySelectorAll('.tr-reading button')].find((b) => /Foto/.test(b.textContent)).click()`);
  check('the camera rises', moving(seen) && seen.middle.y > seen.end.y, seen);
  await page.waitForTimeout(600);
  await page.evaluate(() => window.appBack());
  await page.waitForTimeout(600);
  seen = await halfway(page, '.tr-speak .tr-langs', click('.tr-tabs [data-tab="speak"]'));
  check('and back again', moving(seen), seen);

  // "Fragen": the chat with her shows through, and back
  await page.click('.tr-tabs [data-tab="ask"]');
  await page.waitForTimeout(700);
  check('asking: she shows through, the tabs stay', await page.evaluate(() => document.querySelector('.tr').classList.contains('asking')) && await page.isVisible('.tr-tabs'));
  await page.click('.tr-tabs [data-tab="speak"]');
  await page.waitForTimeout(700);
  check('and the translator is whole again', await page.evaluate(() => !document.querySelector('.tr').classList.contains('asking')) && await page.isVisible('.tr-langs'));

  // panels
  const closePanels = async () => {
    while (await page.locator('.tr-panels:not([hidden]) > *').count()) {
      await page.evaluate(() => window.appBack());
      await page.waitForTimeout(500);
    }
  };
  seen = await halfway(page, '.tr-panels > .tr-p-sheet', click('.tr-speak [aria-label="Verlauf"]'));
  check('the history rises', moving(seen) && seen.middle.y > seen.end.y, seen);
  seen = await halfway(page, '.tr-panels', 'window.appBack()');
  check('and sinks away again', leaving(seen), seen);
  seen = await halfway(page, '.tr-panels > .tr-p-drawer', click('.tr-speak [aria-label="Menü"]'));
  check('the menu slides in from the left', moving(seen) && seen.middle.x < seen.end.x, seen);
  seen = await halfway(page, '.tr-panels > .tr-p-sheet', `[...document.querySelectorAll('.tr-p-drawer button')].find((b) => b.textContent.trim() === 'Einstellungen').click()`);
  check('the settings rise', moving(seen), seen);
  await closePanels();
  check('closed again, nothing left behind', await page.locator('.tr-panels > *').count() === 0);

  // the language sheet
  seen = await halfway(page, 'dialog.tr-sheet', click('.tr-langs .tr-lang[data-who="other"]'));
  check('the language sheet comes from below', moving(seen) && seen.middle.y > seen.end.y, seen);
  seen = await halfway(page, 'dialog.tr-sheet', click('dialog.tr-sheet .tr-row'), 100);
  check('and goes back there', Boolean(seen.middle?.shown) && !seen.end, seen);
  await page.waitForTimeout(300);

  // the two languages change places
  seen = await halfway(page, '.tr-lang[data-who="me"] span', click('.tr-langs [aria-label="Sprachen tauschen"]'));
  check('swapped names glide', moving(seen), seen);
  await page.click('.tr-langs [aria-label="Sprachen tauschen"]');
  await page.waitForTimeout(500);

  // a conversation
  seen = await halfway(page, '.tr-turn.tr-live', `${click('.tr-speak .tr-mic[data-who="me"]')}; window.__emit({ type: 'mic', state: 'listening', level: 0.5 })`);
  check('the conversation comes in softly', moving(seen), seen);
  seen = await halfway(page, '.tr-turn:not(.tr-live)', `window.__emit({ type: 'heard', text: 'Wo ist der Bahnhof?', final: true }); window.__emit({ type: 'mic', state: 'off' })`, 30);
  check('a new sentence comes up from below', moving(seen), seen);
  seen = await halfway(page, '.tr-facing', click('.tr-dock [aria-label="Gegenüber-Ansicht"]'));
  check('face to face opens softly', moving(seen), seen);
  await page.evaluate(() => window.appBack());
  await page.waitForTimeout(600);
  seen = await halfway(page, 'dialog.tr-sign', click('.tr-turn .tr-out'));
  check('the large sign grows', moving(seen), seen);
  await page.keyboard.press('Escape'); // a dialog is the phone's to close
  await page.waitForTimeout(500);
  seen = await halfway(page, '.tr', 'window.appBack(); window.appBack()');
  check('the translator sinks away', leaving(seen), seen);
  await context.close();

  // "Bewegung reduzieren": everything is simply there
  const quiet = await open({ reducedMotion: 'reduce' });
  seen = await halfway(quiet.page, '.tr', '', 40);
  check('reduced motion: nothing glides', !moving(seen), seen);
  await quiet.context.close();

  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
