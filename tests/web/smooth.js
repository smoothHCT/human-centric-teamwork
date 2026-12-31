const { chromium } = require('playwright');
const { sheet, menu } = require('../nav');
const fs = require('fs');
const S = __dirname;
const src = fs.readFileSync(S + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };
  const page = await browser.newPage({ viewport: { width: 412, height: 865 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(init);
  await page.addInitScript(() => localStorage.setItem('age', 'adult')); // the age question is answered
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await page.waitForTimeout(2000);
  // The answer arrives in two big lumps, as from a slow model.
  const lump = 'Das ist ein langer Satz, der in einem Stück ankommt. '.repeat(30) + 'Ende 😀';
  await page.evaluate(() => { window.__keep = window.GemmaNative.postMessage; window.GemmaNative.postMessage = (raw) => { const m = JSON.parse(raw); if (m.type === 'generate') window.__id = m.id; else window.__keep(raw); }; });
  await page.click('#input'); await page.fill('#input', 'Erzähl'); await page.click('#send'); await page.waitForTimeout(100);
  await page.evaluate(() => {
    window.__seen = []; window.__tops = [];
    const watch = () => { const b = document.querySelector('.message.assistant'); const m = document.querySelector('#messages'); window.__seen.push(b.textContent.length); window.__tops.push(m.scrollTop); if (window.__seen.length < 400) requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
  });
  await page.evaluate((t) => window.__emit({ type: 'token', id: window.__id, text: t }), lump);
  await page.waitForTimeout(2500);
  const seen = await page.evaluate(() => window.__seen);
  const steps = seen.slice(1).map((v, i) => v - seen[i]).filter((d) => d > 0);
  check('a lump of text flows in over many pictures', steps.length > 15 && Math.max(...steps) < lump.length / 5, { steps: steps.length, max: Math.max(...steps) });
  check('and arrives whole', await page.textContent('.message.assistant') === lump);
  const tops = await page.evaluate(() => window.__tops);
  const moves = tops.slice(1).map((v, i) => v - tops[i]).filter((d) => d > 0);
  const end = () => page.$eval('#messages', (m) => m.scrollHeight - m.clientHeight - m.scrollTop);
  check('the list glides after it', moves.length > 10 && await end() < 2, { moves: moves.length, max: Math.max(...moves), end: await end() });
  // Reading further up is not disturbed.
  await page.dispatchEvent('#messages', 'pointerdown');
  await page.$eval('#messages', (m) => { m.scrollTop = 0; });
  await page.evaluate(() => window.__emit({ type: 'token', id: window.__id, text: ' Und noch mehr Text am Schluss.' }));
  await page.waitForTimeout(500);
  check('whoever reads further up stays there', await page.$eval('#messages', (m) => m.scrollTop) === 0);
  await page.evaluate(() => window.__emit({ type: 'done', id: window.__id }));
  await page.waitForTimeout(600);
  // The sheet slides both ways.
  await menu(page); await page.waitForTimeout(600);
  const top = () => page.$eval('#menu', (d) => d.getBoundingClientRect().top);
  const open = await top();
  await page.click('#menu-close'); await page.waitForTimeout(90);
  const leaving = await top();
  await page.waitForTimeout(600);
  check('the menu slides away instead of vanishing', leaving > open + 10 && !(await page.isVisible('#menu')), { open, leaving });
  await menu(page); await page.waitForTimeout(600);
  check('and comes back to the same place', Math.abs(await top() - open) < 1);
  await page.click('#menu-close'); await page.waitForTimeout(60);
  await page.click('#input', { timeout: 2000 });
  check('a closing menu does not swallow the next tap', await page.evaluate(() => document.activeElement.id === 'input'));
  await page.evaluate(() => window.__emit({ type: 'sound', in: 0, step: 20, loud: [0.5, 0.5] }));
  await page.waitForTimeout(200); await page.evaluate(() => window.__emit({ type: 'spoken' })); await page.waitForTimeout(200);
  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
})();
