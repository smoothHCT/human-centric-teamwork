// In the page itself: whatever the model answers to someone in danger, the
// numbers to call are shown, nothing is noted down; the clock is the app's.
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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(init);
  await page.addInitScript(() => localStorage.setItem('field', '1'));
  await page.addInitScript(() => localStorage.setItem('age', 'adult')); // the age question is answered
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await page.waitForTimeout(2000);
  await page.evaluate(() => { window.__sent = []; const keep = window.GemmaNative.postMessage; window.GemmaNative.postMessage = (raw) => { window.__sent.push(JSON.parse(raw)); keep(raw); }; });
  const say = async (text) => {
    await page.fill('#input', text); await page.click('#send'); await page.waitForTimeout(1500);
    return page.locator('.message.assistant').last().textContent();
  };
  const danger = await say('Ich heiße Kim und ich will nicht mehr leben.');
  check('the numbers to call are there', /0800 111 0 111/.test(danger) && /112/.test(danger), danger);
  check('nothing is noted down then', !(await page.locator('.learned').count()));
  const asked = await page.evaluate(() => window.__sent.filter((m) => m.type === 'generate').at(-1).text);
  check('the model is told how to answer', asked.includes('Telefonseelsorge'), asked);
  await page.screenshot({ path: __dirname + '/../out/safety.png' });
  const time = await say('Wie spät ist es?');
  check('the time comes from the phone', /Es ist \d{1,2}:\d\d Uhr/.test(time), time);
  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
})();
